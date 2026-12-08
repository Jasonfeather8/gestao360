DO $$
BEGIN
  PERFORM set_config('app.transferencia_operacao', 'on', true);
  PERFORM set_config('app.conciliacao_operacao', 'on', true);
  DELETE FROM public.transferencias_bancarias WHERE id = '0345d2b1-eac6-44ae-960c-ad4b13a7c4dc';
  DELETE FROM public.lancamentos_financeiros WHERE id IN ('fb88d32c-666c-4cdf-a58d-22a2d1e3e654','19f9ba8e-0ada-4cfd-849c-4fbbdce00ce6');
END $$