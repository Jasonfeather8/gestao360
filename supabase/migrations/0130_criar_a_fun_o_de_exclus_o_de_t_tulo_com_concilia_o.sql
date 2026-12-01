CREATE OR REPLACE FUNCTION public.excluir_lancamento_atomico(p_lancamento_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text := public.current_user_role();
  v_lanc public.lancamentos_financeiros;
  v_conciliacoes integer := 0;
  v_transacoes integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF v_role NOT IN ('master', 'gerente') THEN
    RAISE EXCEPTION 'Somente o Master e o Gerente podem excluir títulos';
  END IF;

  SELECT * INTO v_lanc
  FROM public.lancamentos_financeiros
  WHERE id = p_lancamento_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lançamento não encontrado';
  END IF;

  -- Transferência (e transferência banco/cofre) não se exclui pelo título: o par tem
  -- operação própria, que apaga as duas pontas e mantém o histórico da transferência.
  IF v_lanc.transferencia_id IS NOT NULL THEN
    RAISE EXCEPTION 'Transferência não se exclui: use o estorno da transferência';
  END IF;

  PERFORM set_config('app.origem_alteracao', 'exclusao_lancamento', true);
  -- Marca a operação autorizada para poder remover as conciliações do título.
  PERFORM set_config('app.conciliacao_operacao', 'on', true);

  -- A transação do extrato volta a ficar disponível para conciliar.
  UPDATE public.transacoes_banco t
  SET status_conciliacao = false
  WHERE t.id IN (
    SELECT c.transacao_banco_id FROM public.conciliacoes c WHERE c.lancamento_id = p_lancamento_id
  );
  GET DIAGNOSTICS v_transacoes = ROW_COUNT;

  DELETE FROM public.diferencas_financeiras d
  WHERE d.conciliacao_id IN (
    SELECT c.id FROM public.conciliacoes c WHERE c.lancamento_id = p_lancamento_id
  );

  DELETE FROM public.conciliacoes c WHERE c.lancamento_id = p_lancamento_id;
  GET DIAGNOSTICS v_conciliacoes = ROW_COUNT;

  -- Resíduo de baixa parcial: devolve o valor ao título original antes de remover a linha.
  IF v_lanc.vinculo_residuo_id IS NOT NULL THEN
    UPDATE public.lancamentos_financeiros
    SET valor_previsto = valor_previsto + v_lanc.valor_previsto,
        updated_at = now()
    WHERE id = v_lanc.vinculo_residuo_id;
  END IF;

  DELETE FROM public.lancamentos_financeiros WHERE id = p_lancamento_id;

  RETURN jsonb_build_object(
    'lancamento_id', p_lancamento_id,
    'conciliacoes_liberadas', v_conciliacoes,
    'transacoes_liberadas', v_transacoes
  );
END;
$function$