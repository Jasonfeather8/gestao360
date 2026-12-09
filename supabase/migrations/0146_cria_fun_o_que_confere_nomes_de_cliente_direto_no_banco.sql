CREATE OR REPLACE FUNCTION public.resolver_entidades_por_nome(p_nomes text[])
RETURNS TABLE (nome_planilha text, entidade_id uuid, nome_cadastro text)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT n.nome, e.id, e.nome_razao_social
  FROM unnest(COALESCE(p_nomes, ARRAY[]::text[])) AS n(nome)
  JOIN public.entidades_negocio e
    ON public.normalizar_nome(e.nome_razao_social) = public.normalizar_nome(n.nome)
  WHERE btrim(COALESCE(n.nome, '')) <> '';
$function$;