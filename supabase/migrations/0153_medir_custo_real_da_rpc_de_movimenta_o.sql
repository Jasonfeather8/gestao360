EXPLAIN (ANALYZE, TIMING OFF, SUMMARY ON)
WITH mov AS (
  SELECT 'criacao'::text AS categoria, 'Novo Lançamento'::text AS acao, l.id AS lancamento_id, l.created_at AS data_hora,
         l.tipo::text AS tipo, abs(l.valor_previsto) AS valor, l.observacoes AS descricao,
         l.status_pagamento::text AS status_pagamento, l.codigo_sequencial
  FROM public.lancamentos_financeiros l
  WHERE l.usuario_criador_id = 'ae3c6145-fb92-4154-9766-3060b28600f0'
  UNION ALL
  SELECT CASE
           WHEN a.tabela_afetada = 'conciliacoes' THEN 'conciliacao'
           WHEN a.acao LIKE 'Aprovação Master%' THEN 'aprovacao'
           WHEN a.acao = 'Reprovação Master' THEN 'reprovacao'
           WHEN a.acao = 'Estorno' THEN 'estorno'
           WHEN a.acao LIKE 'AVR%' THEN 'ajuste'
           WHEN a.acao LIKE 'Ajuste%' THEN 'ajuste'
           WHEN a.acao LIKE 'BPI%' THEN 'baixa'
           WHEN a.acao LIKE 'Exclusão%' THEN 'exclusao'
           WHEN a.status_novo LIKE 'quitação_pendente%' OR a.status_novo LIKE 'pago%' THEN 'baixa'
           ELSE 'outro'
         END AS categoria,
         a.acao, a.lancamento_id, a.data_hora, l.tipo::text AS tipo,
         COALESCE(NULLIF(l.valor_recebido, 0), abs(l.valor_previsto),
                  NULLIF((a.dados_novos->>'valor_recebido')::numeric, 0),
                  abs((a.dados_novos->>'valor_previsto')::numeric), 0) AS valor,
         l.observacoes AS descricao,
         COALESCE(l.status_pagamento::text, a.status_novo) AS status_pagamento,
         l.codigo_sequencial
  FROM public.auditoria_logs a
  LEFT JOIN public.lancamentos_financeiros l ON l.id = a.lancamento_id
  WHERE a.usuario_id = 'ae3c6145-fb92-4154-9766-3060b28600f0'
    AND a.tabela_afetada IN ('lancamentos_financeiros', 'conciliacoes')
    AND a.acao <> 'Novo Lançamento'
    AND NOT (a.tabela_afetada = 'lancamentos_financeiros' AND a.origem_alteracao = 'conciliacao_bancaria')
)
SELECT jsonb_build_object(
         'entradas_valor', COALESCE(sum(CASE WHEN categoria = 'criacao' AND tipo = 'entrada' THEN valor ELSE 0 END), 0),
         'total_acoes', count(*) FILTER (WHERE categoria <> 'criacao'),
         'total_movimentos', count(*)
       ),
       COALESCE(jsonb_agg(jsonb_build_object(
         'categoria', categoria, 'acao', acao, 'lancamento_id', lancamento_id, 'data_hora', data_hora,
         'tipo', tipo, 'valor', valor, 'descricao', descricao,
         'status_pagamento', status_pagamento, 'codigo_sequencial', codigo_sequencial
       ) ORDER BY data_hora DESC) FILTER (WHERE data_hora IS NOT NULL), '[]'::jsonb)
INTO TEMP TABLE _tmp_cmp
FROM mov;
DROP TABLE _tmp_cmp;