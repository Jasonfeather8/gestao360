import { supabase } from '@/integrations/supabase/client';
import { EntidadeNegocio } from '../types';
import { buscarTodasAsPaginas } from './paginacao';

export const entidadesService = {
  // Busca em páginas: sem isso o servidor corta em 1000 linhas e os últimos
  // cadastros somem, fazendo clientes existentes aparecerem como inexistentes.
  getAll: async (): Promise<EntidadeNegocio[]> =>
    buscarTodasAsPaginas<EntidadeNegocio>((inicio, fim) =>
      supabase
        .from('entidades_negocio')
        .select('*')
        .order('nome_razao_social', { ascending: true })
        .range(inicio, fim),
    ),

  /**
   * Confere no banco, por nome normalizado, quais destes nomes têm cadastro. É a
   * garantia de que um cliente/fornecedor existente nunca seja tratado como inexistente,
   * mesmo que a lista carregada na tela venha incompleta.
   */
  resolverPorNomes: async (nomes: string[]): Promise<{ nome: string; id: string; nomeCadastro: string }[]> => {
    const unicos = Array.from(new Set(nomes.map((nome) => nome.trim()).filter(Boolean)));
    if (unicos.length === 0) return [];

    const { data, error } = await supabase.rpc('resolver_entidades_por_nome', { p_nomes: unicos });
    if (error) throw error;

    return ((data ?? []) as { nome_planilha: string; entidade_id: string; nome_cadastro: string }[]).map((item) => ({
      nome: item.nome_planilha,
      id: item.entidade_id,
      nomeCadastro: item.nome_cadastro,
    }));
  },

  create: async (item: Omit<EntidadeNegocio, 'id'>): Promise<EntidadeNegocio> => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('entidades_negocio')
      .insert([{ ...item, user_id: user?.id }])
      .select()
      .single();
    
    if (error) throw error;
    return data as EntidadeNegocio;
  },

  update: async (id: string, data: any): Promise<EntidadeNegocio> => {
    const { data: updatedData, error } = await supabase
      .from('entidades_negocio')
      .update(data)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return updatedData as EntidadeNegocio;
  },

  delete: async (id: string): Promise<boolean> => {
    const { error } = await supabase
      .from('entidades_negocio')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    return true;
  },

  getDocuments: async (entidadeId: string): Promise<any[]> => {
    const { data, error } = await supabase
      .from('entidade_documentos')
      .select('*')
      .eq('entidade_id', entidadeId);
    
    if (error) throw error;
    return data;
  },

  deleteDocument: async (documentId: string, filePath: string): Promise<void> => {
    // Delete from storage
    const { error: storageError } = await supabase.storage
      .from('documents')
      .remove([filePath]);
    
    if (storageError) console.error('Storage delete error:', storageError);

    // Delete from DB
    const { error: dbError } = await supabase
      .from('entidade_documentos')
      .delete()
      .eq('id', documentId);
    
    if (dbError) throw dbError;
  }
};
