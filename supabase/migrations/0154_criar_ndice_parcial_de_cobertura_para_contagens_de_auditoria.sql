CREATE INDEX IF NOT EXISTS auditoria_logs_movimentacao_uid_data_idx
  ON public.auditoria_logs (usuario_id, data_hora)
  WHERE tabela_afetada IN ('lancamentos_financeiros', 'conciliacoes')
    AND acao <> 'Novo Lançamento'
    AND NOT (tabela_afetada = 'lancamentos_financeiros' AND origem_alteracao = 'conciliacao_bancaria');