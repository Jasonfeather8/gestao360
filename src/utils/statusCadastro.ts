/**
 * Estado de um cadastro (contas bancárias, centros de custo, categorias e motivos
 * de ajuste). Vai para a lixeira quem está com status 'excluido'; 'inativo' é o
 * valor legado gravado pelos motivos de ajuste e continua contando como removido.
 */
export const estaRemovido = (item?: { status?: string | null } | null): boolean =>
  item?.status === 'excluido' || item?.status === 'inativo';

export const estaAtivo = (item?: { status?: string | null } | null): boolean => !estaRemovido(item);
