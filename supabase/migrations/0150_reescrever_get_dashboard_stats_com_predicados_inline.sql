CREATE OR REPLACE FUNCTION public.get_dashboard_stats(p_centro_custo_id uuid DEFAULT NULL::uuid, p_conta_bancaria_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_saldo_inicial numeric;
  v_total_consolidado numeric;
  v_total_operacional numeric;
  v_total_simulado numeric;
  v_quitacao_pendente_count integer;
  v_pendente_saida_valor numeric;
  v_pendente_saida_count integer;
  v_pendente_entrada_valor numeric;
  v_pendente_entrada_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autorizado';
  END IF;

  SELECT COALESCE(SUM(saldo_inicial), 0) INTO v_saldo_inicial
  FROM public.contas_bancarias
  WHERE status = 'ativo';

  -- Uma única varredura da tabela de lançamentos. Os predicados de saldo ficam inline:
  -- chamar public.lancamento_saldo_* linha a linha obrigava a reler cada lançamento pelo id
  -- e era o gargalo do Dashboard.
  WITH base AS (
    SELECT
      l.tipo,
      l.status_pagamento,
      l.centro_custo_id,
      l.conta_bancaria_id,
      l.valor_previsto,
      CASE WHEN l.tipo = 'entrada' THEN COALESCE(l.valor_recebido, l.valor_previsto) ELSE -COALESCE(l.valor_recebido, l.valor_previsto) END AS mov_real,
      CASE WHEN l.tipo = 'entrada' THEN l.valor_previsto ELSE -l.valor_previsto END AS mov_sim,
      (l.status_pagamento = 'pago'::public.status_pagamento
        AND l.status_aprovacao = 'confirmado_master'::public.status_aprovacao
        AND (l.transferencia_id IS NULL OR EXISTS (SELECT 1 FROM public.transferencias_bancarias t WHERE t.id = l.transferencia_id AND t.status = 'conciliada'))
        AND (l.transferencia_cofre_id IS NULL OR EXISTS (SELECT 1 FROM public.transferencias_cofre t WHERE t.id = l.transferencia_cofre_id AND t.status = 'aprovada' AND t.lancamento_bancario_id = l.id))) AS real_ok,
      (l.status_pagamento IN ('pago'::public.status_pagamento, 'quitação_pendente'::public.status_pagamento)
        AND (l.transferencia_id IS NULL OR EXISTS (SELECT 1 FROM public.transferencias_bancarias t WHERE t.id = l.transferencia_id AND t.status <> 'estornada'))
        AND (l.transferencia_cofre_id IS NULL OR EXISTS (SELECT 1 FROM public.transferencias_cofre t WHERE t.id = l.transferencia_cofre_id AND t.status = 'aprovada' AND t.lancamento_bancario_id = l.id))) AS oper_ok,
      (l.status_pagamento <> 'bpi'::public.status_pagamento
        AND (l.transferencia_id IS NULL OR EXISTS (SELECT 1 FROM public.transferencias_bancarias t WHERE t.id = l.transferencia_id AND t.status = 'conciliada'))
        AND (l.transferencia_cofre_id IS NULL OR EXISTS (SELECT 1 FROM public.transferencias_cofre t WHERE t.id = l.transferencia_cofre_id AND t.status = 'aprovada' AND t.lancamento_bancario_id = l.id))) AS sim_ok
    FROM public.lancamentos_financeiros l
    WHERE (l.transferencia_id IS NULL OR (l.transferencia_lado = 'tarifa' AND EXISTS (SELECT 1 FROM public.transferencias_bancarias t WHERE t.id = l.transferencia_id AND t.status = 'conciliada')))
      AND l.transferencia_cofre_lado IS NULL
  )
  SELECT
    COALESCE(SUM(mov_real) FILTER (WHERE real_ok), 0),
    COALESCE(SUM(mov_real) FILTER (WHERE oper_ok), 0),
    COALESCE(SUM(mov_sim) FILTER (WHERE sim_ok), 0),
    COUNT(*) FILTER (WHERE status_pagamento = 'quitação_pendente'::public.status_pagamento
      AND oper_ok
      AND (p_centro_custo_id IS NULL OR centro_custo_id = p_centro_custo_id)
      AND (p_conta_bancaria_id IS NULL OR conta_bancaria_id = p_conta_bancaria_id)),
    COALESCE(SUM(valor_previsto) FILTER (WHERE tipo = 'saida' AND NOT real_ok AND status_pagamento <> 'bpi'::public.status_pagamento
      AND (p_centro_custo_id IS NULL OR centro_custo_id = p_centro_custo_id)
      AND (p_conta_bancaria_id IS NULL OR conta_bancaria_id = p_conta_bancaria_id)), 0),
    COUNT(*) FILTER (WHERE tipo = 'saida' AND NOT real_ok AND status_pagamento <> 'bpi'::public.status_pagamento
      AND (p_centro_custo_id IS NULL OR centro_custo_id = p_centro_custo_id)
      AND (p_conta_bancaria_id IS NULL OR conta_bancaria_id = p_conta_bancaria_id)),
    COALESCE(SUM(valor_previsto) FILTER (WHERE tipo = 'entrada' AND NOT real_ok AND status_pagamento <> 'bpi'::public.status_pagamento
      AND (p_centro_custo_id IS NULL OR centro_custo_id = p_centro_custo_id)
      AND (p_conta_bancaria_id IS NULL OR conta_bancaria_id = p_conta_bancaria_id)), 0),
    COUNT(*) FILTER (WHERE tipo = 'entrada' AND NOT real_ok AND status_pagamento <> 'bpi'::public.status_pagamento
      AND (p_centro_custo_id IS NULL OR centro_custo_id = p_centro_custo_id)
      AND (p_conta_bancaria_id IS NULL OR conta_bancaria_id = p_conta_bancaria_id))
  INTO v_total_consolidado, v_total_operacional, v_total_simulado,
       v_quitacao_pendente_count, v_pendente_saida_valor, v_pendente_saida_count,
       v_pendente_entrada_valor, v_pendente_entrada_count
  FROM base;

  RETURN json_build_object(
    'total_consolidado', v_saldo_inicial + v_total_consolidado,
    'total_operacional', v_saldo_inicial + v_total_operacional,
    'total_simulado', v_saldo_inicial + v_total_simulado,
    'quitacao_pendente_count', v_quitacao_pendente_count,
    'transferencias_pendentes_count', (SELECT COUNT(*) FROM public.transferencias_bancarias t WHERE t.status IN ('aberta', 'aguardando_destino', 'conciliada_pendente_master') AND t.reprovado_em IS NULL),
    'transferencias_pendentes_valor', (SELECT COALESCE(SUM(t.valor), 0) FROM public.transferencias_bancarias t WHERE t.status IN ('aberta', 'aguardando_destino', 'conciliada_pendente_master') AND t.reprovado_em IS NULL),
    'pendente_saida_valor', v_pendente_saida_valor,
    'pendente_saida_count', v_pendente_saida_count,
    'pendente_entrada_valor', v_pendente_entrada_valor,
    'pendente_entrada_count', v_pendente_entrada_count
  );
END;
$function$;