ALTER TABLE public.transferencias_bancarias
  ADD COLUMN IF NOT EXISTS conciliacao_manual_por uuid,
  ADD COLUMN IF NOT EXISTS conciliacao_manual_em timestamp with time zone