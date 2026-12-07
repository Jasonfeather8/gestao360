CREATE OR REPLACE FUNCTION public.conciliar_transferencias_manual(p_transferencia_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text := public.current_user_role();
  v_id uuid;
  v_transfer public.transferencias_bancarias;
  v_lancamentos uuid[];
  v_lancamento_id uuid;
  v_grupo_id uuid;
  v_conciliadas integer := 0;
BEGIN
  IF v_user_id IS NULL OR v_role NOT IN ('master', 'gerente') THEN
    RAISE EXCEPTION 'Apenas Master ou Gerente podem conciliar transferências manualmente';
  END IF;
  IF p_transferencia_ids IS NULL OR array_length(p_transferencia_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Selecione ao menos uma transferência para conciliar';
  END IF;

  -- Libera os gatilhos de conciliação para o fluxo específico da transferência e marca a
  -- origem na auditoria: esta conciliação é manual, sem transação bancária de extrato.
  PERFORM set_config('app.transferencia_conciliacao', 'on', true);
  PERFORM set_config('app.origem_alteracao', 'conciliacao_transferencia_manual', true);

  FOREACH v_id IN ARRAY p_transferencia_ids
  LOOP
    SELECT * INTO v_transfer FROM public.transferencias_bancarias WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Transferência % não encontrada', v_id;
    END IF;
    IF v_transfer.status = 'estornada' THEN
      RAISE EXCEPTION 'A transferência % está estornada e não pode ser conciliada', v_id;
    END IF;

    v_lancamentos := ARRAY[v_transfer.lancamento_saida_id, v_transfer.lancamento_entrada_id]::uuid[];
    IF v_transfer.tarifa_lancamento_id IS NOT NULL THEN
      v_lancamentos := v_lancamentos || v_transfer.tarifa_lancamento_id;
    END IF;

    -- Só títulos já confirmados pelo Master podem ser conciliados: os demais seguem o fluxo
    -- normal de aprovação no Financeiro antes de irem para o Extrato.
    IF EXISTS (
      SELECT 1 FROM unnest(v_lancamentos) AS item(id)
      WHERE item.id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.lancamentos_financeiros l
          WHERE l.id = item.id AND l.status_aprovacao = 'confirmado_master'
        )
    ) THEN
      RAISE EXCEPTION 'A transferência % possui títulos ainda não confirmados pelo Master', v_id;
    END IF;

    v_grupo_id := gen_random_uuid();
    FOREACH v_lancamento_id IN ARRAY v_lancamentos
    LOOP
      CONTINUE WHEN v_lancamento_id IS NULL;
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.conciliacoes c WHERE c.lancamento_id = v_lancamento_id);
      -- Conciliação manual: sem transação bancária (transacao_banco_id nulo). É o que tira o
      -- título do Financeiro e o faz aparecer no Extrato quando não há extrato para conciliar.
      INSERT INTO public.conciliacoes (lancamento_id, transacao_banco_id, grupo_conciliacao_id, usuario_conciliador_id, data_conciliacao)
      VALUES (v_lancamento_id, NULL, v_grupo_id, v_user_id, now());
    END LOOP;

    UPDATE public.transferencias_bancarias
    SET conciliacao_manual_por = COALESCE(conciliacao_manual_por, v_user_id),
        conciliacao_manual_em = COALESCE(conciliacao_manual_em, now()),
        updated_at = now()
    WHERE id = v_id;

    v_conciliadas := v_conciliadas + 1;
  END LOOP;

  RETURN jsonb_build_object('conciliadas', v_conciliadas);
END;
$function$