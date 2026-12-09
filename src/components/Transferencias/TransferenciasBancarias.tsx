import { memo, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeftRight, CheckCircle2, Info, Landmark, LoaderCircle } from 'lucide-react';
import MoneyInput from '../MoneyInput';
import AccountFilterCards from '../Lancamentos/AccountFilterCards';
import DecisaoTransferenciaModal from './DecisaoTransferenciaModal';
import { useCategorias, useCentrosCusto, useContas, useContasSaldos, useCriarTransferencia, useConfirmarTransferencia, useConciliarTransferenciasManual, useDecidirTransferencia, useEstornarTransferencia, useTransferencias } from '../../hooks/useData';
import { useDragScroll } from '../../hooks/useDragScroll';
import { useAuth } from '../../hooks/useAuth';
import type { TransferenciaBancaria, TransferenciaStatus } from '../../types';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dataFormatada = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const dataHoraFormatada = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const classeCampo = 'w-full rounded-lg border border-surface-border bg-white px-3 py-2.5 text-sm text-on-surface outline-none transition focus-visible:ring-2 focus-visible:ring-primary dark:bg-surface disabled:cursor-not-allowed disabled:opacity-60';
const classeRotulo = 'mb-1.5 block text-xs font-black uppercase tracking-widest text-secondary';

function hojeLocal(): string {
  const hoje = new Date();
  const offset = hoje.getTimezoneOffset() * 60000;
  return new Date(hoje.getTime() - offset).toISOString().slice(0, 10);
}

function emCentavos(valor: string): number {
  if (!valor.trim()) return 0;
  const convertido = Math.round(Number(valor.replace(/\./g, '').replace(',', '.')) * 100);
  return Number.isFinite(convertido) ? convertido : 0;
}

const statusTransferencia: Record<TransferenciaStatus, { label: string; cor: string }> = {
  aberta: { label: 'Aberta', cor: 'text-secondary' },
  aguardando_destino: { label: 'Aguardando destino', cor: 'text-pending-amber' },
  conciliada_pendente_master: { label: 'Conciliada — aguardando Financeiro', cor: 'text-primary' },
  conciliada: { label: 'Concluída', cor: 'text-bank-truth-green' },
  estornada: { label: 'Estornada', cor: 'text-alert-red' },
};
const gruposSituacao = [
  { id: 'pendentes', label: 'Pendentes de confirmação' },
  { id: 'concluidas', label: 'Concluídas' },
  { id: 'reprovadas', label: 'Reprovadas' },
  { id: 'estornadas', label: 'Estornadas' },
] as const;
type GrupoSituacaoId = typeof gruposSituacao[number]['id'];

/**
 * Situação da transferência na tela. A reprovação encerra a transferência: ela não volta
 * para a fila de confirmação e não aceita mais nenhuma ação, então sai dos pendentes assim
 * que existe data de reprovação — mesmo com o status de origem ainda gravado como 'aberta'.
 */
function grupoDaTransferencia(transferencia: TransferenciaBancaria): GrupoSituacaoId {
  if (transferencia.status === 'estornada') return 'estornadas';
  if (transferencia.reprovado_em) return 'reprovadas';
  if (transferencia.status === 'conciliada') return 'concluidas';
  return 'pendentes';
}

/**
 * Transferência que pode ser conciliada manualmente: já aprovada (títulos confirmados pelo
 * Master) e ainda sem conciliação em algum dos lados. Só existe quando não há extrato
 * bancário para conciliar — dados antigos migrados.
 */
function podeConciliarManualmente(transferencia: TransferenciaBancaria): boolean {
  return transferencia.status === 'conciliada'
    && !transferencia.conciliacao_manual_em
    && (!transferencia.transacao_origem_id || !transferencia.transacao_destino_id);
}

function rotuloLadoConciliacao(transferencia: TransferenciaBancaria, lado: 'origem' | 'destino'): string {
  const transacaoId = lado === 'origem' ? transferencia.transacao_origem_id : transferencia.transacao_destino_id;
  if (transacaoId) return 'conciliada';
  if (transferencia.status === 'conciliada' && transferencia.conciliacao_manual_em) return 'conciliada manualmente';
  return 'pendente';
}

function formatarData(data: string): string {
  return dataFormatada.format(new Date(`${data}T00:00:00Z`));
}

function linhaTransferencia(
  transferencia: TransferenciaBancaria,
  role: string,
  abrirDecisao: (transferencia: TransferenciaBancaria, modo: 'aprovar' | 'reprovar' | 'estornar') => void,
  selecao: { elegivel: boolean; marcada: boolean; onAlternar: () => void },
) {
  const status = statusTransferencia[transferencia.status];
  const reprovada = Boolean(transferencia.reprovado_em);
  const pendente = grupoDaTransferencia(transferencia) === 'pendentes';
  const rotuloStatus = reprovada
    ? 'Reprovada'
    : transferencia.status === 'aberta' && !transferencia.confirmado_em
      ? 'Aguardando Confirmação'
      : pendente && transferencia.confirmado_em
        ? 'Aguardando Financeiro'
        : status.label;
  const corStatus = reprovada ? 'text-alert-red' : status.cor;
  // Reprovada é uma transferência encerrada e, depois de confirmada, o trabalho nesta tela
  // terminou: nenhum botão fica aqui. Reprovar e estornar passam a ser feitos no Financeiro.
  const acoesDisponiveis = pendente && !transferencia.confirmado_em;
  return (
    <article key={transferencia.id} data-testid={`transferencia-${transferencia.id}`} className="border-b border-surface-border/70 py-4 last:border-b-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-on-surface-variant">{formatarData(transferencia.data_transferencia)}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-bold text-on-surface">
            <span>{transferencia.conta_origem?.nome || 'Conta de origem'}</span>
            <ArrowLeftRight aria-hidden="true" className="h-4 w-4 shrink-0 text-secondary" />
            <span>{transferencia.conta_destino?.nome || 'Conta de destino'}</span>
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Conciliação: origem {rotuloLadoConciliacao(transferencia, 'origem')} · destino {rotuloLadoConciliacao(transferencia, 'destino')}
          </p>
          {pendente && !transferencia.confirmado_em && <p className="mt-1 text-xs text-primary">Confirme os dados da transferência para movimentar o saldo operacional (saída na origem e entrada no destino) e enviar os títulos ao Financeiro como “Pend. Gestor”. A aprovação — e o efeito no saldo confirmado — é feita pelo Master no Financeiro. A conciliação do extrato pode ser feita depois, inclusive pelo gerente.</p>}
          {pendente && transferencia.confirmado_em && <p className="mt-1 text-xs text-primary">Títulos já no Financeiro como “Pend. Gestor”, aguardando aprovação do Master. O saldo operacional já foi movimentado; o saldo confirmado só muda na aprovação. A conciliação do extrato é opcional e pode ser feita depois.</p>}
          {transferencia.confirmado_em && !reprovada && <p className="mt-1 text-xs text-bank-truth-green">Dados confirmados em {dataHoraFormatada.format(new Date(transferencia.confirmado_em))}</p>}
          {transferencia.status === 'conciliada' && transferencia.conciliacao_manual_em && (
            <p className="mt-1 text-xs text-bank-truth-green">
              Conciliada manualmente em {dataHoraFormatada.format(new Date(transferencia.conciliacao_manual_em))} — sem extrato bancário.
            </p>
          )}
          {transferencia.tarifa && <p className="mt-1 text-xs text-on-surface-variant">Tarifa: {moeda.format(Number(transferencia.tarifa.valor_previsto))}</p>}
          {transferencia.status === 'conciliada' && transferencia.aprovado_em && <p className="mt-1 text-xs text-bank-truth-green">Aprovada em {dataHoraFormatada.format(new Date(transferencia.aprovado_em))}</p>}
          {transferencia.status === 'conciliada' && <p className="mt-1 text-xs text-bank-truth-green">Saldos ajustados: {moeda.format(-Number(transferencia.valor))} em {transferencia.conta_origem?.nome || 'conta de origem'} · {moeda.format(Number(transferencia.valor))} em {transferencia.conta_destino?.nome || 'conta de destino'}{transferencia.tarifa ? ` · tarifa de ${moeda.format(Number(transferencia.tarifa.valor_previsto))} em ${transferencia.conta_origem?.nome || 'conta de origem'}` : ''}</p>}
          {transferencia.reprovado_em && <p className="mt-1 text-xs text-alert-red">Reprovada em {dataHoraFormatada.format(new Date(transferencia.reprovado_em))}{transferencia.motivo_reprovacao ? ` · ${transferencia.motivo_reprovacao}` : ''}</p>}
          {transferencia.estornado_em && <p className="mt-1 text-xs text-alert-red">Estornada em {dataHoraFormatada.format(new Date(transferencia.estornado_em))}{transferencia.motivo_estorno ? ` · ${transferencia.motivo_estorno}` : ''}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:justify-end">
          {selecao.elegivel && (
            <label className="flex items-center gap-2 rounded-lg border border-surface-border px-2.5 py-1.5 text-xs font-bold text-on-surface-variant">
              <input
                type="checkbox"
                data-testid="transferencia-conciliar-checkbox"
                aria-label={`Selecionar para conciliação manual: ${transferencia.conta_origem?.nome || 'conta de origem'} → ${transferencia.conta_destino?.nome || 'conta de destino'}`}
                checked={selecao.marcada}
                onChange={selecao.onAlternar}
                className="h-4 w-4 cursor-pointer accent-primary"
              />
              Conciliar
            </label>
          )}
          <span className="text-sm font-black text-on-surface">{moeda.format(Number(transferencia.valor))}</span>
          <span className={`text-xs font-bold ${corStatus}`}>{rotuloStatus}</span>
          {acoesDisponiveis && pendente && (role === 'master' || role === 'gerente') && (
            <button type="button" onClick={() => abrirDecisao(transferencia, 'aprovar')} className="rounded-lg bg-bank-truth-green px-3 py-2 text-xs font-bold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Confirmar</button>
          )}
          {acoesDisponiveis && pendente && role === 'master' && (
            <button type="button" onClick={() => abrirDecisao(transferencia, 'reprovar')} className="rounded-lg bg-alert-red px-3 py-2 text-xs font-bold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Reprovar</button>
          )}
          {acoesDisponiveis && role === 'master' && (
            <button type="button" onClick={() => abrirDecisao(transferencia, 'estornar')} className="rounded-lg border border-alert-red/40 px-3 py-2 text-xs font-bold text-alert-red transition hover:bg-alert-red/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Estornar</button>
          )}
        </div>
      </div>
    </article>
  );
}

function TransferenciasBancarias() {
  const { role } = useAuth();
  const { data: contasData = [] } = useContas();
  const { data: contasSaldos = [] } = useContasSaldos();
  const { data: categoriasData = [] } = useCategorias();
  const { data: centrosData = [] } = useCentrosCusto();
  const { data: transferencias = [], isLoading, isError } = useTransferencias();
  const dragScrollContas = useDragScroll();
  const transferenciasPendentes = transferencias.filter((transferencia) => grupoDaTransferencia(transferencia) === 'pendentes');
  const transferenciasAguardandoConfirmacao = transferenciasPendentes.filter((transferencia) => !transferencia.confirmado_em).length;
  const transferenciasAguardandoFinanceiro = transferenciasPendentes.filter((transferencia) => Boolean(transferencia.confirmado_em)).length;
  const { criarTransferencia, isCreating } = useCriarTransferencia();
  const { confirmarTransferencia, isConfirmando } = useConfirmarTransferencia();
  const { decidirTransferencia, isDecidindo } = useDecidirTransferencia();
  const { estornarTransferencia, isEstornando } = useEstornarTransferencia();
  const { conciliarTransferenciasManual, isConciliandoManual } = useConciliarTransferenciasManual();
  const contas = useMemo(() => contasData.filter((conta) => !('status' in conta) || conta.status !== 'excluido'), [contasData]);
  const categorias = useMemo(() => categoriasData.filter((categoria) => categoria.tipo === 'saida' && (!('status' in categoria) || categoria.status !== 'excluido')), [categoriasData]);
  const centros = useMemo(() => centrosData.filter((centro) => !('status' in centro) || centro.status !== 'excluido'), [centrosData]);
  const accountCardsData = useMemo(() => contas.map((conta) => {
    const saldo = contasSaldos.find((item) => item.conta_id === conta.id);
    return {
      ...conta,
      auditadoBalance: saldo ? Number(saldo.saldo_confirmado) : (conta.saldo_inicial || 0),
      operacionalBalance: saldo ? Number(saldo.saldo_operacional) : (conta.saldo_inicial || 0),
    };
  }), [contas, contasSaldos]);

  const [contasSelecionadas, setContasSelecionadas] = useState<string[]>([]);
  const [gruposAtivos, setGruposAtivos] = useState<GrupoSituacaoId[]>(() => gruposSituacao.map((grupo) => grupo.id));
  const [contaOrigemId, setContaOrigemId] = useState('');
  const [contaDestinoId, setContaDestinoId] = useState('');
  const [valor, setValor] = useState('');
  const [dataTransferencia, setDataTransferencia] = useState(hojeLocal);
  const [observacao, setObservacao] = useState('');
  const [tarifa, setTarifa] = useState('');
  const [tarifaCategoriaId, setTarifaCategoriaId] = useState('');
  const [tarifaCentroCustoId, setTarifaCentroCustoId] = useState('');
  const [erro, setErro] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [transferenciaDecisao, setTransferenciaDecisao] = useState<TransferenciaBancaria | null>(null);
  const [modoDecisao, setModoDecisao] = useState<'aprovar' | 'reprovar' | 'estornar' | null>(null);
  const [erroDecisao, setErroDecisao] = useState('');
  const [selecionadasConciliacao, setSelecionadasConciliacao] = useState<string[]>([]);
  const [mensagemConciliacao, setMensagemConciliacao] = useState<{ texto: string; tipo: 'sucesso' | 'erro' } | null>(null);
  const tarifaCentavos = emCentavos(tarifa);
  const transferenciasFiltradas = useMemo(() => transferencias.filter((transferencia) => {
    const correspondeConta = contasSelecionadas.length === 0
      || contasSelecionadas.includes(transferencia.conta_origem_id)
      || contasSelecionadas.includes(transferencia.conta_destino_id);
    return correspondeConta && gruposAtivos.includes(grupoDaTransferencia(transferencia));
  }), [transferencias, contasSelecionadas, gruposAtivos]);
  const filtroAtivo = contasSelecionadas.length > 0 || gruposAtivos.length !== gruposSituacao.length;
  const podeConciliar = role === 'master' || role === 'gerente';
  const transferenciasConciliareis = useMemo(
    () => transferenciasFiltradas.filter(podeConciliarManualmente),
    [transferenciasFiltradas],
  );

  // A seleção acompanha a lista visível: some sozinha quando um filtro esconde a transferência
  // ou quando a conciliação manual a retira da fila.
  useEffect(() => {
    const elegiveis = new Set(transferenciasConciliareis.map((transferencia) => transferencia.id));
    setSelecionadasConciliacao((atuais) => {
      const mantidas = atuais.filter((id) => elegiveis.has(id));
      return mantidas.length === atuais.length ? atuais : mantidas;
    });
  }, [transferenciasConciliareis]);

  const alternarSelecaoConciliacao = (id: string) => {
    setSelecionadasConciliacao((atuais) => (atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id]));
  };

  const todasConciliareisSelecionadas = transferenciasConciliareis.length > 0
    && transferenciasConciliareis.every((transferencia) => selecionadasConciliacao.includes(transferencia.id));

  const alternarTodasConciliareis = () => {
    setSelecionadasConciliacao(todasConciliareisSelecionadas ? [] : transferenciasConciliareis.map((transferencia) => transferencia.id));
  };

  const conciliarSelecionadas = async () => {
    if (selecionadasConciliacao.length === 0) return;
    setMensagemConciliacao(null);
    try {
      const { conciliadas } = await conciliarTransferenciasManual(selecionadasConciliacao);
      setSelecionadasConciliacao([]);
      setMensagemConciliacao({
        texto: `${conciliadas} ${conciliadas === 1 ? 'transferência conciliada' : 'transferências conciliadas'} manualmente. Os títulos já aparecem no Extrato.`,
        tipo: 'sucesso',
      });
    } catch (error) {
      setMensagemConciliacao({
        texto: error instanceof Error ? error.message : 'Não foi possível conciliar as transferências selecionadas.',
        tipo: 'erro',
      });
    }
  };

  const abrirDecisao = (transferencia: TransferenciaBancaria, modo: 'aprovar' | 'reprovar' | 'estornar') => {
    setTransferenciaDecisao(transferencia);
    setModoDecisao(modo);
    setErroDecisao('');
    setConfirmacao('');
  };

  const cancelarDecisao = () => {
    setModoDecisao(null);
    setTransferenciaDecisao(null);
    setErroDecisao('');
  };

  const confirmarDecisao = async (justificativa: string) => {
    if (!transferenciaDecisao || !modoDecisao) return;
    setErroDecisao('');
    try {
      if (modoDecisao === 'aprovar') {
        await confirmarTransferencia({ transferenciaId: transferenciaDecisao.id });
      } else if (modoDecisao === 'estornar') {
        await estornarTransferencia({ transferenciaId: transferenciaDecisao.id, motivo: justificativa });
      } else {
        await decidirTransferencia({ transferenciaId: transferenciaDecisao.id, aprovado: false, justificativa });
      }
      setErro('');
      setConfirmacao(modoDecisao === 'aprovar' ? 'Dados da transferência confirmados.' : modoDecisao === 'reprovar' ? 'Transferência reprovada.' : 'Transferência estornada.');
      cancelarDecisao();
    } catch (error) {
      setErroDecisao(error instanceof Error ? error.message : 'Não foi possível concluir a ação na transferência.');
    }
  };

  const limparFormulario = () => {
    setContaOrigemId('');
    setContaDestinoId('');
    setValor('');
    setDataTransferencia(hojeLocal());
    setObservacao('');
    setTarifa('');
    setTarifaCategoriaId('');
    setTarifaCentroCustoId('');
  };

  const enviar = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErro('');
    setConfirmacao('');
    const valorCentavos = emCentavos(valor);

    if (!contaOrigemId || !contaDestinoId) {
      setErro('Selecione as contas de origem e destino.');
      return;
    }
    if (contaOrigemId === contaDestinoId) {
      setErro('As contas de origem e destino devem ser diferentes.');
      return;
    }
    if (valorCentavos <= 0) {
      setErro('Informe um valor maior que zero.');
      return;
    }
    if (!dataTransferencia) {
      setErro('Informe a data da transferência.');
      return;
    }

    const origemNome = contas.find((conta) => conta.id === contaOrigemId)?.nome || 'Conta de origem';
    const destinoNome = contas.find((conta) => conta.id === contaDestinoId)?.nome || 'Conta de destino';
    try {
      await criarTransferencia({
        contaOrigemId,
        contaDestinoId,
        valorCentavos,
        dataTransferencia,
        tarifaCentavos,
        tarifaCategoriaId: tarifaCategoriaId || undefined,
        tarifaCentroCustoId: tarifaCentroCustoId || undefined,
        observacao,
      });
      setConfirmacao(`Transferência registrada e aprovada: ${origemNome} → ${destinoNome} · ${moeda.format(valorCentavos / 100)} · ${formatarData(dataTransferencia)}.`);
      limparFormulario();
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível registrar a transferência.');
    }
  };

  return (
    <div className="space-y-5">
      <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-surface-border bg-white p-5 dark:bg-surface">
        <header className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Landmark aria-hidden="true" className="h-5 w-5" /></div>
          <div>
            <h1 className="text-lg font-black text-on-surface">Nova transferência</h1>
            <p className="text-sm text-on-surface-variant">Registre uma movimentação entre contas bancárias.</p>
          </div>
        </header>

        <p className="mb-5 flex items-start gap-2 rounded-lg bg-primary/5 p-3 text-sm text-on-surface-variant"><Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />A transferência é uma movimentação entre contas e não entra no resultado (DRE). Ela é registrada já aprovada — os títulos não passam pelo Financeiro como “Pend. Gestor” e os saldos operacional e confirmado mudam na hora.</p>

        <form onSubmit={enviar} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="transferencia-origem" className={classeRotulo}>Conta de origem</label>
              <select id="transferencia-origem" aria-label="Conta de origem" value={contaOrigemId} onChange={(event) => setContaOrigemId(event.target.value)} className={classeCampo}>
                <option value="">Selecione a conta de origem</option>
                {contas.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="transferencia-destino" className={classeRotulo}>Conta de destino</label>
              <select id="transferencia-destino" aria-label="Conta de destino" value={contaDestinoId} onChange={(event) => setContaDestinoId(event.target.value)} className={classeCampo}>
                <option value="">Selecione a conta de destino</option>
                {contas.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="transferencia-valor" className={classeRotulo}>Valor</label>
              <MoneyInput id="transferencia-valor" aria-label="Valor da transferência" value={valor} onChange={setValor} placeholder="0,00" className={`${classeCampo} text-right font-bold`} />
            </div>
            <div>
              <label htmlFor="transferencia-data" className={classeRotulo}>Data da transferência</label>
              <input id="transferencia-data" aria-label="Data da transferência" type="date" value={dataTransferencia} onChange={(event) => setDataTransferencia(event.target.value)} className={classeCampo} />
            </div>
          </div>

          <div>
            <label htmlFor="transferencia-observacao" className={classeRotulo}>Observação (opcional)</label>
            <input id="transferencia-observacao" aria-label="Observação da transferência" value={observacao} onChange={(event) => setObservacao(event.target.value)} className={classeCampo} placeholder="Observação" />
          </div>

          <fieldset className="rounded-lg border border-surface-border p-4">
            <legend className="px-1 text-xs font-black uppercase tracking-widest text-secondary">Tarifa bancária (opcional)</legend>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="transferencia-tarifa" className={classeRotulo}>Valor da tarifa</label>
                <MoneyInput id="transferencia-tarifa" aria-label="Valor da tarifa bancária" value={tarifa} onChange={setTarifa} placeholder="0,00" className={`${classeCampo} text-right font-bold`} />
              </div>
              <div>
                <label htmlFor="transferencia-tarifa-categoria" className={classeRotulo}>Categoria</label>
                <select id="transferencia-tarifa-categoria" aria-label="Categoria da tarifa" value={tarifaCategoriaId} onChange={(event) => setTarifaCategoriaId(event.target.value)} disabled={tarifaCentavos <= 0} className={classeCampo}>
                  <option value="">Selecione a categoria</option>
                  {categorias.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nome}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="transferencia-tarifa-centro" className={classeRotulo}>Centro de custo</label>
                <select id="transferencia-tarifa-centro" aria-label="Centro de custo da tarifa" value={tarifaCentroCustoId} onChange={(event) => setTarifaCentroCustoId(event.target.value)} disabled={tarifaCentavos <= 0} className={classeCampo}>
                  <option value="">Selecione o centro de custo</option>
                  {centros.map((centro) => <option key={centro.id} value={centro.id}>{centro.nome}</option>)}
                </select>
              </div>
            </div>
          </fieldset>

          {erro && <p role="alert" className="rounded-lg bg-alert-red/10 p-3 text-sm font-semibold text-alert-red">{erro}</p>}
          {confirmacao && <p role="status" className="flex items-start gap-2 rounded-lg bg-bank-truth-green/10 p-3 text-sm font-semibold text-bank-truth-green"><CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{confirmacao}</p>}
          <button type="submit" disabled={isCreating} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
            {isCreating ? <><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />Registrando…</> : <><ArrowLeftRight aria-hidden="true" className="h-4 w-4" />Registrar transferência</>}
          </button>
        </form>
      </motion.section>

      <div className="space-y-4">
        <AccountFilterCards
          accounts={accountCardsData}
          selectedIds={contasSelecionadas}
          onSelect={setContasSelecionadas}
          dragScrollProps={dragScrollContas.props}
          dragScrollRef={dragScrollContas.ref}
          valueFormatter={(val: number) => moeda.format(val)}
        />
        <div className="flex flex-wrap items-center gap-2" aria-label="Filtrar por situação da transferência">
          <span className="mr-1 text-xs font-bold text-on-surface-variant">Situação:</span>
          {gruposSituacao.map((grupo) => {
            const selecionado = gruposAtivos.includes(grupo.id);
            return <button
              key={grupo.id}
              type="button"
              aria-pressed={selecionado}
              onClick={() => setGruposAtivos((ativos) => selecionado
                ? ativos.filter((id) => id !== grupo.id)
                : [...ativos, grupo.id])}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selecionado ? 'border-primary bg-primary/5 text-primary' : 'border-surface-border text-on-surface-variant'}`}
            >
              {grupo.label}
            </button>;
          })}
        </div>
      </div>

      <section className="rounded-xl border border-surface-border bg-white p-5 dark:bg-surface">
        <header className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-xs font-black uppercase tracking-widest text-secondary">Transferências registradas</h2>
          <div className="flex items-center gap-2">
            {(role === 'master' || role === 'gerente') && transferenciasAguardandoConfirmacao > 0 && <span className="rounded-full border border-amber-100 bg-amber-50 px-2 py-1 text-[10px] font-black text-amber-700">{transferenciasAguardandoConfirmacao} aguardando confirmação dos dados</span>}
            {role === 'master' && transferenciasAguardandoFinanceiro > 0 && <span className="rounded-full border border-primary/20 bg-primary/10 px-2 py-1 text-[10px] font-black text-primary">{transferenciasAguardandoFinanceiro} aguardando aprovação no Financeiro</span>}
            <span className="text-xs text-on-surface-variant">{filtroAtivo ? `${transferenciasFiltradas.length} de ${transferencias.length}` : transferencias.length}</span>
          </div>
        </header>
        {podeConciliar && transferenciasConciliareis.length > 0 && (
          <div className="mb-4 flex flex-col gap-3 rounded-lg border border-surface-border bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <label className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                <input
                  type="checkbox"
                  data-testid="transferencias-selecionar-todas"
                  checked={todasConciliareisSelecionadas}
                  onChange={alternarTodasConciliareis}
                  className="h-4 w-4 cursor-pointer accent-primary"
                />
                Selecionar todas as conciliáveis ({transferenciasConciliareis.length})
              </label>
              <p className="text-xs text-on-surface-variant">Conciliação manual de transferências antigas já aprovadas pelo Master, sem extrato bancário para conciliar.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-on-surface-variant">{selecionadasConciliacao.length} selecionada(s)</span>
              <button
                type="button"
                data-testid="transferencias-conciliar-selecionadas"
                onClick={() => void conciliarSelecionadas()}
                disabled={selecionadasConciliacao.length === 0 || isConciliandoManual}
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isConciliandoManual ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="h-4 w-4" />}
                Conciliar selecionadas
              </button>
            </div>
          </div>
        )}
        {mensagemConciliacao && (
          <p role={mensagemConciliacao.tipo === 'erro' ? 'alert' : 'status'} className={`mb-4 flex items-start gap-2 rounded-lg p-3 text-sm font-semibold ${mensagemConciliacao.tipo === 'erro' ? 'bg-alert-red/10 text-alert-red' : 'bg-bank-truth-green/10 text-bank-truth-green'}`}>
            {mensagemConciliacao.tipo === 'sucesso' && <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />}
            {mensagemConciliacao.texto}
          </p>
        )}
        {isLoading ? <p role="status" className="py-5 text-sm text-on-surface-variant">Carregando transferências…</p>
          : isError ? <p role="alert" className="py-5 text-sm text-alert-red">Não foi possível carregar o histórico de transferências.</p>
            : transferencias.length === 0 ? <p className="py-5 text-sm text-on-surface-variant">Nenhuma transferência registrada</p>
              : transferenciasFiltradas.length === 0 ? <p className="py-5 text-sm text-on-surface-variant">Nenhuma transferência corresponde aos filtros selecionados.</p>
                : <div>{transferenciasFiltradas.map((transferencia) => linhaTransferencia(
                  transferencia,
                  role,
                  abrirDecisao,
                  {
                    elegivel: podeConciliar && podeConciliarManualmente(transferencia),
                    marcada: selecionadasConciliacao.includes(transferencia.id),
                    onAlternar: () => alternarSelecaoConciliacao(transferencia.id),
                  },
                ))}</div>}
      </section>
      <DecisaoTransferenciaModal
        modo={modoDecisao}
        transferencia={transferenciaDecisao}
        processando={isConfirmando || isDecidindo || isEstornando}
        erro={erroDecisao}
        onCancelar={cancelarDecisao}
        onConfirmar={(justificativa) => void confirmarDecisao(justificativa)}
      />
    </div>
  );
}

// Mantém o próprio estado (filtros, formulário). Sem memo, trocar de aba na
// Conciliação re-renderizava toda a lista de transferências.
export default memo(TransferenciasBancarias);
