import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { normalizarNome } from '../../utils/validacaoNomes';

export interface OpcaoCombo {
  id: string;
  nome: string;
}

interface ComboBuscaProps {
  valor: string;
  rotuloSelecionado: string;
  opcoes: OpcaoCombo[];
  ariaLabel: string;
  destacado?: boolean;
  placeholder?: string;
  limite?: number;
  onSelecionar: (id: string) => void;
}

type Posicao = { left: number; width: number; maxHeight: number; top?: number; bottom?: number };

/**
 * Campo de cadastro com busca. Fecha, mostra apenas o item escolhido; aberto, monta só os
 * resultados filtrados (no máximo `limite`). Substitui o `<select>` com todos os cadastros
 * dentro, que deixava a grade da migração com dezenas de milhares de opções na tela.
 */
export default function ComboBusca({
  valor, rotuloSelecionado, opcoes, ariaLabel, destacado = false, placeholder = 'Selecionar…', limite = 50, onSelecionar,
}: ComboBuscaProps) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const [posicao, setPosicao] = useState<Posicao | null>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Só filtra quando está aberto: fechado, não percorre a lista de cadastros.
  const resultados = useMemo(() => {
    if (!aberto) return [];
    const alvo = normalizarNome(busca);
    const base = alvo ? opcoes.filter((opcao) => normalizarNome(opcao.nome).includes(alvo)) : opcoes;
    return base.slice(0, limite);
  }, [aberto, opcoes, busca, limite]);

  const abrir = () => {
    const rect = botaoRef.current?.getBoundingClientRect();
    if (rect) {
      const espacoAbaixo = window.innerHeight - rect.bottom - 8;
      const abrirParaBaixo = espacoAbaixo >= 240;
      setPosicao({
        left: Math.min(rect.left, Math.max(8, window.innerWidth - Math.max(rect.width, 240) - 8)),
        width: Math.max(rect.width, 240),
        maxHeight: Math.max(140, Math.min(256, abrirParaBaixo ? espacoAbaixo : rect.top - 8)),
        ...(abrirParaBaixo ? { top: rect.bottom + 4 } : { bottom: window.innerHeight - rect.top + 4 }),
      });
    }
    setBusca('');
    setAberto(true);
  };

  const fechar = () => {
    setAberto(false);
    setBusca('');
  };

  // Fecha ao clicar fora, ao apertar Esc, ou ao rolar a página/grade.
  useEffect(() => {
    if (!aberto) return;
    const aoClicarFora = (event: MouseEvent) => {
      const alvo = event.target as Node;
      if (painelRef.current?.contains(alvo) || botaoRef.current?.contains(alvo)) return;
      fechar();
    };
    const aoTeclar = (event: KeyboardEvent) => { if (event.key === 'Escape') fechar(); };
    const aoRolar = (event: Event) => {
      if (painelRef.current?.contains(event.target as Node)) return;
      fechar();
    };
    document.addEventListener('mousedown', aoClicarFora);
    document.addEventListener('keydown', aoTeclar);
    window.addEventListener('scroll', aoRolar, true);
    window.addEventListener('resize', aoRolar);
    return () => {
      document.removeEventListener('mousedown', aoClicarFora);
      document.removeEventListener('keydown', aoTeclar);
      window.removeEventListener('scroll', aoRolar, true);
      window.removeEventListener('resize', aoRolar);
    };
  }, [aberto]);

  useEffect(() => { if (aberto) inputRef.current?.focus(); }, [aberto]);

  const selecionar = (id: string) => {
    onSelecionar(id);
    fechar();
  };

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        onClick={() => (aberto ? fechar() : abrir())}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-2 py-1.5 text-left text-xs text-on-surface outline-none transition focus-visible:ring-2 focus-visible:ring-primary dark:bg-surface ${destacado ? 'border-pending-amber ring-1 ring-pending-amber' : 'border-surface-border'}`}
      >
        <span className={`truncate ${rotuloSelecionado ? '' : 'text-on-surface-variant'}`}>{rotuloSelecionado || placeholder}</span>
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-secondary" />
      </button>

      {aberto && posicao && (
        <div
          ref={painelRef}
          style={{ top: posicao.top, bottom: posicao.bottom, left: posicao.left, width: posicao.width }}
          className="fixed z-[45] flex flex-col overflow-hidden rounded-xl border border-surface-border bg-white shadow-2xl dark:bg-surface"
        >
          <div className="flex items-center gap-2 border-b border-surface-border px-2 py-1.5">
            <Search aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-secondary" />
            <input
              ref={inputRef}
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Buscar…"
              aria-label={`Buscar ${ariaLabel}`}
              className="w-full bg-transparent text-xs text-on-surface outline-none"
            />
            {busca && <button type="button" onClick={() => setBusca('')} aria-label="Limpar busca" className="text-secondary transition hover:text-on-surface"><X className="h-3.5 w-3.5" /></button>}
          </div>
          <div role="listbox" aria-label={ariaLabel} className="overflow-y-auto py-1" style={{ maxHeight: posicao.maxHeight }}>
            <button type="button" role="option" aria-selected={!valor} onClick={() => selecionar('')} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-on-surface-variant transition hover:bg-surface-container-low">Selecionar…</button>
            {resultados.map((opcao) => (
              <button
                key={opcao.id}
                type="button"
                role="option"
                aria-selected={opcao.id === valor}
                onClick={() => selecionar(opcao.id)}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-on-surface transition hover:bg-surface-container-low ${opcao.id === valor ? 'font-bold' : ''}`}
              >
                <Check aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${opcao.id === valor ? 'text-primary' : 'opacity-0'}`} />
                <span className="truncate">{opcao.nome}</span>
              </button>
            ))}
            {resultados.length === 0 && <p className="px-3 py-2 text-xs text-on-surface-variant">Nenhum cadastro encontrado.</p>}
            {!busca && opcoes.length > limite && <p className="px-3 py-1 text-[10px] text-secondary">Mostrando {limite} de {opcoes.length} — digite para refinar.</p>}
          </div>
        </div>
      )}
    </>
  );
}
