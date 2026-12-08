import { motion } from 'motion/react';
import { AlertTriangle, ArrowRight, Lightbulb, Plus, X } from 'lucide-react';
import type { MigracaoCadastros } from '../../types';

export type CampoPendencia = 'cliente' | 'conta' | 'categoria' | 'centroCusto';

export interface GrupoPendencia {
  campo: CampoPendencia;
  nome: string;
  linhas: number[];
  sugestoes: { id: string; nome: string }[];
}

export interface GrupoPendenciaSimples {
  rotulo: string;
  linhas: number[];
}

const ROTULO_CAMPO: Record<CampoPendencia, string> = {
  cliente: 'Cliente / Fornecedor',
  conta: 'Conta',
  categoria: 'Categoria',
  centroCusto: 'Centro de custo',
};
const ROTULO_CADASTRO: Record<CampoPendencia, string> = {
  cliente: 'cliente/fornecedor',
  conta: 'conta',
  categoria: 'categoria',
  centroCusto: 'centro de custo',
};

const classeCampo = 'w-full rounded-lg border border-surface-border bg-white px-2 py-1.5 text-xs text-on-surface outline-none transition focus-visible:ring-2 focus-visible:ring-primary dark:bg-surface';

function listarCadastros(campo: CampoPendencia, cadastros: MigracaoCadastros) {
  if (campo === 'cliente') return cadastros.clientes;
  if (campo === 'conta') return cadastros.contas;
  if (campo === 'categoria') return cadastros.categorias;
  return cadastros.centrosCusto;
}

function descreverLinhas(linhas: number[]): string {
  const amostra = linhas.slice(0, 12).join(', ');
  return linhas.length > 12 ? `${amostra} e mais ${linhas.length - 12}` : amostra;
}

interface PendenciasMigracaoProps {
  grupos: GrupoPendencia[];
  outras: GrupoPendenciaSimples[];
  totalPendentes: number;
  cadastros: MigracaoCadastros;
  onFechar: () => void;
  onAplicarCadastro: (campo: CampoPendencia, nome: string, id: string, selecionado: { id: string; nome: string }) => void;
  onCadastrarNovo: (campo: CampoPendencia, nome: string) => void;
  onIrParaLinha: (linhaOrigem: number) => void;
}

/**
 * Reúne as pendências da migração em blocos acionáveis. Enquanto houver qualquer
 * item aqui a importação fica travada, então cada bloco oferece uma forma de resolver:
 * usar um cadastro existente, aproveitar uma sugestão de nome parecido ou cadastrar.
 */
export default function PendenciasMigracao({
  grupos, outras, totalPendentes, cadastros, onFechar, onAplicarCadastro, onCadastrarNovo, onIrParaLinha,
}: PendenciasMigracaoProps) {
  const vazio = grupos.length === 0 && outras.length === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <motion.section
        role="dialog" aria-modal="true" aria-labelledby="migracao-pendencias-title" data-testid="migracao-pendencias-modal"
        initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl dark:bg-surface"
      >
        <header className="flex items-start justify-between gap-3 border-b border-surface-border p-6 pb-4">
          <div>
            <h2 id="migracao-pendencias-title" className="flex items-center gap-2 text-lg font-black text-on-surface">
              <AlertTriangle className="h-5 w-5 text-pending-amber" />Pendências a resolver
            </h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              {totalPendentes} linha(s) têm informações faltando. Nenhuma linha é enviada enquanto houver pendências —
              resolva os itens abaixo para liberar a importação.
            </p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar pendências" className="rounded-lg border border-surface-border p-2 text-on-surface-variant transition hover:text-on-surface">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-3 overflow-y-auto p-6 pt-4">
          {vazio && <p className="rounded-xl border border-surface-border p-4 text-sm text-on-surface-variant">Nenhuma pendência encontrada. Você já pode importar.</p>}
          {grupos.map((grupo) => {
            const lista = listarCadastros(grupo.campo, cadastros);
            return (
              <div key={`${grupo.campo}-${grupo.nome}`} className="rounded-xl border border-surface-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-on-surface">{ROTULO_CAMPO[grupo.campo]}: <span className="text-pending-amber">{grupo.nome}</span></p>
                  <span className="rounded-full bg-pending-amber/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-pending-amber">{grupo.linhas.length} linha(s)</span>
                </div>
                <p className="mt-1 text-xs text-on-surface-variant">Linhas: {descreverLinhas(grupo.linhas)}</p>
                <div className="mt-2 space-y-2">
                  <select
                    aria-label={`Escolher ${ROTULO_CADASTRO[grupo.campo]} para ${grupo.nome}`}
                    defaultValue=""
                    onChange={(event) => {
                      const id = event.target.value;
                      if (!id) return;
                      const selecionado = lista.find((item) => item.id === id);
                      onAplicarCadastro(grupo.campo, grupo.nome, id, selecionado ? { id, nome: selecionado.nome } : { id, nome: grupo.nome });
                    }}
                    className={classeCampo}
                  >
                    <option value="">Usar cadastro existente…</option>
                    {lista.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                  </select>
                  {grupo.sugestoes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-secondary"><Lightbulb className="h-3 w-3" />Parecidos:</span>
                      {grupo.sugestoes.map((sugestao) => (
                        <button key={sugestao.id} type="button" onClick={() => onAplicarCadastro(grupo.campo, grupo.nome, sugestao.id, sugestao)} className="rounded-full border border-surface-border px-2 py-0.5 text-[10px] font-bold text-on-surface transition hover:border-primary hover:text-primary">{sugestao.nome}</button>
                      ))}
                    </div>
                  )}
                  {grupo.campo !== 'conta' && (
                    <button type="button" onClick={() => onCadastrarNovo(grupo.campo, grupo.nome)} className="inline-flex items-center gap-1 text-[10px] font-bold text-primary">
                      <Plus className="h-3 w-3" />Cadastrar novo {ROTULO_CADASTRO[grupo.campo]}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {outras.map((grupo) => (
            <div key={grupo.rotulo} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border p-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-on-surface">{grupo.rotulo}</p>
                <p className="mt-1 text-xs text-on-surface-variant">Linhas: {descreverLinhas(grupo.linhas)}</p>
              </div>
              <button type="button" onClick={() => onIrParaLinha(grupo.linhas[0])} className="inline-flex items-center gap-1 rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface transition hover:border-primary hover:text-primary">
                <ArrowRight className="h-3.5 w-3.5" />Ir para a linha
              </button>
            </div>
          ))}
        </div>

        <footer className="flex justify-end border-t border-surface-border p-4">
          <button type="button" onClick={onFechar} className="rounded-xl border border-surface-border px-4 py-2.5 text-sm font-bold text-on-surface transition hover:bg-surface">Fechar</button>
        </footer>
      </motion.section>
    </div>
  );
}
