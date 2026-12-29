import { supabase } from '@/integrations/supabase/client';
import { CentroCusto } from '../types';
import { buscarTodasAsPaginas } from './paginacao';

export const centrosCustoService = {
  // Paginado para não perder cadastros caso a tabela passe de 1000 linhas.
  getAll: async (): Promise<CentroCusto[]> =>
    buscarTodasAsPaginas<CentroCusto>((inicio, fim) =>
      supabase
        .from('centros_custo')
        .select('*')
        .order('nome', { ascending: true })
        .range(inicio, fim),
    ),

  create: async (item: Omit<CentroCusto, 'id'>): Promise<CentroCusto> => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('centros_custo')
      .insert([{ ...item, user_id: user?.id }])
      .select()
      .single();
    
    if (error) throw error;
    return data as CentroCusto;
  },

  update: async (id: string, item: Partial<Omit<CentroCusto, 'id'>>): Promise<CentroCusto> => {
    const { data, error } = await supabase
      .from('centros_custo')
      .update(item)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return data as CentroCusto;
  },

  // A exclusão é sempre lógica: o registro vai para a lixeira (status 'excluido')
  // e pode ser restaurado ou apagado de fato depois, pela lixeira da tela.
  delete: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('centros_custo')
      .update({ status: 'excluido' })
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para mover o registro para a lixeira.');
    return true;
  },

  restaurar: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('centros_custo')
      .update({ status: 'ativo' })
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para restaurar o registro.');
    return true;
  },

  excluirDefinitivo: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('centros_custo')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi apagado. Confirme se você tem permissão para excluir o registro.');
    return true;
  }
};
