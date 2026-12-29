import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';
import { useCategoriasAjuste, useCategorias, useCentrosCusto, useEntidades, useContas } from '../../hooks/useData';
import { mensagemErroNomeDuplicado, podeSalvarNome } from '../../utils/validacaoNomes';
import { estaAtivo } from '../../utils/statusCadastro';

interface AvrMassaModalProps {
  isOpen: boolean;
  lancamentoIds: string[];
  aplicar: (args: { id: string; data: any }) => Promise<any>;
  onClose: () => void;
  onAplicado: () => void;
}

interface AvrMassaForm {
  tipo: string;
  condicao: string;
  categoria_id: string;
  centro_custo_id: string;
  entidade_id: string;
  conta_bancaria_id: string;
  data_emissao: string;
  data_vencimento: string;
  data_competencia: string;
  observacoes: string;
}

interface AvrMassaResultado {
  atualizados: number;
  falhas: { id: string; mensagem: string }[];
}

const formularioVazio: AvrMassaForm = {
  tipo: '',
  condicao: '',
  categoria_id: '',
  centro_custo_id: '',
  entidade_id: '',
  conta_bancaria_id: '',
  data_emissao: '',
  data_vencimento: '',
  data_competencia: '',
  observacoes: '',
};

const classeSelect = 'h-10 w-full bg-white border-2 border-primary/10 rounded-xl px-3 text-xs font-bold outline-none focus:border-primary';
const classeLabel = 'text-[9px] font-black uppercase text-primary tracking-widest';

export default function AvrMassaModal({ isOpen, lancamentoIds, aplicar, onClose, onAplicado }: AvrMassaModalProps) {
  const { categoriasAjuste = [], createCategoriaAjuste } = useCategoriasAjuste();
  const { data: categorias = [] } = useCategorias();
  const { data: centrosCusto = [] } = useCentrosCusto();
  const { data: entidades = [] } = useEntidades();
  const { data: contas = [] } = useContas();
  const [motivoId, setMotivoId] = useState('');
  const [form, setForm] = useState<AvrMassaForm>(formularioVazio);
  const [erro, setErro] = useState('');
  const [isNovoMotivoOpen, setIsNovoMotivoOpen] = useState(false);
  const [novoMotivoNome, setNovoMotivoNome] = useState('');
  const [aplicando, setAplicando] = useState(false);
  const [resultado, setResultado] = useState<AvrMassaResultado | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMotivoId('');
      setForm(formularioVazio);
      setErro('');
      setAplicando(false);
      setResultado(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const motivosAtivos = (categoriasAjuste as any[]).filter(motivo => motivo.tipo === 'avr' && estaAtivo(motivo));
  const categoriasAtivas = (categorias as any[]).filter(categoria => categoria.status !== 'excluido' && (!form.tipo || categoria.tipo === form.tipo));
  const centrosAtivos = (centrosCusto as any[]).filter(centro => centro.status !== 'excluido');
  const entidadesAtivas = (entidades as any[]).filter(entidade => entidade.status_base !== 'inativo' && entidade.status_base !== 'bpi');
  const contasAtivas = (contas as any[]).filter(conta => conta.status !== 'excluido');
  const motivoSelecionado = motivosAtivos.find(motivo => motivo.id === motivoId);

  const atualizarCampo = (campo: keyof AvrMassaForm, valor: string) => {
    setForm(atual => ({ ...atual, [campo]: valor }));
    setErro('');
  };

  const atualizarTipo = (tipo: string) => {
    const categoriaSelecionada = (categorias as any[]).find(categoria => categoria.id === form.categoria_id);
    setForm(atual => ({
      ...atual,
      tipo,
      categoria_id: tipo && categoriaSelecionada && categoriaSelecionada.tipo !== tipo ? '' : atual.categoria_id,
    }));
    setErro('');
  };

  const salvarNovoMotivo = async (event: FormEvent) => {
    event.preventDefault();
    if (!podeSalvarNome(novoMotivoNome, categoriasAjuste, { nomeDe: (motivo) => motivo.nome, rotulo: 'motivo de ajuste' })) return;
    try {
      const result = await createCategoriaAjuste({ nome: novoMotivoNome, tipo: 'avr' });
      setMotivoId(result.id);
      setIsNovoMotivoOpen(false);
      setNovoMotivoNome('');
      setErro('');
    } catch (error) {
      setErro(mensagemErroNomeDuplicado(error) ?? (error instanceof Error ? error.message : 'Erro ao criar motivo de ajuste.'));
    }
  };

  const aplicarAvr = async () => {
    if (!motivoSelecionado) {
      setErro('Selecione um motivo para o AVR.');
      return;
    }
    const camposPreenchidos = Object.values(form).some(valor => typeof valor === 'string' && valor.trim() !== '');
    if (!camposPreenchidos) {
      setErro('Selecione ao menos um campo para alterar.');
      return;
    }

    setErro('');
    setAplicando(true);
    let atualizados = 0;
    const falhas: AvrMassaResultado['falhas'] = [];

    for (const id of lancamentoIds) {
      const data: any = {
        tipo_baixa: 'avr',
        avr_somente_dados: true,
        valor_pago: 0,
        parcela_valor: 0,
        data_pagamento: '',
        motivo_ajuste: motivoSelecionado.nome,
      };
      if (form.tipo) data.tipo = form.tipo;
      if (form.condicao) data.condicao = form.condicao;
      if (form.categoria_id) data.categoria_id = form.categoria_id;
      if (form.centro_custo_id) data.centro_custo_id = form.centro_custo_id;
      if (form.entidade_id) data.entidade_id = form.entidade_id;
      if (form.conta_bancaria_id) data.conta_bancaria_id = form.conta_bancaria_id;
      if (form.data_emissao) data.data_emissao = form.data_emissao;
      if (form.data_vencimento) data.data_vencimento = form.data_vencimento;
      if (form.data_competencia) data.data_competencia = form.data_competencia;
      if (form.observacoes.trim()) data.observacoes = form.observacoes.trim();

      try {
        await aplicar({ id, data });
        atualizados += 1;
      } catch (erroAplicacao) {
        const mensagem = (erroAplicacao as { message?: string } | null)?.message || 'Não foi possível aplicar o AVR neste título.';
        falhas.push({ id, mensagem });
      }
    }

    setResultado({ atualizados, falhas });
    setAplicando(false);
  };

  const fecharResultado = () => {
    if (resultado && resultado.atualizados > 0) onAplicado();
    else onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={event => event.stopPropagation()}>
      <div data-testid="avr-massa-modal" role="dialog" aria-modal="true" aria-labelledby="avr-massa-titulo" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-primary/10 p-6">
          <h2 id="avr-massa-titulo" className="text-lg font-black uppercase tracking-tight text-primary">AVR em Massa</h2>
          <p className="mt-1 text-xs font-bold text-secondary">Aplica as informações aos títulos selecionados. Nenhum valor é alterado.</p>
          <p className="mt-3 text-[10px] font-black uppercase tracking-widest text-neutral-500">{lancamentoIds.length} título(s) selecionado(s)</p>
        </div>

        <div className="space-y-5 p-6">
          {resultado ? (
            <div data-testid="avr-massa-resultado" className="space-y-3 rounded-xl border-2 border-primary/10 bg-white p-5">
              <p className="text-sm font-black text-primary">{resultado.atualizados} título(s) atualizado(s)</p>
              {resultado.falhas.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[9px] font-black uppercase tracking-widest text-neutral-500">Títulos que não puderam ser alterados</p>
                  <ul className="list-disc space-y-1 pl-5 text-xs font-medium text-red-700">
                    {resultado.falhas.slice(0, 10).map((falha, index) => <li key={`${falha.id}-${index}`}>{falha.id}: {falha.mensagem}</li>)}
                  </ul>
                  {resultado.falhas.length > 10 && <p className="text-xs font-bold text-neutral-500">+ {resultado.falhas.length - 10} outros</p>}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5 rounded-xl border-2 border-primary/10 bg-white p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="avr-massa-motivo-select" className={classeLabel}>Motivo do AVR *</label>
                    <button type="button" onClick={() => { setNovoMotivoNome(''); setErro(''); setIsNovoMotivoOpen(true); }} disabled={aplicando} className="flex items-center gap-1 text-[8px] font-black uppercase text-primary hover:underline disabled:opacity-50"><Plus className="h-2.5 w-2.5" /> Novo</button>
                  </div>
                  <select id="avr-massa-motivo-select" data-testid="avr-massa-motivo" value={motivoId} onChange={event => { setMotivoId(event.target.value); setErro(''); }} disabled={aplicando} className={classeSelect}>
                    <option value="">Selecione o motivo...</option>
                    {motivosAtivos.map(motivo => <option key={motivo.id} value={motivo.id}>{motivo.nome}</option>)}
                  </select>
                </div>
                <label className="space-y-2">
                  <span className={classeLabel}>Tipo</span>
                  <select data-testid="avr-massa-tipo" value={form.tipo} onChange={event => atualizarTipo(event.target.value)} disabled={aplicando} className={classeSelect}>
                    <option value="">Não alterar</option><option value="entrada">Entrada</option><option value="saida">Saída</option>
                  </select>
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Condição</span>
                  <select data-testid="avr-massa-condicao" value={form.condicao} onChange={event => atualizarCampo('condicao', event.target.value)} disabled={aplicando} className={classeSelect}>
                    <option value="">Não alterar</option><option value="a_vista">À vista</option><option value="a_prazo">A prazo</option>
                  </select>
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Categoria</span>
                  <select data-testid="avr-massa-categoria" value={form.categoria_id} onChange={event => atualizarCampo('categoria_id', event.target.value)} disabled={aplicando} className={classeSelect}>
                    <option value="">Não alterar</option>
                    {categoriasAtivas.map(categoria => <option key={categoria.id} value={categoria.id}>{categoria.nome}</option>)}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Centro de Custo</span>
                  <select data-testid="avr-massa-centro-custo" value={form.centro_custo_id} onChange={event => atualizarCampo('centro_custo_id', event.target.value)} disabled={aplicando} className={classeSelect}>
                    <option value="">Não alterar</option>
                    {centrosAtivos.map(centro => <option key={centro.id} value={centro.id}>{centro.nome}</option>)}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Entidade</span>
                  <select data-testid="avr-massa-entidade" value={form.entidade_id} onChange={event => atualizarCampo('entidade_id', event.target.value)} disabled={aplicando} className={classeSelect}>
                    <option value="">Não alterar</option>
                    {entidadesAtivas.map(entidade => <option key={entidade.id} value={entidade.id}>{entidade.nome_razao_social}</option>)}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Conta Bancária</span>
                  <select data-testid="avr-massa-conta" value={form.conta_bancaria_id} onChange={event => atualizarCampo('conta_bancaria_id', event.target.value)} disabled={aplicando} className={classeSelect}>
                    <option value="">Não alterar</option>
                    {contasAtivas.map(conta => <option key={conta.id} value={conta.id}>{conta.nome_banco || conta.nome}</option>)}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Data de Emissão</span>
                  <input data-testid="avr-massa-data-emissao" type="date" value={form.data_emissao} onChange={event => atualizarCampo('data_emissao', event.target.value)} disabled={aplicando} className={classeSelect} />
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Data de Vencimento</span>
                  <input data-testid="avr-massa-data-vencimento" type="date" value={form.data_vencimento} onChange={event => atualizarCampo('data_vencimento', event.target.value)} disabled={aplicando} className={classeSelect} />
                </label>
                <label className="space-y-2">
                  <span className={classeLabel}>Data de Competência</span>
                  <input data-testid="avr-massa-data-competencia" type="date" value={form.data_competencia} onChange={event => atualizarCampo('data_competencia', event.target.value)} disabled={aplicando} className={classeSelect} />
                </label>
                <label className="space-y-2 sm:col-span-2">
                  <span className={classeLabel}>Observação</span>
                  <textarea data-testid="avr-massa-observacoes" value={form.observacoes} onChange={event => atualizarCampo('observacoes', event.target.value)} disabled={aplicando} rows={3} className="w-full resize-y rounded-xl border-2 border-primary/10 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-primary" />
                </label>
              </div>
              {erro && <p data-testid="avr-massa-erro" role="alert" className="text-xs font-bold text-red-700">{erro}</p>}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-primary/10 p-6">
          {resultado ? (
            <button type="button" onClick={fecharResultado} className="h-10 rounded-xl bg-primary px-5 text-xs font-black uppercase tracking-widest text-white">Fechar</button>
          ) : (
            <>
              <button data-testid="avr-massa-cancelar" type="button" onClick={onClose} disabled={aplicando} className="h-10 rounded-xl border-2 border-primary/10 bg-white px-5 text-xs font-black uppercase tracking-widest text-primary disabled:opacity-50">Cancelar</button>
              <button data-testid="avr-massa-confirmar" type="button" onClick={aplicarAvr} disabled={aplicando} className="h-10 rounded-xl bg-primary px-5 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50">{aplicando ? 'Aplicando...' : 'Aplicar AVR'}</button>
            </>
          )}
        </div>
      </div>
      {isNovoMotivoOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4" onClick={() => setIsNovoMotivoOpen(false)}>
          <form role="dialog" aria-modal="true" onSubmit={salvarNovoMotivo} onClick={event => event.stopPropagation()} className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header className="border-b border-primary/10 px-6 py-4">
              <h3 className="text-xs font-black uppercase tracking-widest text-primary">Novo Motivo de AVR</h3>
            </header>
            <div className="space-y-2 p-6">
              <label htmlFor="avr-massa-novo-motivo" className={classeLabel}>Nome do Motivo</label>
              <input id="avr-massa-novo-motivo" type="text" required autoFocus value={novoMotivoNome} onChange={event => { setNovoMotivoNome(event.target.value); setErro(''); }} className="h-11 w-full rounded-xl border-2 border-primary/10 bg-white px-3 text-xs font-bold outline-none focus:border-primary" />
              {erro && <p role="alert" className="text-xs font-bold text-red-700">{erro}</p>}
            </div>
            <footer className="flex justify-end gap-2 border-t border-primary/10 bg-neutral-50 p-4">
              <button type="button" onClick={() => setIsNovoMotivoOpen(false)} className="h-9 rounded-xl border-2 border-primary/10 bg-white px-4 text-[9px] font-black uppercase tracking-widest text-primary">Cancelar</button>
              <button type="submit" className="h-9 rounded-xl bg-primary px-4 text-[9px] font-black uppercase tracking-widest text-white">Salvar</button>
            </footer>
          </form>
        </div>
      )}
    </div>,
    document.body,
  );
}
