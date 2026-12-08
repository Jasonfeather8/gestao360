import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Clock3, FileSpreadsheet, LoaderCircle, RotateCcw, Search, Upload } from 'lucide-react';
import { useCategorias, useCentrosCusto, useContas, useDesfazerImportacao, useEntidades, useImportacoesDados } from '../../hooks/useData';
import { useAuth } from '../../hooks/useAuth';
import { chavesRepetidas, detectarColunas, importarLinhas, lerPlanilha, LOTES_POR_PAGINA, recalcularLinha, remontarLinhas } from '../../services/migracao';
import type { MigracaoEscolhasManuais } from '../../services/migracao';
import type { OrigemDuplicata } from '../../services/migracao/duplicatas';
import type { MigracaoCadastros, MigracaoCampo, MigracaoColunas, MigracaoLinha, PlanilhaMigracao } from '../../types';
import { podeSalvarNome, similaridadeNomes } from '../../utils/validacaoNomes';
import { mensagemDoErro } from '../../services/erros';
import PendenciasMigracao from './PendenciasMigracao';
import type { CampoPendencia, GrupoPendencia, GrupoPendenciaSimples } from './PendenciasMigracao';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const LINHAS_POR_PAGINA = 100;
const campos: { campo: MigracaoCampo; rotulo: string }[] = [
  { campo: 'valor', rotulo: 'Valor' }, { campo: 'data', rotulo: 'Data' }, { campo: 'competencia', rotulo: 'Data de Competência' },
  { campo: 'vencimento', rotulo: 'Data de Vencimento' }, { campo: 'descricao', rotulo: 'Descrição' }, { campo: 'cliente', rotulo: 'Cliente' },
  { campo: 'conta', rotulo: 'Conta' }, { campo: 'categoria', rotulo: 'Categoria' }, { campo: 'centro_custo', rotulo: 'Centro de Custo' },
  { campo: 'ref', rotulo: 'Ref.' }, { campo: 'anotacoes', rotulo: 'Anotações' }, { campo: 'recebido', rotulo: 'Recebido' },
];
const classeCampo = 'rounded-lg border border-surface-border bg-white px-2 py-1.5 text-xs text-on-surface outline-none transition focus-visible:ring-2 focus-visible:ring-primary dark:bg-surface';
const rotuloStatusLote: Record<string, string> = { concluida: 'Concluída', parcial: 'Parcial — com linhas não importadas', desfeita: 'Desfeita' };
/** Entram na importação as linhas "Pronta" e as duplicatas autorizadas pelo operador. */
const podeIncluir = (linha: MigracaoLinha) => linha.situacao === 'pronta'
  || (linha.situacao === 'duplicada' && linha.duplicataAutorizada === true);
type CampoManual = keyof MigracaoEscolhasManuais;
type CadastroRapido = { linhaId: string; campo: 'cliente' | 'categoria' | 'centroCusto'; nome: string; tipo: 'entrada' | 'saida' | null; erro: string; carregando: boolean };
const CAMPOS_PENDENCIA: CampoPendencia[] = ['cliente', 'conta', 'categoria', 'centroCusto'];

/** Descobre a qual cadastro a mensagem de pendência se refere (só as de nome). */
function campoDaPendencia(pendencia: string): CampoPendencia | null {
  if (pendencia.startsWith('Selecione o cliente')) return 'cliente';
  if (pendencia.startsWith('Selecione a conta')) return 'conta';
  if (pendencia.startsWith('Selecione a categoria')) return 'categoria';
  if (pendencia.startsWith('Selecione o centro de custo')) return 'centroCusto';
  return null;
}

function cadastrosDoCampo(campo: CampoPendencia, cadastros: MigracaoCadastros): { id: string; nome: string }[] {
  if (campo === 'cliente') return cadastros.clientes;
  if (campo === 'conta') return cadastros.contas;
  if (campo === 'categoria') return cadastros.categorias;
  return cadastros.centrosCusto;
}

/** Nomes de cadastro existentes parecidos com o nome que veio da planilha (provável erro de digitação). */
function sugestoesPara(campo: CampoPendencia, nome: string, cadastros: MigracaoCadastros): { id: string; nome: string }[] {
  return cadastrosDoCampo(campo, cadastros)
    .map((item) => ({ id: item.id, nome: item.nome, score: similaridadeNomes(nome, item.nome) }))
    .filter((item) => item.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ id, nome: nomeItem }) => ({ id, nome: nomeItem }));
}

export default function MigracaoDados() {
  const inputRef = useRef<HTMLInputElement>(null);
  const nomesOriginais = useRef<Record<string, string>>({});
  const escolhasManuais = useRef(new Map<string, string>());
  const autorizacoesDuplicata = useRef(new Set<number>());
  const [cadastroRapido, setCadastroRapido] = useState<CadastroRapido | null>(null);
  const [planilha, setPlanilha] = useState<PlanilhaMigracao | null>(null);
  const [aba, setAba] = useState('');
  const [linhaCabecalho, setLinhaCabecalho] = useState(0);
  const [colunas, setColunas] = useState<MigracaoColunas>({});
  const [naoReconhecidas, setNaoReconhecidas] = useState<string[]>([]);
  const [linhas, setLinhas] = useState<MigracaoLinha[]>([]);
  const [duplicadosBanco, setDuplicadosBanco] = useState<Map<number, OrigemDuplicata | null>>(new Map());
  const [buscaLotes, setBuscaLotes] = useState('');
  const [buscaLotesAplicada, setBuscaLotesAplicada] = useState('');
  const [paginaLotes, setPaginaLotes] = useState(0);
  const [lendo, setLendo] = useState(false);
  const [importando, setImportando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [progressoImportacao, setProgressoImportacao] = useState<{ enviadas: number; total: number } | null>(null);
  const [paginaRevisao, setPaginaRevisao] = useState(0);
  const [erro, setErro] = useState('');
  const [avisos, setAvisos] = useState<string[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const [somentePendencias, setSomentePendencias] = useState(false);
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof importarLinhas>> | null>(null);
  const [remapeando, setRemapeando] = useState(false);
  // Modal que pergunta se as linhas devem entrar já conciliadas (planilhas que são o extrato).
  const [confirmarConciliacao, setConfirmarConciliacao] = useState(false);
  // Modal com as pendências agrupadas — abre pelo aviso do topo e ao tentar importar.
  const [pendenciasAbertas, setPendenciasAbertas] = useState(false);
  const { data: contas = [] } = useContas();
  const { data: categorias = [], createCategory } = useCategorias();
  const { data: centrosCusto = [], createCC } = useCentrosCusto();
  const { data: entidades = [], createEntity } = useEntidades();
  const { data: lotesDados, isLoading: carregandoLotes } = useImportacoesDados({ busca: buscaLotesAplicada, pagina: paginaLotes });
  const lotes = lotesDados?.itens ?? [];
  const totalLotes = lotesDados?.total ?? 0;
  const totalPaginasLotes = Math.max(1, Math.ceil(totalLotes / LOTES_POR_PAGINA));
  const desfazer = useDesfazerImportacao();
  const { user, hasRole } = useAuth();
  const podeDesfazer = hasRole(['master', 'gerente']);
  const queryClient = useQueryClient();

  const limparImportacao = () => {
    escolhasManuais.current.clear();
    autorizacoesDuplicata.current.clear();
    nomesOriginais.current = {};
    setPlanilha(null);
    setAba('');
    setLinhaCabecalho(0);
    setColunas({});
    setNaoReconhecidas([]);
    setLinhas([]);
    setDuplicadosBanco(new Map());
    setSomentePendencias(false);
    setCadastroRapido(null);
    setProgresso(0);
    setProgressoImportacao(null);
    setPaginaRevisao(0);
    setErro('');
    setAvisos([]);
    setResultado(null);
    setConfirmarConciliacao(false);
    setPendenciasAbertas(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setBuscaLotesAplicada(buscaLotes.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [buscaLotes]);

  useEffect(() => {
    setPaginaLotes(0);
  }, [buscaLotesAplicada]);

  const cadastros = useMemo<MigracaoCadastros>(() => ({
    contas: contas.filter((item) => !('status' in item) || item.status !== 'excluido').map((item) => ({ id: item.id, nome: item.nome })),
    clientes: entidades.map((item) => ({ id: item.id, nome: item.nome_razao_social })),
    categorias: categorias.filter((item) => !('status' in item) || item.status !== 'excluido').map((item) => ({ id: item.id, nome: item.nome, tipo: item.tipo as 'entrada' | 'saida' })),
    centrosCusto: centrosCusto.filter((item) => !('status' in item) || item.status !== 'excluido').map((item) => ({ id: item.id, nome: item.nome })),
  }), [contas, entidades, categorias, centrosCusto]);
  const cadastrosAnteriores = useRef(cadastros);

  const contadores = useMemo(() => {
    const selecionadas = linhas.filter((linha) => linha.incluir);
    return {
      total: linhas.length,
      prontas: linhas.filter((linha) => linha.situacao === 'pronta').length,
      pendentes: linhas.filter((linha) => linha.situacao === 'pendente').length,
      duplicadas: linhas.filter((linha) => linha.situacao === 'duplicada').length,
      canceladas: linhas.filter((linha) => linha.situacao === 'cancelada').length,
      selecionadas: selecionadas.length,
      valor: selecionadas.reduce((total, linha) => total + (linha.valor ?? 0), 0),
    };
  }, [linhas]);

  /** Agrupa as pendências por cadastro (nome vindo da planilha) e por motivo simples. */
  const pendencias = useMemo(() => {
    const nomes = nomesOriginais.current;
    const porCampo: Record<CampoPendencia, Map<string, number[]>> = { cliente: new Map(), conta: new Map(), categoria: new Map(), centroCusto: new Map() };
    const simples = new Map<string, number[]>();
    for (const linha of linhas) {
      if (linha.situacao !== 'pendente') continue;
      for (const pendencia of linha.pendencias) {
        const campo = campoDaPendencia(pendencia);
        const nome = campo ? (nomes[`${linha.id}:${campo}`] ?? '').trim() : '';
        if (campo && nome) {
          porCampo[campo].set(nome, [...(porCampo[campo].get(nome) ?? []), linha.linhaOrigem]);
        } else {
          simples.set(pendencia, [...(simples.get(pendencia) ?? []), linha.linhaOrigem]);
        }
      }
    }
    const grupos: GrupoPendencia[] = [];
    for (const campo of CAMPOS_PENDENCIA) {
      for (const [nome, numeros] of porCampo[campo]) {
        grupos.push({ campo, nome, linhas: numeros, sugestoes: sugestoesPara(campo, nome, cadastros) });
      }
    }
    const outras: GrupoPendenciaSimples[] = [...simples.entries()].map(([rotulo, numeros]) => ({ rotulo, linhas: numeros }));
    return { grupos, outras };
  }, [linhas, cadastros]);

  const escolhasDaLinha = (linha: MigracaoLinha): MigracaoEscolhasManuais => {
    const escolhas: MigracaoEscolhasManuais = {};
    (['tipo', 'cliente', 'conta', 'categoria', 'centroCusto'] as CampoManual[]).forEach((campo) => {
      const escolha = escolhasManuais.current.get(`${linha.linhaOrigem}:${campo}`);
      if (escolha) escolhas[campo] = escolha;
    });
    return escolhas;
  };

  const montar = async (raw: PlanilhaMigracao, nomeAba: string, header?: number, mapa?: MigracaoColunas) => {
    const selecionada = raw.abas.find((item) => item.nome === nomeAba) ?? raw.abas[0];
    if (!selecionada) return;
    setPaginaRevisao(0);
    const deteccao = detectarColunas(selecionada.linhas);
    const cabecalho = header ?? deteccao.linhaCabecalho;
    const mapaColunas = mapa ?? deteccao.colunas;
    setLinhaCabecalho(cabecalho);
    setColunas(mapaColunas);
    setNaoReconhecidas(deteccao.naoReconhecidas);
    setRemapeando(true);
    try {
      const reconstruidas = await remontarLinhas({
        linhas: selecionada.linhas, linhaCabecalho: cabecalho, colunas: mapaColunas, cadastros,
        nomesTipo: [selecionada.nome, raw.nome],
      });
      setAvisos(reconstruidas.avisos);
      nomesOriginais.current = Object.fromEntries(reconstruidas.linhas.flatMap((linha) => [
        [`${linha.id}:cliente`, linha.clienteNome], [`${linha.id}:conta`, linha.contaNome],
        [`${linha.id}:categoria`, linha.categoriaNome], [`${linha.id}:centroCusto`, linha.centroCustoNome],
      ]));
      const repetidas = chavesRepetidas(reconstruidas.linhas);
      const linhasComEscolhas = reconstruidas.linhas.map((linha) => {
        const base = autorizacoesDuplicata.current.has(linha.linhaOrigem) ? { ...linha, duplicataAutorizada: true } : linha;
        const escolhas = escolhasDaLinha(linha);
        const recalculada = recalcularLinha(base, cadastros, reconstruidas.duplicados, repetidas, escolhas);
        if (recalculada.situacao !== 'duplicada') autorizacoesDuplicata.current.delete(linha.linhaOrigem);
        return recalculada;
      });
      setLinhas(linhasComEscolhas);
      setDuplicadosBanco(reconstruidas.duplicados);
    } catch (cause) {
      setErro(mensagemDoErro(cause, 'Não foi possível montar as linhas da planilha.'));
    } finally {
      setRemapeando(false);
    }
  };

  useEffect(() => {
    if (cadastrosAnteriores.current === cadastros) return;
    cadastrosAnteriores.current = cadastros;
    if (planilha && aba) void montar(planilha, aba, linhaCabecalho, colunas);
  }, [cadastros, planilha, aba, linhaCabecalho, colunas]);

  const carregarArquivo = async (file?: File) => {
    if (!file) return;
    if (linhas.some((linha) => linha.situacao === 'pendente') && !window.confirm('Há linhas pendentes nesta grade. Deseja substituir a planilha atual?')) return;
    setLendo(true);
    setProgresso(15);
    setProgressoImportacao(null);
    setPaginaRevisao(0);
    setErro('');
    setResultado(null);
    try {
      const lida = await lerPlanilha(file);
      setProgresso(65);
      escolhasManuais.current.clear();
      autorizacoesDuplicata.current.clear();
      setPlanilha(lida);
      const primeiraAba = lida.abas[0]?.nome ?? '';
      setAba(primeiraAba);
      setAvisos([]);
      await montar(lida, primeiraAba);
      setProgresso(100);
    } catch (cause) {
      setErro(mensagemDoErro(cause, 'Não foi possível ler o arquivo.'));
    } finally {
      setLendo(false);
    }
  };

  const registrarEscolha = (linha: MigracaoLinha, campo: CampoManual, valor: string) => {
    const chave = `${linha.linhaOrigem}:${campo}`;
    if (valor) escolhasManuais.current.set(chave, valor);
    else escolhasManuais.current.delete(chave);
  };

  const atualizarLinha = (id: string, alteracoes: Partial<MigracaoLinha>) => {
    setLinhas((atuais) => {
      const repetidas = chavesRepetidas(atuais);
      const original = atuais.find((linha) => linha.id === id);
      if (!original) return atuais;
      const atualizada = recalcularLinha({ ...original, ...alteracoes }, cadastros, duplicadosBanco, repetidas, escolhasDaLinha(original));
      if (atualizada.situacao !== 'duplicada') autorizacoesDuplicata.current.delete(original.linhaOrigem);
      return atuais.map((linha) => linha.id === id ? atualizada : linha);
    });
  };

  const autorizarDuplicata = (linha: MigracaoLinha, autorizar: boolean) => {
    if (autorizar) autorizacoesDuplicata.current.add(linha.linhaOrigem);
    else autorizacoesDuplicata.current.delete(linha.linhaOrigem);
    atualizarLinha(linha.id, { duplicataAutorizada: autorizar, incluir: autorizar, incluirManual: false });
  };

  /** Libera todas as duplicadas de uma vez: planilhas grandes podem ter centenas delas. */
  const autorizarTodasDuplicadas = () => {
    setLinhas((atuais) => {
      const repetidas = chavesRepetidas(atuais);
      return atuais.map((linha) => {
        if (linha.situacao !== 'duplicada' || linha.duplicataAutorizada === true) return linha;
        autorizacoesDuplicata.current.add(linha.linhaOrigem);
        return recalcularLinha(
          { ...linha, duplicataAutorizada: true, incluir: true, incluirManual: false },
          cadastros,
          duplicadosBanco,
          repetidas,
          escolhasDaLinha(linha)
        );
      });
    });
  };

  const mapearColuna = async (campo: MigracaoCampo, value: string) => {
    if (!planilha) return;
    const mapa: MigracaoColunas = { ...colunas };
    if (value === '') delete mapa[campo];
    else mapa[campo] = Number(value);
    setColunas(mapa);
    await montar(planilha, aba, linhaCabecalho, mapa);
  };

  const selecionarAba = async (nomeAba: string) => {
    setAba(nomeAba);
    if (planilha) await montar(planilha, nomeAba);
  };

  const aplicarGrupo = (linha: MigracaoLinha, field: 'cliente' | 'conta' | 'categoria' | 'centroCusto', id: string, selecionadoExterno?: { id: string; nome: string }) => {
    const nomeOriginal = nomesOriginais.current[`${linha.id}:${field}`];
    const cadastrosDoCampo = field === 'cliente' ? cadastros.clientes : field === 'conta' ? cadastros.contas : field === 'categoria' ? cadastros.categorias : cadastros.centrosCusto;
    const selecionado = selecionadoExterno ?? cadastrosDoCampo.find((item) => item.id === id);
    setLinhas((atuais) => {
      const repetidas = chavesRepetidas(atuais);
      return atuais.map((item) => {
        const nome = nomesOriginais.current[`${item.id}:${field}`];
        if (nome !== nomeOriginal) return item;
        escolhasManuais.current.set(`${item.linhaOrigem}:${field}`, id);
        const alteracoes: Partial<MigracaoLinha> = field === 'cliente' ? { clienteId: id, clienteNome: selecionado?.nome ?? '' }
          : field === 'conta' ? { contaId: id, contaNome: selecionado?.nome ?? '' }
            : field === 'categoria' ? { categoriaId: id, categoriaNome: selecionado?.nome ?? '' }
              : { centroCustoId: id, centroCustoNome: selecionado?.nome ?? '' };
        const recalculada = recalcularLinha({ ...item, ...alteracoes }, cadastros, duplicadosBanco, repetidas, escolhasDaLinha(item));
        if (recalculada.situacao !== 'duplicada') autorizacoesDuplicata.current.delete(item.linhaOrigem);
        return recalculada;
      });
    });
  };

  const abrirCadastroRapido = (linha: MigracaoLinha, campo: 'cliente' | 'categoria' | 'centroCusto') => {
    const nomeOriginal = nomesOriginais.current[`${linha.id}:${campo}`] ?? '';
    setCadastroRapido({ linhaId: linha.id, campo, nome: nomeOriginal, tipo: campo === 'categoria' ? linha.tipo : null, erro: '', carregando: false });
  };

  const cadastrarRapido = async (linha: MigracaoLinha) => {
    if (!cadastroRapido) return;
    const formulario = cadastroRapido;
    const nome = formulario.nome.trim();
    if (!nome) return;
    if (formulario.campo === 'categoria' && !formulario.tipo) {
      setCadastroRapido({ ...formulario, erro: 'Selecione Entrada ou Saída.' });
      return;
    }
    const nomeLiberado = formulario.campo === 'cliente'
      ? podeSalvarNome(nome, entidades, { nomeDe: (entidade) => entidade.nome_razao_social, rotulo: 'cliente/fornecedor' })
      : formulario.campo === 'categoria'
        ? podeSalvarNome(nome, categorias, { nomeDe: (categoria) => categoria.nome, rotulo: 'categoria' })
        : podeSalvarNome(nome, centrosCusto, { nomeDe: (centro) => centro.nome, rotulo: 'centro de custo' });
    if (!nomeLiberado) return;
    setCadastroRapido({ ...formulario, carregando: true, erro: '' });
    try {
      if (formulario.campo === 'cliente') {
        const tipoEntidade = linha.tipo === 'saida' ? 'fornecedor' : linha.tipo === 'entrada' ? 'cliente' : 'ambos';
        const criado = await createEntity({ tipo: tipoEntidade, nome_razao_social: nome, documento: null, status_sincronizacao: true, status_base: 'ativo' } as Parameters<typeof createEntity>[0]);
        aplicarGrupo(linha, 'cliente', criado.id, { id: criado.id, nome: criado.nome_razao_social });
      } else if (formulario.campo === 'categoria') {
        const tipo = formulario.tipo as 'entrada' | 'saida';
        const criado = await createCategory({ nome, tipo });
        aplicarGrupo(linha, 'categoria', criado.id, { id: criado.id, nome: criado.nome });
      } else {
        const criado = await createCC({ nome, descricao: '' });
        aplicarGrupo(linha, 'centroCusto', criado.id, { id: criado.id, nome: criado.nome });
      }
      setCadastroRapido(null);
    } catch (cause) {
      setCadastroRapido({ ...formulario, carregando: false, erro: mensagemDoErro(cause, 'Não foi possível cadastrar.') });
    }
  };

  /** Primeira linha pendente com o nome da planilha informado — âncora para aplicar a escolha ao grupo. */
  const linhaDoGrupo = (campo: CampoPendencia, nome: string) =>
    linhas.find((item) => (nomesOriginais.current[`${item.id}:${campo}`] ?? '').trim() === nome);

  const aplicarCadastroPendencia = (campo: CampoPendencia, nome: string, id: string, selecionado: { id: string; nome: string }) => {
    const linha = linhaDoGrupo(campo, nome);
    if (linha) aplicarGrupo(linha, campo, id, selecionado);
  };

  /** Fecha o modal, mostra só as pendências e leva a grade até a linha indicada. */
  const irParaLinhaPendente = (linhaOrigem: number) => {
    setPendenciasAbertas(false);
    setSomentePendencias(true);
    const indice = linhas.filter((linha) => linha.situacao === 'pendente').findIndex((linha) => linha.linhaOrigem === linhaOrigem);
    if (indice >= 0) setPaginaRevisao(Math.floor(indice / LINHAS_POR_PAGINA));
  };

  /** Abre o formulário de cadastro rápido já na linha do grupo, com o nome da planilha preenchido. */
  const cadastrarNovoPendencia = (campo: CampoPendencia, nome: string) => {
    if (campo === 'conta') return;
    const linha = linhaDoGrupo(campo, nome);
    if (!linha) return;
    irParaLinhaPendente(linha.linhaOrigem);
    abrirCadastroRapido(linha, campo);
  };

  const executarImportacao = async (conciliar: boolean) => {
    const comPendencia = linhas.filter((linha) => linha.situacao === 'pendente');
    if (comPendencia.length > 0) {
      setConfirmarConciliacao(false);
      setPendenciasAbertas(true);
      return;
    }
    const selecionadas = linhas.filter((linha) => linha.incluir);
    if (!planilha || selecionadas.length === 0) return;
    setImportando(true);
    setProgressoImportacao({ enviadas: 0, total: selecionadas.length });
    setErro('');
    try {
      const resposta = await importarLinhas(planilha.nome, selecionadas, undefined, conciliar, (enviadas, total) => {
        setProgressoImportacao({ enviadas, total });
      });
      setResultado(resposta);
      for (const key of ['lancamentos', 'contasSaldos', 'dashboardStats', 'dashboardIndicadores', 'importacoesDados', 'auditoriaLogs', 'notifications']) {
        await queryClient.invalidateQueries({ queryKey: [key] });
      }
    } catch (cause) {
      setErro(mensagemDoErro(cause, 'Não foi possível importar as linhas selecionadas.'));
    } finally {
      setImportando(false);
    }
  };

  // Antes de importar, pergunta se as linhas devem entrar já conciliadas.
  const importar = () => {
    if (contadores.pendentes > 0) {
      setPendenciasAbertas(true);
      return;
    }
    const selecionadas = linhas.filter((linha) => linha.incluir);
    if (!planilha || selecionadas.length === 0) return;
    const autorizadas = selecionadas.filter((linha) => linha.duplicataAutorizada).length;
    if (autorizadas > 0 && !window.confirm(`Você autorizou ${autorizadas} linha(s) duplicada(s). Deseja importar mesmo assim?`)) return;
    setConfirmarConciliacao(true);
  };

  const responderConciliacao = (conciliar: boolean) => {
    setConfirmarConciliacao(false);
    void executarImportacao(conciliar);
  };

  /** Fecha o resultado parcial sem descartar a planilha e reavalia as linhas contra o banco. */
  const revisarAposImportacao = () => {
    // As linhas que entraram deixam de precisar de autorização de duplicata — agora são
    // duplicatas reais no banco e não podem voltar selecionadas para uma nova importação.
    if (resultado) {
      const comErro = new Set(resultado.erros.map((item) => item.linha));
      for (const linha of linhas) {
        if (linha.incluir && !comErro.has(linha.linhaOrigem)) autorizacoesDuplicata.current.delete(linha.linhaOrigem);
      }
    }
    setResultado(null);
    if (planilha && aba) void montar(planilha, aba, linhaCabecalho, colunas);
  };

  const undo = async (id: string) => {
    if (!window.confirm('Deseja desfazer este lote? Os lançamentos importados serão removidos.')) return;
    try { await desfazer.mutateAsync(id); }
    catch (cause) { setErro(mensagemDoErro(cause, 'Não foi possível desfazer o lote.')); }
  };

  // O botão fica ativo também quando só há pendências: clicar nele abre o modal de resolução.
  const podeImportar = (contadores.selecionadas > 0 || contadores.pendentes > 0) && !remapeando && !importando;
  const opcoesCampo = (campo: 'cliente' | 'conta' | 'categoria' | 'centroCusto', linha: MigracaoLinha) => campo === 'cliente' ? cadastros.clientes : campo === 'conta' ? cadastros.contas : campo === 'categoria' ? cadastros.categorias.filter((categoria) => !linha.tipo || categoria.tipo === linha.tipo) : cadastros.centrosCusto;
  const linhasFiltradas = somentePendencias ? linhas.filter((linha) => linha.situacao === 'pendente') : linhas;
  const totalPaginasRevisao = Math.max(1, Math.ceil(linhasFiltradas.length / LINHAS_POR_PAGINA));
  const paginaRevisaoAtual = Math.min(paginaRevisao, totalPaginasRevisao - 1);
  const linhasVisiveis = linhasFiltradas.slice(paginaRevisaoAtual * LINHAS_POR_PAGINA, (paginaRevisaoAtual + 1) * LINHAS_POR_PAGINA);
  useEffect(() => {
    if (paginaRevisao !== paginaRevisaoAtual) setPaginaRevisao(paginaRevisaoAtual);
  }, [paginaRevisao, paginaRevisaoAtual]);
  const labelSituacao: Record<string, string> = { pronta: 'Pronta', pendente: 'Pendente', duplicada: 'Duplicada', cancelada: 'Cancelada', erro: 'Erro' };
  const corSituacao: Record<string, string> = { pronta: 'text-bank-truth-green', pendente: 'text-pending-amber', duplicada: 'text-alert-red', cancelada: 'text-secondary', erro: 'text-alert-red' };
  /** Duplicata que o operador autorizou deixa de ser alerta: vira confirmação verde. */
  const autorizadaPeloOperador = (linha: MigracaoLinha) => linha.situacao === 'duplicada' && linha.duplicataAutorizada === true;
  const rotuloSituacao = (linha: MigracaoLinha) => autorizadaPeloOperador(linha) ? 'Autorizada' : labelSituacao[linha.situacao];
  const corSituacaoLinha = (linha: MigracaoLinha) => autorizadaPeloOperador(linha) ? 'text-bank-truth-green' : corSituacao[linha.situacao];

  return (
    <div className="space-y-5">
      <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} onDragOver={(event) => { event.preventDefault(); setArrastando(true); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setArrastando(false); }} onDrop={(event) => { if (event.defaultPrevented) return; event.preventDefault(); setArrastando(false); void carregarArquivo(event.dataTransfer.files[0]); }} className={`rounded-xl border border-surface-border bg-white p-5 transition dark:bg-surface ${arrastando ? 'ring-2 ring-primary' : ''}`}>
        <header className="mb-4 flex items-start gap-3"><FileSpreadsheet className="mt-0.5 h-5 w-5 text-primary" /><div><h2 className="font-black text-on-surface">Migração de Dados</h2><p className="mt-1 text-sm text-on-surface-variant">Revise o mapeamento e complete as informações antes de importar.</p></div></header>
        {!planilha && !lendo && <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)} onDrop={(event) => { event.preventDefault(); setArrastando(false); void carregarArquivo(event.dataTransfer.files[0]); }} className={`flex min-h-52 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition focus-visible:ring-2 focus-visible:ring-primary ${arrastando ? 'border-primary bg-primary/5' : 'border-surface-border hover:border-primary/60'}`}><Upload className="mb-3 h-8 w-8 text-primary" /><span className="font-bold text-on-surface">Arraste um arquivo para cá ou clique para selecionar</span><span className="mt-2 text-xs text-on-surface-variant">Formatos aceitos: .xlsx e .csv</span></button>}
        <input ref={inputRef} type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Selecionar planilha para migração" className="hidden" onChange={(event) => { void carregarArquivo(event.target.files?.[0]); event.currentTarget.value = ''; }} />
        {lendo && <div className="rounded-xl border border-surface-border p-6"><div className="flex items-center gap-3 text-sm font-semibold text-on-surface"><LoaderCircle className="h-5 w-5 animate-spin text-primary" />Lendo e interpretando a planilha… {progresso}%</div><div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-container-low"><div className="h-full bg-primary transition-all" style={{ width: `${progresso}%` }} /></div></div>}
        {erro && <p role="alert" className="mt-4 rounded-lg bg-alert-red/10 p-3 text-sm text-alert-red">{erro}</p>}
        {avisos.length > 0 && <div role="status" className="mt-4 rounded-lg bg-pending-amber/10 p-3 text-sm text-pending-amber"><p className="font-bold">Avisos</p><ul className="mt-1 list-inside list-disc">{avisos.map((aviso, index) => <li key={`${aviso}-${index}`}>{aviso}</li>)}</ul></div>}
        {planilha && contadores.pendentes > 0 && <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-pending-amber/10 p-3 text-sm text-pending-amber"><p className="flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4 shrink-0" />{contadores.pendentes} linha(s) com pendências impedem a importação — nada é enviado até resolver.</p><button type="button" data-testid="migracao-abrir-pendencias" onClick={() => setPendenciasAbertas(true)} className="rounded-lg bg-pending-amber px-3 py-2 text-xs font-bold text-white transition hover:opacity-90">Resolver pendências</button></div>}
        {planilha && <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3"><div><p className="text-sm font-bold text-on-surface">{planilha.nome}</p><p className="text-xs text-on-surface-variant">{(planilha.tamanho / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB · {linhas.length} linhas</p></div><div className="flex gap-2"><button type="button" onClick={() => inputRef.current?.click()} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary">Trocar arquivo</button><button type="button" onClick={limparImportacao} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary">Limpar</button></div></div>
          {planilha.abas.length > 1 && <label className="flex flex-col gap-1 text-xs font-black uppercase tracking-widest text-secondary">Aba da planilha<select aria-label="Selecionar aba da planilha" value={aba} onChange={(event) => void selecionarAba(event.target.value)} className={`${classeCampo} max-w-sm text-sm font-normal`}>{planilha.abas.map((item) => <option key={item.nome} value={item.nome}>{item.nome}</option>)}</select></label>}
          <section className="rounded-xl border border-surface-border p-4"><h3 className="text-xs font-black uppercase tracking-widest text-secondary">Mapeamento de colunas</h3><p className="mt-1 text-xs text-on-surface-variant">Confira as colunas reconhecidas ou selecione outro cabeçalho. {naoReconhecidas.length > 0 && `Não reconhecidas: ${naoReconhecidas.join(', ')}`}</p><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{campos.map(({ campo, rotulo }) => { const headers = planilha.abas.find((item) => item.nome === aba)?.linhas[linhaCabecalho] ?? []; return <label key={campo} className="flex flex-col gap-1 text-xs font-bold text-on-surface-variant">{rotulo}<select aria-label={`Mapear coluna ${rotulo}`} value={colunas[campo] === undefined ? '' : String(colunas[campo])} onChange={(event) => void mapearColuna(campo, event.target.value)} className={classeCampo}><option value="">Não usar</option>{headers.map((head, index) => <option key={`${index}-${String(head)}`} value={index}>{String(head ?? '').trim() || `Coluna ${index + 1}`}</option>)}</select></label>; })}</div></section>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{[['Total', contadores.total], ['Prontas', contadores.prontas], ['Pendentes', contadores.pendentes], ['Duplicadas', contadores.duplicadas], ['Canceladas', contadores.canceladas], ['Selecionadas', contadores.selecionadas], ['Valor selecionado', moeda.format(contadores.valor)]].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-surface-border bg-white p-3 dark:bg-surface"><p className="text-[10px] font-black uppercase tracking-widest text-secondary">{label}</p><p className="mt-1 text-sm font-bold text-on-surface">{value}</p></div>)}</div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-on-surface"><input type="checkbox" checked={somentePendencias} onChange={(event) => { setSomentePendencias(event.target.checked); setPaginaRevisao(0); }} className="h-4 w-4 accent-primary focus-visible:ring-2 focus-visible:ring-primary" />Somente pendências</label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={importando || remapeando} onClick={() => setLinhas((current) => current.map((linha) => (podeIncluir(linha) ? { ...linha, incluir: true, incluirManual: true } : linha)))} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50">Selecionar todas</button>
              <button type="button" disabled={importando || remapeando} onClick={() => setLinhas((current) => current.map((linha) => ({ ...linha, incluir: false, incluirManual: true })))} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50">Limpar seleção</button>
              {contadores.duplicadas > 0 && <button type="button" data-testid="migracao-autorizar-duplicadas" disabled={importando || remapeando} onClick={autorizarTodasDuplicadas} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50">Permitir todas as duplicadas</button>}
              <button type="button" data-testid="migracao-importar" disabled={!podeImportar} onClick={() => { if (contadores.pendentes > 0) { setPendenciasAbertas(true); return; } void importar(); }} className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">{importando ? 'Importando…' : contadores.selecionadas === 0 && contadores.pendentes > 0 ? 'Resolver pendências' : `Importar ${contadores.selecionadas}`}</button>
            </div>
          </div>
          {remapeando && <p className="flex items-center gap-2 text-xs text-on-surface-variant"><LoaderCircle className="h-4 w-4 animate-spin" />Recalculando linhas…</p>}
          {importando && <div role="status" className="space-y-2 text-xs font-semibold text-on-surface-variant"><div className="flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin text-primary" />Importando {progressoImportacao?.enviadas ?? 0} de {progressoImportacao?.total ?? contadores.selecionadas} linhas…</div><div className="h-1.5 overflow-hidden rounded-full bg-surface-container-low"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progressoImportacao ? progressoImportacao.total ? (progressoImportacao.enviadas / progressoImportacao.total) * 100 : 100 : 0}%` }} /></div></div>}
          <div className="grade-rolagem max-h-[70vh] overflow-auto rounded-xl border border-surface-border">
            <table className="min-w-[1500px] w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-surface-container-low shadow-[0_1px_0_var(--color-surface-border)]"><tr>{['Incluir', 'Linha', 'Situação', 'Valor', 'Entrada/Saída', 'Vencimento', 'Cliente / Fornecedor', 'Conta', 'Categoria', 'Centro de Custo', 'Descrição', 'Resultado previsto'].map((title) => <th key={title} className="px-3 py-3 text-[10px] font-black uppercase tracking-widest text-secondary">{title}</th>)}</tr></thead>
              <tbody>{linhasVisiveis.map((linha) => {
                const pendente = linha.situacao === 'pendente';
                return <tr key={linha.id} className={`border-t border-surface-border ${pendente ? 'bg-pending-amber/5' : ''}`}>
                  <td className="px-3 py-3"><label className="flex items-center gap-2 text-xs font-semibold text-on-surface"><input aria-label={`Incluir linha ${linha.linhaOrigem}`} type="checkbox" checked={linha.incluir} disabled={!podeIncluir(linha)} onChange={(event) => atualizarLinha(linha.id, { incluir: event.target.checked, incluirManual: true })} className="h-4 w-4 accent-primary focus-visible:ring-2 focus-visible:ring-primary" />Incluir</label></td>
                  <td className="px-3 py-3 text-on-surface">{linha.linhaOrigem}</td>
                  <td className={`px-3 py-3 font-bold ${corSituacaoLinha(linha)}`}>{rotuloSituacao(linha)}</td>
                  <td className="px-3 py-3"><input aria-label={`Valor da linha ${linha.linhaOrigem}`} type="number" min="0" step="0.01" value={linha.valor ?? ''} onChange={(event) => { const valor = event.target.value === '' ? null : Math.abs(Number(event.target.value)); atualizarLinha(linha.id, { valor }); }} className={`${classeCampo} w-28 ${pendente && linha.valor === null ? 'border-pending-amber ring-1 ring-pending-amber' : ''}`} /></td>
                  <td className="px-3 py-3"><select aria-label={`Entrada ou saída da linha ${linha.linhaOrigem}`} value={linha.tipo ?? ''} onChange={(event) => { const tipo = event.target.value as 'entrada' | 'saida' | ''; registrarEscolha(linha, 'tipo', tipo); registrarEscolha(linha, 'categoria', ''); atualizarLinha(linha.id, { tipo: tipo || null, categoriaId: null }); }} className={`${classeCampo} w-24 ${pendente && !linha.tipo ? 'border-pending-amber ring-1 ring-pending-amber' : ''}`}><option value="">Definir…</option><option value="entrada">Entrada</option><option value="saida">Saída</option></select></td>
                  <td className="px-3 py-3"><input aria-label={`Data de vencimento da linha ${linha.linhaOrigem}`} type="date" value={linha.vencimento ?? ''} onChange={(event) => atualizarLinha(linha.id, { vencimento: event.target.value || null })} className={`${classeCampo} w-36 ${pendente && !linha.vencimento ? 'border-pending-amber ring-1 ring-pending-amber' : ''}`} /></td>
                  {([['cliente', 'clienteId'], ['conta', 'contaId'], ['categoria', 'categoriaId'], ['centroCusto', 'centroCustoId']] as const).map(([field, idField]) => {
                    const options = opcoesCampo(field, linha);
                    const currentId = linha[idField] ?? '';
                    const nomeOriginal = nomesOriginais.current[`${linha.id}:${field}`] ?? '';
                    const formularioAberto = cadastroRapido?.linhaId === linha.id && cadastroRapido.campo === field;
                    const podeCadastrar = nomeOriginal.trim() !== '' && (field === 'cliente' ? !!user : field === 'categoria' || field === 'centroCusto' ? hasRole(['master', 'gerente']) : false);
                    const rotulosCadastro = { cliente: 'cliente/fornecedor', conta: 'conta', categoria: 'categoria', centroCusto: 'centro de custo' };
                    return <td key={field} className="px-3 py-3"><div className="flex min-w-40 flex-col gap-1">
                      <select aria-label={`${field} da linha ${linha.linhaOrigem}`} value={currentId} onChange={(event) => {
                        registrarEscolha(linha, field, event.target.value);
                        const selected = options.find((item) => item.id === event.target.value);
                        const fieldName = field === 'centroCusto' ? 'centroCustoNome' : `${field}Nome` as 'clienteNome' | 'contaNome' | 'categoriaNome';
                        atualizarLinha(linha.id, { [idField]: event.target.value || null, [fieldName]: selected?.nome ?? (field === 'centroCusto' ? linha.centroCustoNome : '') });
                      }} className={`${classeCampo} ${pendente && !currentId ? 'border-pending-amber ring-1 ring-pending-amber' : ''}`}><option value="">Selecionar…</option>{options.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}</select>
                      <button type="button" disabled={!currentId} onClick={() => aplicarGrupo(linha, field, currentId)} className="text-left text-[10px] font-bold text-primary underline disabled:opacity-40">Aplicar a linhas com o mesmo nome</button>
                      {podeCadastrar && field !== 'conta' && <button type="button" onClick={() => formularioAberto ? setCadastroRapido(null) : abrirCadastroRapido(linha, field)} className="text-left text-[10px] font-bold text-primary">+ Cadastrar {rotulosCadastro[field]}</button>}
                      {formularioAberto && <div className="space-y-2 rounded-lg border border-surface-border bg-surface-container-low p-2">
                        <input aria-label={`Nome do novo ${field}`} value={cadastroRapido.nome} onChange={(event) => setCadastroRapido({ ...cadastroRapido, nome: event.target.value, erro: '' })} className={`${classeCampo} w-full`} />
                        {field === 'categoria' && !cadastroRapido.tipo && <div className="flex gap-1"><button type="button" onClick={() => setCadastroRapido({ ...cadastroRapido, tipo: 'entrada' })} className="rounded border border-surface-border px-2 py-1 text-[10px] font-bold text-on-surface">Entrada</button><button type="button" onClick={() => setCadastroRapido({ ...cadastroRapido, tipo: 'saida' })} className="rounded border border-surface-border px-2 py-1 text-[10px] font-bold text-on-surface">Saída</button></div>}
                        {cadastroRapido.erro && <p role="alert" className="text-[10px] text-alert-red">{cadastroRapido.erro}</p>}
                        <div className="flex gap-2"><button type="button" disabled={cadastroRapido.carregando} onClick={() => void cadastrarRapido(linha)} className="rounded bg-primary px-2 py-1 text-[10px] font-bold text-white disabled:opacity-50">{cadastroRapido.carregando ? 'Cadastrando…' : 'Cadastrar'}</button><button type="button" disabled={cadastroRapido.carregando} onClick={() => setCadastroRapido(null)} className="rounded border border-surface-border px-2 py-1 text-[10px] font-bold text-on-surface">Cancelar</button></div>
                      </div>}
                    </div></td>;
                  })}
                  <td className="max-w-52 px-3 py-3 text-on-surface-variant">{linha.descricao || '—'}</td>
                  <td className={`max-w-64 px-3 py-3 font-semibold ${corSituacaoLinha(linha)}`}>
                    {linha.situacao !== 'duplicada' && <p>{linha.resultadoPrevisto}</p>}
                    {linha.situacao === 'duplicada' && <>
                      {linha.duplicataAutorizada && <p className="flex items-start gap-1 font-bold text-bank-truth-green"><CheckCircle2 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>Autorizada para lançamento</span></p>}
                      <p className={linha.duplicataAutorizada ? 'mt-1 text-[10px] font-medium text-on-surface-variant' : ''}>{linha.resultadoPrevisto}</p>
                      <button type="button" disabled={importando || remapeando} onClick={() => autorizarDuplicata(linha, !linha.duplicataAutorizada)} className="mt-1 text-left text-[10px] font-bold text-primary underline disabled:opacity-40">{linha.duplicataAutorizada ? 'Remover autorização' : 'Lançar mesmo assim'}</button>
                    </>}
                  </td>
                </tr>;
              })}</tbody>
            </table>
            {linhasVisiveis.length === 0 && <p className="p-6 text-center text-sm text-on-surface-variant">{somentePendencias ? 'Nenhuma linha pendente.' : 'Nenhuma linha encontrada na aba selecionada.'}</p>}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-on-surface-variant">
            <span>Página {paginaRevisaoAtual + 1} de {totalPaginasRevisao}</span>
            {totalPaginasRevisao > 1 && <div className="flex gap-2">
              <button type="button" disabled={paginaRevisaoAtual === 0} onClick={() => setPaginaRevisao((pagina) => Math.max(0, pagina - 1))} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40">Anterior</button>
              <button type="button" disabled={paginaRevisaoAtual >= totalPaginasRevisao - 1} onClick={() => setPaginaRevisao((pagina) => Math.min(totalPaginasRevisao - 1, pagina + 1))} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40">Próxima</button>
            </div>}
          </footer>
        </div>}
      </motion.section>
      <section className="rounded-xl border border-surface-border bg-white p-5 dark:bg-surface">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-secondary" /><h2 className="text-xs font-black uppercase tracking-widest text-secondary">Histórico de lotes</h2></div>
          <div className="relative">
            <input aria-label="Buscar lote de importação" placeholder="Buscar por arquivo…" value={buscaLotes} onChange={(event) => setBuscaLotes(event.target.value)} className={`${classeCampo} w-56 pr-8`} />
            <Search aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
          </div>
        </header>
        {carregandoLotes ? <p className="text-sm text-on-surface-variant">Carregando histórico…</p> : lotes.length === 0 ? <p className="text-sm text-on-surface-variant">{buscaLotesAplicada.length >= 3 ? `Nenhum lote encontrado para "${buscaLotesAplicada}".` : 'Nenhum lote de importação encontrado.'}</p> : <div className="space-y-2">{lotes.map((lote) => <div key={lote.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-surface-border p-3"><div className="min-w-48 flex-1"><p className="break-all text-sm font-bold text-on-surface">{lote.arquivo_nome ?? 'Arquivo sem nome'}</p><p className="mt-1 text-xs text-on-surface-variant">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(lote.created_at))} · {lote.importadas} importadas · {lote.erros} erros · {moeda.format(lote.valor_total)}</p><p className="mt-1 text-xs font-bold text-on-surface-variant">Status: {rotuloStatusLote[lote.status] ?? lote.status}</p>{lote.erros > 0 && lote.erros_detalhe && lote.erros_detalhe.length > 0 && <details data-testid={`lote-erros-${lote.id}`} className="mt-1 text-xs text-alert-red"><summary>Ver motivos dos erros ({lote.erros_detalhe.length})</summary><ul className="mt-1 list-inside list-disc">{lote.erros_detalhe.map((item, index) => <li key={`${item.linha}-${index}`}>Linha {item.linha}: {item.motivo}</li>)}</ul></details>}</div>{podeDesfazer && <button type="button" disabled={lote.status === 'desfeita' || desfazer.isPending} onClick={() => void undo(lote.id)} className="inline-flex items-center gap-2 rounded-lg border border-alert-red/30 px-3 py-2 text-xs font-bold text-alert-red transition hover:bg-alert-red/10 disabled:cursor-not-allowed disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" />Desfazer</button>}</div>)}</div>}
        {totalLotes > 0 && <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-on-surface-variant">
          <span>Página {paginaLotes + 1} de {totalPaginasLotes} · {totalLotes} lote(s)</span>
          {totalPaginasLotes > 1 && <div className="flex gap-2">
            <button type="button" disabled={paginaLotes === 0} onClick={() => setPaginaLotes((pagina) => Math.max(0, pagina - 1))} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40">Anterior</button>
            <button type="button" disabled={paginaLotes >= totalPaginasLotes - 1} onClick={() => setPaginaLotes((pagina) => Math.min(totalPaginasLotes - 1, pagina + 1))} className="rounded-lg border border-surface-border px-3 py-2 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40">Próxima</button>
          </div>}
        </footer>}
      </section>

      {pendenciasAbertas && (
        <PendenciasMigracao
          grupos={pendencias.grupos}
          outras={pendencias.outras}
          totalPendentes={contadores.pendentes}
          cadastros={cadastros}
          onFechar={() => setPendenciasAbertas(false)}
          onAplicarCadastro={aplicarCadastroPendencia}
          onCadastrarNovo={cadastrarNovoPendencia}
          onIrParaLinha={irParaLinhaPendente}
        />
      )}

      {confirmarConciliacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <motion.section
            role="dialog" aria-modal="true" aria-labelledby="migracao-conciliar-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl dark:bg-surface sm:p-8"
          >
            <h2 id="migracao-conciliar-title" className="text-lg font-black text-on-surface">Você já quer conciliar?</h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              As {contadores.selecionadas} linha(s) selecionada(s) entram no Financeiro confirmadas e com baixa. Ao escolher <strong>Sim</strong>, elas também entram <strong>conciliadas</strong> (com o selo “Conciliado”), criando a transação bancária correspondente.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" data-testid="migracao-conciliar-nao" onClick={() => responderConciliacao(false)} className="rounded-xl border border-surface-border px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface">Não</button>
              <button type="button" data-testid="migracao-conciliar-sim" onClick={() => responderConciliacao(true)} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90">Sim, conciliar</button>
            </div>
          </motion.section>
        </div>
      )}

      {resultado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <motion.section
            role="dialog" aria-modal="true" aria-labelledby="migracao-concluido-title"
            data-testid="migracao-concluido-modal"
            initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl dark:bg-surface sm:p-8"
          >
            <h2 id="migracao-concluido-title" className={`flex items-center gap-2 text-lg font-black ${resultado.erros.length > 0 ? 'text-pending-amber' : 'text-bank-truth-green'}`}>
              {resultado.erros.length > 0 ? <><AlertTriangle className="h-5 w-5" />Importação parcial — {resultado.erros.length} linha(s) não importada(s)</> : <><CheckCircle2 className="h-5 w-5" />Importação concluída</>}
            </h2>
            {resultado.erros.length > 0 && <p className="mt-2 text-sm text-on-surface-variant">As demais linhas foram importadas. As linhas abaixo ficaram de fora e podem ser revisadas e reenviadas.</p>}
            <div className="mt-3 grid gap-2 text-sm text-on-surface sm:grid-cols-2">
              <p>Importadas: <strong>{resultado.importadas}</strong></p>
              <p>Conciliadas: <strong>{resultado.conciliadas}</strong></p>
              <p>Valor total: <strong>{moeda.format(resultado.valor_total)}</strong></p>
              <p className="sm:col-span-2">ID do lote: <strong className="break-all">{resultado.lote_id}</strong></p>
            </div>
            {resultado.erros.length > 0 && <div className="mt-3 text-sm text-alert-red"><p className="font-bold">Linhas não importadas ({resultado.erros.length})</p><ul className="mt-1 list-inside list-disc">{resultado.erros.map((item, index) => <li key={`${item.linha}-${index}`}>Linha {item.linha}: {item.motivo}</li>)}</ul></div>}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              {resultado.erros.length > 0 && <button type="button" data-testid="migracao-revisar-linhas" onClick={revisarAposImportacao} className="rounded-xl border border-surface-border px-4 py-2.5 text-sm font-bold text-on-surface transition hover:bg-surface">Revisar linhas</button>}
              <button type="button" data-testid="migracao-concluido-fechar" onClick={limparImportacao} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90">Concluir</button>
            </div>
          </motion.section>
        </div>
      )}
    </div>
  );
}
