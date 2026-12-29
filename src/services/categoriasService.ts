import { supabase } from '@/integrations/supabase/client';
import { CategoriaFinanceira } from '../types';
import { buscarTodasAsPaginas } from './paginacao';

export const categoriasService = {
  // Paginado para não perder cadastros caso a tabela passe de 1000 linhas.
  getAll: async (): Promise<CategoriaFinanceira[]> =>
    buscarTodasAsPaginas<CategoriaFinanceira>((inicio, fim) =>
      supabase
        .from('categorias_financeiras')
        .select('*')
        .order('nome', { ascending: true })
        .range(inicio, fim),
    ),

  create: async (item: Omit<CategoriaFinanceira, 'id'>): Promise<CategoriaFinanceira> => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('categorias_financeiras')
      .insert([{ ...item, user_id: user?.id }])
      .select()
      .single();
    
    if (error) throw error;
    return data as CategoriaFinanceira;
  },

  // A exclusão é sempre lógica: o registro vai para a lixeira (status 'excluido')
  // e pode ser restaurado ou apagado de fato depois, pela lixeira da tela.
  delete: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('categorias_financeiras')
      .update({ status: 'excluido' })
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para mover o registro para a lixeira.');
    return true;
  },

  restaurar: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('categorias_financeiras')
      .update({ status: 'ativo' })
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para restaurar o registro.');
    return true;
  },

  excluirDefinitivo: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('categorias_financeiras')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi apagado. Confirme se você tem permissão para excluir o registro.');
    return true;
  },

  update: async (id: string, data: Partial<CategoriaFinanceira>): Promise<CategoriaFinanceira> => {
    const { data: updatedData, error } = await supabase
      .from('categorias_financeiras')
      .update(data)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return updatedData as CategoriaFinanceira;
  }
};
