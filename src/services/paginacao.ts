/**
 * O servidor do Supabase devolve no máximo 1000 linhas por requisição. Uma consulta
 * sem paginação é cortada em silêncio, o que já fez a lista de cadastros vir incompleta
 * e a tela de migração acusar clientes existentes como inexistentes.
 *
 * Este helper busca a tabela página a página até trazer tudo.
 */
const TAMANHO_PAGINA = 1000;

export async function buscarTodasAsPaginas<T>(
  montarConsulta: (inicio: number, fim: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T[]> {
  const todas: T[] = [];
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA) {
    const { data, error } = await montarConsulta(inicio, inicio + TAMANHO_PAGINA - 1);
    if (error) throw error;
    const pagina = Array.isArray(data) ? (data as T[]) : [];
    todas.push(...pagina);
    if (pagina.length < TAMANHO_PAGINA) break;
  }
  return todas;
}
