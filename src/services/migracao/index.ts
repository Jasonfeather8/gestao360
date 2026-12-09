import { supabase } from '@/integrations/supabase/client';
import type { MigracaoCadastros, MigracaoColunas, MigracaoLinha } from '../../types';
import { entidadesService } from '../entidadesService';
import type { CelulaPlanilha } from './colunas';
import { buscarDuplicatas } from './duplicatas';
import type { ChaveDuplicata, OrigemDuplicata } from './duplicatas';
import { montarLinhas, montarObservacoes } from './montarLinhas';

export const LOTES_POR_PAGINA = 6;
export const LINHAS_POR_LOTE = 500;

function chavesDasLinhas(linhas: MigracaoLinha[]): ChaveDuplicata[] {
  return linhas.map(linha => ({
    indice: linha.linhaOrigem,
    conta_id: linha.contaId,
    vencimento: linha.vencimento,
    valor: linha.valor,
    observacoes: montarObservacoes(linha.descricao, linha.anotacoes),
    categoria_id: linha.categoriaId,
    centro_custo_id: linha.centroCustoId,
    entidade_id: linha.clienteId,
  }));
}

const COLUNAS_ESSENCIAIS: { campo: keyof MigracaoColunas; rotulo: string }[] = [
  { campo: 'valor', rotulo: 'Valor' },
  { campo: 'vencimento', rotulo: 'Data de Vencimento' },
  { campo: 'recebido', rotulo: 'Recebido' },
];

/** Nomes de cliente que ainda não casaram com nenhum cadastro carregado. */
function clientesSemCadastro(linhas: MigracaoLinha[]): string[] {
  return [...new Set(
    linhas
      .filter(linha => linha.situacao !== 'cancelada' && !linha.clienteId && linha.clienteNome)
      .map(linha => linha.clienteNome)
  )];
}

/**
 * Confere direto no banco os nomes de cliente que não casaram na lista carregada. A lista
 * da tela pode vir incompleta (limite de linhas do servidor); a consulta por nome garante
 * que um cliente/fornecedor existente nunca seja tratado como inexistente.
 */
async function completarClientes(
  cadastros: MigracaoCadastros,
  linhas: MigracaoLinha[],
  avisos: string[]
): Promise<MigracaoCadastros> {
  const nomes = clientesSemCadastro(linhas);
  if (nomes.length === 0) return cadastros;

  try {
    const encontrados = await entidadesService.resolverPorNomes(nomes);
    const jaExistem = new Set(cadastros.clientes.map(cliente => cliente.id));
    const extras = encontrados
      .filter(item => !jaExistem.has(item.id))
      .map(item => ({ id: item.id, nome: item.nomeCadastro }));
    if (extras.length === 0) return cadastros;
    return { ...cadastros, clientes: [...cadastros.clientes, ...extras] };
  } catch {
    avisos.push('Não foi possível conferir alguns nomes de cliente no banco agora.');
    return cadastros;
  }
}

export interface ResultadoImportacao {
  lote_id: string;
  importadas: number;
  /** Linhas que entraram já conciliadas (quando a conciliação foi solicitada na importação). */
  conciliadas: number;
  erros: { linha: number; motivo: string }[];
  valor_total: number;
}

/**
 * Remonta as linhas a partir das células cruas — usado quando o usuário
 * corrige o mapeamento de colunas na tela, sem reler o arquivo.
 */
export async function remontarLinhas(entrada: {
  linhas: CelulaPlanilha[][];
  linhaCabecalho: number;
  colunas: MigracaoColunas;
  cadastros: MigracaoCadastros;
  nomesTipo?: (string | null | undefined)[];
}): Promise<{ linhas: MigracaoLinha[]; duplicados: Map<number, OrigemDuplicata | null>; avisos: string[] }> {
  const avisos: string[] = [];
  const ausentes = COLUNAS_ESSENCIAIS.filter(item => entrada.colunas[item.campo] === undefined);
  if (ausentes.length > 0) {
    avisos.push(`Colunas essenciais não encontradas na planilha: ${ausentes.map(item => item.rotulo).join(', ')}.`);
  }

  const preliminares = montarLinhas({ ...entrada, duplicados: new Map() });

  // Nomes que não casaram são conferidos no banco antes de qualquer acusação de ausência.
  const cadastros = await completarClientes(entrada.cadastros, preliminares, avisos);
  const comClientes = cadastros === entrada.cadastros ? preliminares : montarLinhas({ ...entrada, cadastros, duplicados: new Map() });

  let duplicados: Map<number, OrigemDuplicata | null> = new Map();
  try {
    duplicados = await buscarDuplicatas(chavesDasLinhas(comClientes));
  } catch {
    avisos.push('Não foi possível verificar duplicatas no banco agora. A importação segue disponível.');
  }

  const linhas = montarLinhas({ ...entrada, cadastros, duplicados });
  const clientesAusentes = clientesSemCadastro(linhas);
  if (clientesAusentes.length > 0) {
    avisos.push(`${clientesAusentes.length} nome(s) de cliente da planilha não foram encontrados no cadastro.`);
  }

  return { linhas, duplicados, avisos };
}

/** Envia as linhas marcadas para o banco. Cada linha vira um lançamento. */
export async function importarLinhas(
  arquivo: string,
  linhas: MigracaoLinha[],
  arquivoHash?: string,
  conciliar = false,
  aoProgredir?: (enviadas: number, total: number) => void
): Promise<ResultadoImportacao> {
  // Blindagem: com qualquer linha incompleta nada é enviado. A tela já bloqueia antes,
  // mas esta checagem garante que nenhuma chamada direta provoque importação parcial.
  const comPendencia = linhas.filter(linha => linha.pendencias.length > 0);
  if (comPendencia.length > 0) {
    const numeros = comPendencia.slice(0, 10).map(linha => linha.linhaOrigem).join(', ');
    const restante = comPendencia.length > 10 ? ` (e mais ${comPendencia.length - 10})` : '';
    throw new Error(`Nada foi importado: ${comPendencia.length} linha(s) ainda têm pendências. Revise as linhas ${numeros}${restante}.`);
  }

  let loteId: string | null = null;
  let enviadas = 0;
  const acumulado: ResultadoImportacao = {
    lote_id: '',
    importadas: 0,
    conciliadas: 0,
    erros: [],
    valor_total: 0,
  };

  for (let inicio = 0; inicio < Math.max(1, linhas.length); inicio += LINHAS_POR_LOTE) {
    const lote = linhas.slice(inicio, inicio + LINHAS_POR_LOTE);
    const payload = lote.map(linha => ({
      linha: linha.linhaOrigem,
      tipo: linha.tipo,
      valor: linha.valor,
      vencimento: linha.vencimento,
      emissao: linha.data ?? linha.vencimento,
      competencia: linha.competencia,
      descricao: linha.descricao,
      anotacoes: linha.anotacoes,
      ref: linha.ref,
      entidade_id: linha.clienteId,
      conta_id: linha.contaId,
      categoria_id: linha.categoriaId,
      centro_custo_id: linha.centroCustoId,
      recebido: linha.recebido,
      data_pagamento: linha.recebido ? linha.data ?? linha.vencimento : null,
    }));

    const { data, error } = await supabase.rpc('importar_lancamentos', {
      p_lote: {
        arquivo_nome: arquivo,
        arquivo_hash: arquivoHash ?? null,
        lote_id: loteId,
        finalizar: inicio + lote.length === linhas.length,
        linhas: payload,
      },
      p_conciliar: conciliar,
    });
    if (error) throw error;

    const resultado = data as ResultadoImportacao | null;
    if (!resultado) throw new Error('O banco não retornou o resultado da importação.');
    loteId ??= resultado.lote_id;
    acumulado.lote_id = loteId;
    acumulado.importadas += resultado.importadas ?? 0;
    acumulado.conciliadas += resultado.conciliadas ?? 0;
    acumulado.erros.push(...(Array.isArray(resultado.erros) ? resultado.erros : []));
    acumulado.valor_total += resultado.valor_total ?? 0;

    enviadas += lote.length;
    aoProgredir?.(enviadas, linhas.length);
  }

  return acumulado;
}

/** Desfaz um lote importado (Master). */
export async function desfazerImportacao(loteId: string): Promise<number> {
  const { data, error } = await supabase.rpc('desfazer_importacao', { p_lote_id: loteId });
  if (error) throw error;
  const resultado = data as { removidos?: number } | null;
  return resultado?.removidos ?? 0;
}

export { lerPlanilha } from './leituraPlanilha';
export { detectarColunas } from './colunas';
export { montarLinhas, recalcularLinha, chavesRepetidas, montarObservacoes, sugerirTipoPorNomes } from './montarLinhas';
export type { MigracaoEscolhasManuais } from './montarLinhas';
export { buscarDuplicatas } from './duplicatas';
