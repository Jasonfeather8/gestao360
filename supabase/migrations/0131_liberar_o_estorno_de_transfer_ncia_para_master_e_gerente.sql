CREATE OR REPLACE FUNCTION public.estornar_transferencia_atomica(p_transferencia_id uuid, p_motivo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text := public.current_user_role();
  v_transfer public.transferencias_bancarias;
  v_conciliacao_ids uuid[];
BEGIN
  IF v_user_id IS NULL OR v_role NOT IN ('master', 'gerente') THEN RAISE EXCEPTION 'Apenas o Master e o Gerente podem estornar uma transferência'; END IF;
  IF p_transferencia_id IS NULL THEN RAISE EXCEPTION 'Transferência é obrigatória'; END IF;
  IF NULLIF(btrim(COALESCE(p_motivo, '')), '') IS NULL THEN RAISE EXCEPTION 'A justificativa do estorno é obrigatória'; END IF;
  SELECT * INTO v_transfer FROM public.transferencias_bancarias WHERE id = p_transferencia_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transferência não encontrada'; END IF;
  IF v_transfer.status = 'estornada' THEN RETURN to_jsonb(v_transfer); END IF;
  PERFORM set_config('app.origem_alteracao', 'estorno_transferencia', true);
  PERFORM set_config('app.justificativa', NULLIF(btrim(p_motivo), ''), true);
  UPDATE public.transferencias_bancarias SET status = 'estornada', estornado_em = now(), estornado_por = v_user_id, motivo_estorno = NULLIF(btrim(p_motivo),''), updated_at = now() WHERE id = p_transferencia_id;
  UPDATE public.transacoes_banco SET status_conciliacao = false WHERE id IN (v_transfer.transacao_origem_id, v_transfer.transacao_destino_id);
  SELECT array_agg(id) INTO v_conciliacao_ids FROM public.conciliacoes WHERE lancamento_id IN (v_transfer.lancamento_saida_id, v_transfer.lancamento_entrada_id, v_transfer.tarifa_lancamento_id);
  PERFORM set_config('app.transferencia_conciliacao', 'on', true);
  IF v_conciliacao_ids IS NOT NULL THEN
    DELETE FROM public.diferencas_financeiras WHERE conciliacao_id = ANY(v_conciliacao_ids);
    DELETE FROM public.conciliacoes WHERE id = ANY(v_conciliacao_ids);
  END IF;
  PERFORM set_config('app.transferencia_operacao', 'on', true);
  DELETE FROM public.lancamentos_financeiros WHERE id IN (v_transfer.lancamento_saida_id, v_transfer.lancamento_entrada_id, v_transfer.tarifa_lancamento_id);
  UPDATE public.notifications
  SET read = true,
      message = message || ' Status: estornada.'
  WHERE link = '/aprovacao-master'
    AND read = false
    AND message LIKE '%' || p_transferencia_id::text || '%';
  UPDATE public.transferencias_bancarias SET lancamento_saida_id = NULL, lancamento_entrada_id = NULL, tarifa_lancamento_id = NULL, transacao_origem_id = NULL, transacao_destino_id = NULL, updated_at = now() WHERE id = p_transferencia_id RETURNING * INTO v_transfer;
  RETURN to_jsonb(v_transfer);
END;
$function$