import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { DashboardIndicadores, DashboardPerformance, DashboardStats, ImportacaoDados, MovimentacaoOperadores } from '../types';
import type { TransferenciaBancaria, TransferenciaCandidataLinha } from '../types';
import type { CriarTransferenciaParams } from '../services/transferenciasService';
import { transferenciasService } from '../services/transferenciasService';
import { desfazerImportacao, LOTES_POR_PAGINA } from '../services/migracao';
import { normalizarChave } from '../services/migracao/normalizacao';
import { entidadesService } from '../services/entidadesService';
import { centrosCustoService } from '../services/centrosCustoService';
import { categoriasService } from '../services/categoriasService';
import { contasService } from '../services/contasService';
import { lancamentosService, type ArquivoAnexoLocal } from '../services/lancamentosService';
import { recorrenciasService } from '../services/recorrenciasService';
import { usuariosService } from '../services/usuariosService';
import { auditoriaService } from '../services/auditoriaService';
import { notificationsService } from '../services/notificationsService';
import { diagnosticLogger } from '../services/diagnosticLogger';
import { persistirExtrato } from '../services/extrato/persistencia';
import { conciliacaoService } from '../services/conciliacaoService';
import { cofreLocalService } from '../services/cofreLocalService';
import { filtrarContasDoPerfil } from '../config/permissions';

export function useCofreLocalConta() {
  return useQuery({
    queryKey: ['cofreLocal', 'conta'],
    queryFn: cofreLocalService.getConta,
  });
}

export function useCofreLocalLancamentos(contaId: string | null, startDate: string | null, endDate: string | null) {
  const enabled = Boolean(contaId && startDate && endDate);
  return useQuery({
    queryKey: ['cofreLocal', 'lancamentos', contaId, startDate, endDate],
    queryFn: ({ signal }) => cofreLocalService.getLancamentos(contaId as string, startDate as string, endDate as string, signal),
    enabled,
  });
}

export function useNotifications() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: notificationsService.getAll,
    enabled: !!user?.id,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!user?.id) return;

    // Usando um nome único para o canal para evitar colisões
    const channelName = `notifications-${user.id}-${Math.random().toString(36).slice(2, 9)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);

  const markReadMutation = useMutation({
    mutationFn: notificationsService.markAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });

  const markAllReadMutation = useMutation({
    mutationFn: notificationsService.markAllAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
  });

  return {
    ...query,
    notifications: query.data || [],
    unreadCount: (query.data || []).filter(n => !n.read).length,
    markAsRead: markReadMutation.mutateAsync,
    markAllAsRead: markAllReadMutation.mutateAsync
  };
}

export function useFinancialSummary(filters?: { accountId?: string, costCenterId?: string }) {
  const { user } = useAuth();
  
  return useQuery({
    queryKey: ['financialSummary', user?.id, filters],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_financial_summary', {
        p_user_id: user?.id,
        p_account_id: filters?.accountId || null,
        p_cost_center_id: filters?.costCenterId || null
      });
      if (error) throw error;
      return data[0];
    },
    enabled: !!user?.id
  });
}

// `habilitado` permite adiar a leitura da lista de entidades (centenas/milhares de linhas)
// até a tela que realmente precisa dela ser aberta.
export function useEntidades(habilitado = true) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['entidades'], queryFn: entidadesService.getAll, enabled: habilitado });
  const createMutation = useMutation({ mutationFn: entidadesService.create, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['entidades'] }) });
  const updateMutation = useMutation({ mutationFn: ({ id, data }: { id: string, data: any }) => entidadesService.update(id, data), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['entidades'] }) });
  const deleteMutation = useMutation({ mutationFn: entidadesService.delete, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['entidades'] }) });

  return {
    ...query,
    createEntity: createMutation.mutateAsync,
    updateEntity: updateMutation.mutateAsync,
    deleteEntity: deleteMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending
  };
}

export function useEntidadeDocuments(entidadeId: string | null) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['entidadeDocuments', entidadeId], queryFn: () => entidadeId ? entidadesService.getDocuments(entidadeId) : Promise.resolve([]), enabled: !!entidadeId });
  const deleteMutation = useMutation({ mutationFn: ({ id, path }: { id: string, path: string }) => entidadesService.deleteDocument(id, path), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['entidadeDocuments', entidadeId] }) });

  return {
    ...query,
    documents: query.data || [],
    deleteDocument: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending
  };
}

export function useCentrosCusto() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['centrosCusto'], queryFn: centrosCustoService.getAll });
  const createMutation = useMutation({ mutationFn: centrosCustoService.create, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['centrosCusto'] }) });
  const updateMutation = useMutation({ mutationFn: ({ id, data }: { id: string, data: any }) => centrosCustoService.update(id, data), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['centrosCusto'] }) });
  const deleteMutation = useMutation({ mutationFn: (id: string) => centrosCustoService.delete(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['centrosCusto'] }) });
  const restaurarMutation = useMutation({ mutationFn: (id: string) => centrosCustoService.restaurar(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['centrosCusto'] }) });
  const excluirDefinitivoMutation = useMutation({ mutationFn: (id: string) => centrosCustoService.excluirDefinitivo(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['centrosCusto'] }) });

  return { ...query, createCC: createMutation.mutateAsync, updateCC: updateMutation.mutateAsync, deleteCC: deleteMutation.mutateAsync, restaurarCC: restaurarMutation.mutateAsync, excluirDefinitivoCC: excluirDefinitivoMutation.mutateAsync, isCreating: createMutation.isPending };
}

export function useCategorias() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['categorias'], queryFn: categoriasService.getAll });
  const createMutation = useMutation({ mutationFn: categoriasService.create, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categorias'] }) });
  const updateMutation = useMutation({ mutationFn: ({ id, data }: { id: string, data: any }) => categoriasService.update(id, data), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categorias'] }) });
  const deleteMutation = useMutation({ mutationFn: (id: string) => categoriasService.delete(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categorias'] }) });
  const restaurarMutation = useMutation({ mutationFn: (id: string) => categoriasService.restaurar(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categorias'] }) });
  const excluirDefinitivoMutation = useMutation({ mutationFn: (id: string) => categoriasService.excluirDefinitivo(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categorias'] }) });

  return { ...query, createCategory: createMutation.mutateAsync, updateCategory: updateMutation.mutateAsync, deleteCategory: deleteMutation.mutateAsync, restaurarCategoria: restaurarMutation.mutateAsync, excluirDefinitivoCategoria: excluirDefinitivoMutation.mutateAsync, isCreating: createMutation.isPending };
}

export function useCategoriasAjuste() {
  const queryClient = useQueryClient();
  const invalidar = () => queryClient.invalidateQueries({ queryKey: ['categoriasAjuste'] });
  const query = useQuery({ queryKey: ['categoriasAjuste'], queryFn: async () => { const { data, error } = await supabase.from('categorias_ajuste').select('*').order('nome'); if (error) throw error; return data; } });
  const createMutation = useMutation({ mutationFn: async (data: { nome: string, tipo: 'desconto' | 'acrescimo' | 'avr' }) => { const { data: { user } } = await supabase.auth.getUser(); const { data: result, error } = await supabase.from('categorias_ajuste').insert([{ ...data, user_id: user?.id }]).select().single(); if (error) throw error; return result; }, onSuccess: invalidar });
  const updateMutation = useMutation({ mutationFn: async ({ id, data }: { id: string, data: any }) => { const { data: updated, error } = await supabase.from('categorias_ajuste').update(data).eq('id', id).select('id'); if (error) throw error; if (!updated?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para atualizar o registro.'); return true; }, onSuccess: invalidar });
  const deleteMutation = useMutation({ mutationFn: async (id: string) => { const { data, error } = await supabase.from('categorias_ajuste').update({ status: 'excluido' }).eq('id', id).select('id'); if (error) throw error; if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para mover o registro para a lixeira.'); return true; }, onSuccess: invalidar });
  const restaurarMutation = useMutation({ mutationFn: async (id: string) => { const { data, error } = await supabase.from('categorias_ajuste').update({ status: 'ativo' }).eq('id', id).select('id'); if (error) throw error; if (!data?.length) throw new Error('Nenhum registro foi alterado. Confirme se você tem permissão para restaurar o registro.'); return true; }, onSuccess: invalidar });
  const excluirDefinitivoMutation = useMutation({ mutationFn: async (id: string) => { const { data, error } = await supabase.from('categorias_ajuste').delete().eq('id', id).select('id'); if (error) throw error; if (!data?.length) throw new Error('Nenhum registro foi apagado. Confirme se você tem permissão para excluir o registro.'); return true; }, onSuccess: invalidar });

  return { ...query, categoriasAjuste: query.data || [], createCategoriaAjuste: createMutation.mutateAsync, updateCategoriaAjuste: updateMutation.mutateAsync, deleteCategoriaAjuste: deleteMutation.mutateAsync, restaurarCategoriaAjuste: restaurarMutation.mutateAsync, excluirDefinitivoCategoriaAjuste: excluirDefinitivoMutation.mutateAsync, isCreating: createMutation.isPending };
}

export function useContasSaldos() {
  const { role } = useAuth();
  return useQuery({
    queryKey: ['contasSaldos'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_contas_saldos_reais');
      if (error) throw error;
      // O saldo confirmado (Master) só é devolvido para o perfil Master; para os
      // demais perfis a função retorna null e a tela mostra apenas o Operacional.
      return data as Array<{ conta_id: string; saldo_confirmado: number | null; saldo_operacional: number }>;
    },
    enabled: role !== 'colaborador'
  });
}

export function useSaldosLancamentos(lancamentoIds: string[]) {
  const { role } = useAuth();
  const { dataUpdatedAt } = useContasSaldos();
  const ids = useMemo(() => Array.from(new Set(lancamentoIds)).sort(), [lancamentoIds]);
  return useQuery({
    queryKey: ['saldosLancamentos', ids, dataUpdatedAt],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_saldos_operacionais_lancamentos', { p_lancamento_ids: ids });
      if (error) throw error;
      // O PostgREST devolve `numeric` como texto: converter para número na origem.
      return (data as Array<{ lancamento_id: string; saldo_apos: number | string }>)
        .map(linha => ({ lancamento_id: linha.lancamento_id, saldo_apos: Number(linha.saldo_apos) }));
    },
    enabled: role !== 'colaborador' && ids.length > 0,
  });
}

export function useReordenarExtratoDia() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ data, ids }: { data: string; ids: string[] }) => lancamentosService.reordenarExtratoDia(data, ids),
    onSuccess: () => {
      // A ordem do Extrato vem do banco: recarregar a lista é o que aplica a nova sequência.
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
    },
  });
  return { reordenarExtratoDia: mutation.mutateAsync, isReordenando: mutation.isPending };
}

export function useContas() {
  const queryClient = useQueryClient();
  const { role, contasLiberadas, contasBloqueadas } = useAuth();
  const query = useQuery({ queryKey: ['contas'], queryFn: contasService.getAll });
  const createMutation = useMutation({ mutationFn: (item: any) => contasService.create(item), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contas'] }) });
  const updateMutation = useMutation({ mutationFn: ({ id, data }: { id: string, data: any }) => contasService.update(id, data), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contas'] }) });
  const deleteMutation = useMutation({ mutationFn: (id: string) => contasService.delete(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contas'] }) });
  const restaurarMutation = useMutation({ mutationFn: (id: string) => contasService.restaurar(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contas'] }) });
  const excluirDefinitivoMutation = useMutation({ mutationFn: (id: string) => contasService.excluirDefinitivo(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contas'] }) });

  // Gerente e Colaborador só enxergam as contas permitidas para eles. A lista é
  // memoizada para manter a identidade estável entre renders: vários consumidores
  // usam `contas` em dependências de efeito e de useMemo.
  const contasVisiveis = useMemo(
    () => filtrarContasDoPerfil(query.data ?? [], role, contasLiberadas, contasBloqueadas),
    [query.data, role, contasLiberadas, contasBloqueadas]
  );

  return { ...query, data: contasVisiveis, createAccount: createMutation.mutateAsync, updateAccount: updateMutation.mutateAsync, deleteAccount: deleteMutation.mutateAsync, restaurarConta: restaurarMutation.mutateAsync, excluirDefinitivoConta: excluirDefinitivoMutation.mutateAsync, isCreating: createMutation.isPending };
}

export function useTransferencias() {
  return useQuery({ queryKey: ['transferencias'], queryFn: transferenciasService.listar });
}

export function useCriarTransferencia() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (params: CriarTransferenciaParams) => transferenciasService.criar(params),
    onSuccess: () => {
      ['transferencias', 'lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'auditoriaLogs', 'notifications']
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });

  return { criarTransferencia: mutation.mutateAsync, isCreating: mutation.isPending };
}

export function useTransacoesCandidatas(transferencia: TransferenciaBancaria | null, lado: 'origem' | 'destino') {
  const pendente = Boolean(transferencia && transferencia.status !== 'estornada' && (
    lado === 'origem' ? !transferencia.transacao_origem_id : !transferencia.transacao_destino_id
  ));
  return useQuery({
    queryKey: ['transacoesBanco', 'candidatas', transferencia?.id, lado],
    queryFn: () => transferencia ? transferenciasService.listarCandidatas(transferencia, lado) : Promise.resolve([]),
    enabled: pendente,
  });
}

export function useTransferenciasCandidatas(
  params: {
    contaId: string;
    dataTransacao: string;
    valor: number;
    direcao: 'entrada' | 'saida';
    transacaoId: string | null;
  },
  enabled = true,
) {
  return useQuery<TransferenciaCandidataLinha[]>({
    queryKey: ['transferencias', 'candidatasTransacao', params.transacaoId],
    queryFn: () => transferenciasService.listarCandidatasParaTransacao(params),
    enabled: enabled && Boolean(params.transacaoId),
  });
}

export function useSugerirTransferenciasDestino(transacaoId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['transferencias', 'sugestoesDestino', transacaoId],
    queryFn: () => transacaoId ? transferenciasService.sugerirTransferenciasDestino(transacaoId) : Promise.resolve([]),
    enabled: enabled && Boolean(transacaoId),
  });
}

export function useIdentificarTransferencia() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ transacaoId, contaRelacionadaId }: { transacaoId: string; contaRelacionadaId: string }) =>
      transferenciasService.identificarTransferencia(transacaoId, contaRelacionadaId),
    onSuccess: () => {
      ['transferencias', 'lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'auditoriaLogs', 'notifications', 'transacoesBanco']
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });
  return { identificarTransferencia: mutation.mutateAsync, isIdentificando: mutation.isPending };
}

export function useConciliarTransferencia() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ transferenciaId, transacaoId, lado }: { transferenciaId: string; transacaoId: string; lado: 'origem' | 'destino' }) =>
      transferenciasService.conciliar(transferenciaId, transacaoId, lado),
    onSuccess: () => {
      ['transferencias', 'lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'auditoriaLogs', 'notifications', 'transacoesBanco', 'conciliacoes']
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });
  return { conciliarTransferencia: mutation.mutateAsync, isConciliando: mutation.isPending };
}

export function useConciliarTransferenciasManual() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (transferenciaIds: string[]) => transferenciasService.conciliarManual(transferenciaIds),
    onSuccess: () => {
      ['transferencias', 'lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'auditoriaLogs', 'notifications', 'transacoesBanco', 'conciliacoes']
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });
  return { conciliarTransferenciasManual: mutation.mutateAsync, isConciliandoManual: mutation.isPending };
}

export function useDecidirTransferencia() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ transferenciaId, aprovado, justificativa }: { transferenciaId: string; aprovado: boolean; justificativa?: string }) =>
      transferenciasService.decidir(transferenciaId, aprovado, justificativa),
    onSuccess: () => {
      ['transferencias', 'lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'auditoriaLogs', 'notifications', 'transacoesBanco']
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });
  return { decidirTransferencia: mutation.mutateAsync, isDecidindo: mutation.isPending };
}

export function useConfirmarTransferencia() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ transferenciaId }: { transferenciaId: string }) => transferenciasService.confirmar(transferenciaId),
    onSuccess: () => {
      ['transferencias', 'lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'auditoriaLogs', 'notifications', 'transacoesBanco']
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });
  return { confirmarTransferencia: mutation.mutateAsync, isConfirmando: mutation.isPending };
}

export function useEstornarTransferencia() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ transferenciaId, motivo }: { transferenciaId: string; motivo: string }) =>
      transferenciasService.estornar(transferenciaId, motivo),
    onSuccess: () => {
      ['transferencias', 'lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'auditoriaLogs', 'notifications', 'transacoesBanco']
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });
  return { estornarTransferencia: mutation.mutateAsync, isEstornando: mutation.isPending };
}

export function useLancamentos(filters?: any) {
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const isMaster = role === 'master';

  // Mantém a página anterior na tela enquanto a próxima carrega: trocar de página (ou de
  // filtro) não pode esvaziar a tabela nem zerar a contagem que alimenta a paginação.
  const query = useQuery({
    queryKey: ['lancamentos', filters],
    queryFn: ({ signal }) => lancamentosService.getAll(filters, signal),
    placeholderData: keepPreviousData
  });
  const invalidateDashboard = () => {
    ['dashboardStats', 'dashboardIndicadores', 'dashboardPerformance'].forEach(queryKey => queryClient.invalidateQueries({ queryKey: [queryKey] }));
  };
  const createMutation = useMutation({ mutationFn: ({ item, recorrencia }: { item: any, recorrencia?: any }) => lancamentosService.create(item, recorrencia), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lancamentos'] }); queryClient.invalidateQueries({ queryKey: ['contasSaldos'] }); invalidateDashboard(); } });
  const updateMutation = useMutation({ mutationFn: ({ id, data, mode }: { id: string, data: any, mode?: 'single' | 'all' }) => lancamentosService.update(id, data, mode), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lancamentos'] }); queryClient.invalidateQueries({ queryKey: ['lancamento'] }); queryClient.invalidateQueries({ queryKey: ['auditoriaLogs'] }); queryClient.invalidateQueries({ queryKey: ['contasSaldos'] }); invalidateDashboard(); } });
  const deleteMutation = useMutation({ mutationFn: ({ id, mode }: { id: string, mode?: 'single' | 'all' }) => lancamentosService.delete(id, mode), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lancamentos'] }); queryClient.invalidateQueries({ queryKey: ['auditoriaLogs'] }); queryClient.invalidateQueries({ queryKey: ['contasSaldos'] }); invalidateDashboard(); } });
  // Aprovar (ou reprovar) os títulos de uma transferência muda o estado dela: a tela de
  // Transferências precisa recarregar para mostrar a transferência concluída ou reprovada.
  const batchApproveMutation = useMutation({ mutationFn: ({ ids, targetStatus }: { ids: string[], targetStatus: 'digital' | 'confirmado_master' | 'reprovado' }) => lancamentosService.approveInBatch(ids, targetStatus), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lancamentos'] }); queryClient.invalidateQueries({ queryKey: ['auditoriaLogs'] }); queryClient.invalidateQueries({ queryKey: ['contasSaldos'] }); queryClient.invalidateQueries({ queryKey: ['transferencias'] }); invalidateDashboard(); } });
  const baixaMutation = useMutation({ mutationFn: ({ id, data }: { id: string, data: any }) => lancamentosService.baixaLancamento(id, data, isMaster), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['lancamentos'] }); queryClient.invalidateQueries({ queryKey: ['lancamento'] }); queryClient.invalidateQueries({ queryKey: ['auditoriaLogs'] }); queryClient.invalidateQueries({ queryKey: ['contasSaldos'] }); invalidateDashboard(); } });

  // O estorno também desfaz a conciliação bancária do título no banco: é preciso
  // descartar o cache de conciliação para a tela de Conciliação refletir a liberação
  // da transação do extrato e permitir conciliar o título novamente.
  // O estorno também desfaz a conciliação bancária do título no banco e, quando o título
  // vem de uma transferência, devolve a transferência para "Aguardando Confirmação".
  const invalidarAposEstorno = () => { queryClient.invalidateQueries({ queryKey: ['lancamentos'] }); queryClient.invalidateQueries({ queryKey: ['auditoriaLogs'] }); queryClient.invalidateQueries({ queryKey: ['contasSaldos'] }); queryClient.invalidateQueries({ queryKey: ['conciliacoes'] }); queryClient.invalidateQueries({ queryKey: ['transacoesBanco'] }); queryClient.invalidateQueries({ queryKey: ['transferencias'] }); invalidateDashboard(); };
  const estornoMutation = useMutation({ mutationFn: (id: string) => lancamentosService.estornarLancamento(id), onSuccess: invalidarAposEstorno });
  const estornoExtratoMutation = useMutation({ mutationFn: (id: string) => lancamentosService.estornarLancamentoDoExtrato(id), onSuccess: invalidarAposEstorno });

  return {
    ...query,
    data: query.data?.data || [], 
    totalCount: query.data?.count || 0, 
    createLancamento: createMutation.mutateAsync,
    updateLancamento: updateMutation.mutateAsync,
    deleteLancamento: deleteMutation.mutateAsync,
    baixaLancamento: baixaMutation.mutateAsync,
    estornarLancamento: estornoMutation.mutateAsync,
    estornarLancamentoDoExtrato: estornoExtratoMutation.mutateAsync,
    batchApprove: batchApproveMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isBatchApproving: batchApproveMutation.isPending
  };
}

const MARGEM_DIAS_LANCAMENTOS = 60;

function deslocarDias(iso: string, dias: number): string {
  const data = new Date(`${iso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

// Lançamentos da conta para conciliar: a janela é ampliada porque o dia de
// referência pode ser a baixa (data_pagamento) e não o vencimento.
export function useLancamentosDaConta(
  contaId: string | null,
  dataInicio: string | null,
  dataFim: string | null,
) {
  const habilitado = Boolean(contaId && dataInicio && dataFim);
  const filters = habilitado
    ? {
        contaId: contaId as string,
        startDate: deslocarDias(dataInicio as string, -MARGEM_DIAS_LANCAMENTOS),
        endDate: deslocarDias(dataFim as string, MARGEM_DIAS_LANCAMENTOS),
        page: 1,
        pageSize: 1000,
      }
    : undefined;

  const query = useQuery({
    queryKey: ['lancamentos', filters],
    enabled: habilitado,
    queryFn: ({ signal }) => lancamentosService.getAll(filters, signal),
  });

  return { ...query, data: query.data?.data || [], totalCount: query.data?.count || 0 };
}

export function useLancamento(id: string | null) {
  return useQuery({ queryKey: ['lancamento', id], queryFn: () => id ? lancamentosService.getById(id) : Promise.resolve(null), enabled: !!id });
}

export function useLancamentoParcelas(recorrenciaId: string | null) {
  return useQuery({
    queryKey: ['lancamentoParcelas', recorrenciaId],
    queryFn: () => recorrenciaId ? lancamentosService.getParcelasByRecorrenciaId(recorrenciaId) : Promise.resolve([]),
    enabled: !!recorrenciaId,
  });
}

export function useLancamentoAnexosByIds(lancamentoIds: string[]) {
  const ids = Array.from(new Set(lancamentoIds.filter(Boolean))).sort();
  return useQuery({
    queryKey: ['lancamentoAnexosByIds', ids],
    queryFn: () => lancamentosService.getAnexosByLancamentoIds(ids),
    enabled: ids.length > 0,
    // Comprovante recém-anexado precisa aparecer ao abrir os detalhes do título.
    staleTime: 0,
  });
}

// Centraliza o envio de comprovantes e invalida os caches de anexos usados pelo
// painel de detalhes e pela lista de lançamentos.
export function useAnexarComprovante() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lancamentoId, arquivos }: { lancamentoId: string; arquivos: ArquivoAnexoLocal[] }) =>
      lancamentosService.addAnexos(lancamentoId, arquivos),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentoAnexos'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentoAnexosByIds'] });
    },
  });
}

export function useAuditoriaLogsByRegistroIds(registroIds: string[]) {
  const ids = Array.from(new Set(registroIds.filter(Boolean))).sort();
  return useQuery({
    queryKey: ['auditoriaLogs', 'registros', ids],
    queryFn: () => auditoriaService.getByRegistroIds(ids),
    enabled: ids.length > 0,
  });
}

export function useLancamentoAnexos(lancamentoId: string | null) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['lancamentoAnexos', lancamentoId],
    queryFn: async () => {
      if (!lancamentoId) return [];
      diagnosticLogger.info('lancamento-anexos', 'Consultando anexos', { lancamentoId });
      const anexos = await lancamentosService.getAnexos(lancamentoId);
      diagnosticLogger.info('lancamento-anexos', 'Anexos consultados', { lancamentoId, count: anexos.length });
      return anexos;
    },
    enabled: !!lancamentoId,
    // Comprovante recém-anexado precisa aparecer ao abrir os detalhes do título.
    staleTime: 0,
    meta: { feature: 'lancamento-anexos' },
  });
  const deleteMutation = useMutation({ mutationFn: ({ id, path }: { id: string, path: string }) => lancamentosService.deleteAnexo(id, path), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['lancamentoAnexos', lancamentoId] }) });

  return { ...query, anexos: query.data || [], deleteAnexo: deleteMutation.mutateAsync, isDeleting: deleteMutation.isPending };

}

export function useRecorrencias() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['recorrencias'], queryFn: recorrenciasService.getAll });
  const stopMutation = useMutation({ mutationFn: recorrenciasService.stopRecorrencia, onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['recorrencias'] }); queryClient.invalidateQueries({ queryKey: ['lancamentos'] }); } });

  return { ...query, stopRecorrencia: stopMutation.mutateAsync, isStopping: stopMutation.isPending };
}

export function useUsuarios() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['usuarios'], queryFn: usuariosService.getAll });
  const createMutation = useMutation({ mutationFn: usuariosService.create, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usuarios'] }) });
  const updateMutation = useMutation({ mutationFn: ({ id, data }: { id: string, data: any }) => usuariosService.update(id, data), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usuarios'] }) });

  return { ...query, inviteUser: createMutation.mutateAsync, updateUser: updateMutation.mutateAsync, isInviting: createMutation.isPending };
}

// `habilitado` permite adiar a leitura do log de auditoria até a aba que o exibe ser aberta.
export function useAuditoriaLogs(habilitado = true) {
  return useQuery({ queryKey: ['auditoriaLogs'], queryFn: auditoriaService.getAll, enabled: habilitado });
}

export function useDashboardIndicadores(inicio?: string | null, fim?: string | null, centroCustoId?: string | null, contaBancariaId?: string | null) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['dashboardIndicadores', user?.id, inicio ?? null, fim ?? null, centroCustoId ?? null, contaBancariaId ?? null],
    queryFn: async (): Promise<DashboardIndicadores> => {
      const { data, error } = await supabase.rpc('get_dashboard_indicadores', {
        p_inicio: inicio ?? null,
        p_fim: fim ?? null,
        p_centro_custo_id: centroCustoId ?? null,
        p_conta_bancaria_id: contaBancariaId ?? null,
      });
      if (error) throw error;
      return data as DashboardIndicadores;
    },
    enabled: !!user?.id,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    // Mantém os números anteriores na tela enquanto os novos chegam: trocar de filtro não deve
    // esvaziar (nem remontar) o painel.
    placeholderData: keepPreviousData,
  });
}

export function useDashboardStats(centroCustoId?: string | null, contaBancariaId?: string | null) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['dashboardStats', user?.id, centroCustoId ?? null, contaBancariaId ?? null],
    queryFn: async (): Promise<DashboardStats> => {
      const { data, error } = await supabase.rpc('get_dashboard_stats', {
        p_centro_custo_id: centroCustoId ?? null,
        p_conta_bancaria_id: contaBancariaId ?? null,
      });
      if (error) throw error;
      return data as DashboardStats;
    },
    enabled: !!user?.id,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
  });
}

export function useDashboardPerformance(inicio?: string | null, fim?: string | null, centroCustoId?: string | null, contaBancariaId?: string | null) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['dashboardPerformance', user?.id, inicio ?? null, fim ?? null, centroCustoId ?? null, contaBancariaId ?? null],
    queryFn: async (): Promise<DashboardPerformance> => {
      const { data, error } = await supabase.rpc('get_dashboard_performance', {
        p_inicio: inicio ?? null,
        p_fim: fim ?? null,
        p_centro_custo_id: centroCustoId ?? null,
        p_conta_bancaria_id: contaBancariaId ?? null,
      });
      if (error) throw error;
      return data as DashboardPerformance;
    },
    enabled: !!user?.id,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
  });
}

// Movimentação por operador (aba exclusiva do Master no Dashboard). A RPC valida o
// perfil no banco; o `enabled` evita a chamada — e o erro — para os demais perfis e
// mantém a consulta parada enquanto a aba não é aberta. A listagem é paginada no
// servidor: a RPC devolve só a página pedida mais o total, em vez de milhares de itens.
export function useDashboardMovimentacaoOperadores(
  inicio?: string | null,
  fim?: string | null,
  operadorId?: string | null,
  pagina = 1,
  tamanhoPagina = 50,
  habilitado = true,
) {
  const { user, role } = useAuth();
  const offset = Math.max(pagina - 1, 0) * tamanhoPagina;

  return useQuery({
    queryKey: ['dashboardMovimentacaoOperadores', user?.id, inicio ?? null, fim ?? null, operadorId ?? null, pagina, tamanhoPagina],
    queryFn: async (): Promise<MovimentacaoOperadores> => {
      const { data, error } = await supabase.rpc('get_movimentacao_operadores', {
        p_inicio: inicio ?? null,
        p_fim: fim ?? null,
        p_operador_id: operadorId ?? null,
        p_limite: tamanhoPagina,
        p_offset: offset,
      });
      if (error) throw error;
      return data as MovimentacaoOperadores;
    },
    enabled: !!user?.id && role === 'master' && habilitado,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
  });
}

export function useImportacoesDados(opcoes: { busca?: string; pagina?: number } = {}) {
  const { user } = useAuth();
  const pagina = opcoes.pagina ?? 0;
  const termo = normalizarChave(opcoes.busca ?? '').replace(/[%_\\]/g, '');

  return useQuery({
    queryKey: ['importacoesDados', user?.id, opcoes.busca, pagina],
    queryFn: async (): Promise<{ itens: ImportacaoDados[]; total: number }> => {
      let query = supabase
        .from('importacoes_dados')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(pagina * LOTES_POR_PAGINA, pagina * LOTES_POR_PAGINA + LOTES_POR_PAGINA - 1);
      if (termo.length >= 3) query = query.ilike('arquivo_nome_busca', `%${termo}%`);
      const { data, count, error } = await query;
      if (error) throw error;
      return { itens: (data ?? []) as ImportacaoDados[], total: count ?? 0 };
    },
    enabled: !!user?.id,
    placeholderData: keepPreviousData,
  });
}

export function useDesfazerImportacao() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (loteId: string) => desfazerImportacao(loteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['importacoesDados'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      queryClient.invalidateQueries({ queryKey: ['conciliacoes'] });
      queryClient.invalidateQueries({ queryKey: ['transacoesBanco'] });
      queryClient.invalidateQueries({ queryKey: ['contasSaldos'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardIndicadores'] });
      queryClient.invalidateQueries({ queryKey: ['financialSummary'] });
      queryClient.invalidateQueries({ queryKey: ['auditoriaLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function usePersistirExtrato() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: persistirExtrato,
    onSuccess: () => {
      ['transacoesBanco', 'transferencias', 'auditoriaLogs', 'notifications'].forEach((queryKey) => {
        queryClient.invalidateQueries({ queryKey: [queryKey] });
      });
    },
  });

  return {
    persistir: mutation.mutateAsync,
    isPersisting: mutation.isPending,
  };
}

export function useConciliarTransacao() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: conciliacaoService.conciliar,
    onSuccess: () => {
      [
        'lancamentos',
        'lancamento',
        'contasSaldos',
        'auditoriaLogs',
        'notifications',
        'dashboardStats',
        'dashboardIndicadores',
        'financialSummary',
        'transferencias',
        'transacoesBanco',
        'conciliacoes',
      ].forEach((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }));
    },
  });

  return { conciliar: mutation.mutateAsync, isConciliando: mutation.isPending };
}

export function useStatusConciliacaoTransacoes(transacaoIds: string[], enabled: boolean) {
  return useQuery<Record<string, boolean>>({
    queryKey: ['transacoesBanco', 'statusConciliacao', [...transacaoIds].sort()],
    queryFn: () => transacaoIds.length > 0 ? conciliacaoService.listarStatusConciliacao(transacaoIds) : Promise.resolve({}),
    enabled: enabled && transacaoIds.length > 0,
  });
}

export function useLancamentosConciliados(lancamentoIds: string[], enabled: boolean) {
  return useQuery<Set<string>>({
    queryKey: ['conciliacoes', 'porLancamento', [...lancamentoIds].sort()],
    queryFn: () => conciliacaoService.listarLancamentosConciliados(lancamentoIds),
    enabled: enabled && lancamentoIds.length > 0,
  });
}
