import { supabase } from '@/integrations/supabase/client';
import { ContaBancaria } from '../types';
import { buscarTodasAsPaginas } from './paginacao';

export const contasService = {
  // Paginado para não perder cadastros caso a tabela passe de 1000 linhas.
  getAll: async (): Promise<ContaBancaria[]> =>
    buscarTodasAsPaginas<ContaBancaria>((inicio, fim) =>
      supabase
        .from('contas_bancarias')
        .select('*')
        .order('nome', { ascending: true })
        .range(inicio, fim),
    ),

  getById: async (id: string): Promise<ContaBancaria | undefined> => {
    const { data, error } = await supabase
      .from('contas_bancarias')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data as ContaBancaria;
  },

  create: async (item: Omit<ContaBancaria, 'id'>): Promise<ContaBancaria> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Usuário não autenticado');

    const { data, error } = await supabase
      .from('contas_bancarias')
      .insert([{ ...item, user_id: user.id }])
      .select()
      .single();
    
    if (error) throw error;
    return data as ContaBancaria;
  },

  update: async (id: string, item: Partial<Omit<ContaBancaria, 'id'>>): Promise<ContaBancaria> => {
    const { data, error } = await supabase
      .from('contas_bancarias')
      .update(item)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return data as ContaBancaria;
  },

  // A exclusão é sempre lógica: o registro vai para a lixeira (status 'excluido')
  // e pode ser restaurado ou apagado de fato depois, pela lixeira da tela.
  delete: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('contas_bancarias')
      .update({ status: 'excluido' })
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para mover o registro para a lixeira.');
    return true;
  },

  restaurar: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('contas_bancarias')
      .update({ status: 'ativo' })
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para restaurar o registro.');
    return true;
  },

  excluirDefinitivo: async (id: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('contas_bancarias')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (!data?.length) throw new Error('Nenhum registro foi apagado. Confirme se você tem permissão para excluir o registro.');
    return true;
  }
};
