ALTER TABLE public.transferencias_bancarias
  ADD CONSTRAINT transferencias_bancarias_conciliacao_manual_por_fkey
  FOREIGN KEY (conciliacao_manual_por) REFERENCES auth.users(id)