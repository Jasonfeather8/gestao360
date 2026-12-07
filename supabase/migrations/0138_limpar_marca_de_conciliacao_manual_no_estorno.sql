CREATE OR REPLACE FUNCTION public.recalcular_status_transferencia(p_transferencia_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status_atual text;
  v_status text;
  v_saida uuid;
  v_entrada uuid;
  v_origem_tx uuid;
  v_destino_tx uuid;
  v_estornada boolean;
  v_conciliacoes integer;
BEGIN
  SELECT lancamento_saida_id, lancamento_entrada_id, status, status = 'estornada'
  INTO v_saida, v_entrada, v_status_atual, v_estornada
  FROM public.transferencias_bancarias
  WHERE id = p_transferencia_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT (SELECT count(*) FROM public.conciliacoes c WHERE c.lancamento_id = v_saida)
       + (SELECT count(*) FROM public.conciliacoes c WHERE c.lancamento_id = v_entrada)
  INTO v_conciliacoes;
  IF v_conciliacoes = 0 THEN
    UPDATE public.transferencias_bancarias
    SET conciliacao_manual_por = NULL,
        conciliacao_manual_em = NULL,
        updated_at = now()
    WHERE id = p_transferencia_id
      AND (conciliacao_manual_por IS NOT NULL OR conciliacao_manual_em IS NOT NULL);
  END IF;

  IF v_estornada THEN RETURN; END IF;

  SELECT c.transacao_banco_id INTO v_origem_tx
  FROM public.conciliacoes c
  WHERE c.lancamento_id = v_saida
  LIMIT 1;
  SELECT c.transacao_banco_id INTO v_destino_tx
  FROM public.conciliacoes c
  WHERE c.lancamento_id = v_entrada
  LIMIT 1;

  v_status := CASE
    WHEN v_origem_tx IS NOT NULL AND v_destino_tx IS NOT NULL THEN
      CASE WHEN v_status_atual IN ('conciliada', 'conciliada_pendente_master') THEN v_status_atual ELSE 'conciliada_pendente_master' END
    WHEN v_origem_tx IS NOT NULL THEN 'aguardando_destino'
    ELSE 'aberta'
  END;

  UPDATE public.transferencias_bancarias
  SET transacao_origem_id = v_origem_tx,
      transacao_destino_id = v_destino_tx,
      status = v_status,
      updated_at = now()
  WHERE id = p_transferencia_id;
END;
$function$