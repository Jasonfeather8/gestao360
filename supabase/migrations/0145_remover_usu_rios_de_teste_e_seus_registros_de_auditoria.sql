DO $do$
DECLARE
  ids uuid[] := ARRAY['744d3033-b61b-4ddf-9fe9-faf209827552','4e8ca32f-0095-4500-9c48-7679bf55dba5','05c52f90-a22a-4bd2-928d-bba5dee9c15a','43e4816d-58a2-44a2-b4d2-aa02c18ff2b7','cee63ab1-3d20-4e13-9be2-5779e3706a30']::uuid[];
BEGIN
  EXECUTE 'ALTER TABLE public.auditoria_logs DISABLE TRIGGER protect_auditoria_logs_mutation';
  DELETE FROM public.auditoria_logs WHERE usuario_id = ANY(ids);
  DELETE FROM public.profiles WHERE id = ANY(ids);
  DELETE FROM auth.users WHERE id = ANY(ids);
  EXECUTE 'ALTER TABLE public.auditoria_logs ENABLE TRIGGER protect_auditoria_logs_mutation';
END
$do$;