import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface AcaoMassaModalProps {
  isOpen: boolean;
  titulo: string;
  descricao: string;
  confirmarLabel: string;
  rotuloConcluido: string;
  ids: string[];
  ignorados: number;
  executar: (id: string) => Promise<unknown>;
  onClose: () => void;
  onAplicado: () => void;
}

interface Resultado {
  concluidos: number;
  falhas: { id: string; mensagem: string }[];
}

export default function AcaoMassaModal({
  isOpen,
  titulo,
  descricao,
  confirmarLabel,
  rotuloConcluido,
  ids,
  ignorados,
  executar,
  onClose,
  onAplicado,
}: AcaoMassaModalProps) {
  const [executando, setExecutando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    if (isOpen) {
      setExecutando(false);
      setResultado(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const confirmar = async () => {
    setExecutando(true);
    let concluidos = 0;
    const falhas: Resultado['falhas'] = [];

    for (const id of ids) {
      try {
        await executar(id);
        concluidos += 1;
      } catch (erro) {
        const mensagem = (erro as { message?: string } | null)?.message || 'Não foi possível concluir a ação neste título.';
        falhas.push({ id, mensagem });
      }
    }

    setResultado({ concluidos, falhas });
    setExecutando(false);
  };

  const fecharResultado = () => {
    if (resultado && resultado.concluidos > 0) onAplicado();
    else onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={event => event.stopPropagation()}>
      <div data-testid="acao-massa-modal" role="dialog" aria-modal="true" aria-labelledby="acao-massa-titulo" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-primary/10 p-6">
          <h2 id="acao-massa-titulo" className="text-lg font-black uppercase tracking-tight text-primary">{titulo}</h2>
          <p className="mt-1 text-xs font-bold text-secondary">{descricao}</p>
          <p className="mt-3 text-[10px] font-black uppercase tracking-widest text-neutral-500">{ids.length} título(s) selecionado(s)</p>
        </div>

        <div className="space-y-5 p-6">
          {resultado ? (
            <div data-testid="acao-massa-resultado" className="space-y-3 rounded-xl border-2 border-primary/10 bg-white p-5">
              <p className="text-sm font-black text-primary">{resultado.concluidos} título(s) {rotuloConcluido}</p>
              {resultado.falhas.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[9px] font-black uppercase tracking-widest text-neutral-500">Títulos que não puderam concluir a ação</p>
                  <ul className="list-disc space-y-1 pl-5 text-xs font-medium text-red-700">
                    {resultado.falhas.slice(0, 10).map((falha, index) => <li key={`${falha.id}-${index}`}>{falha.id}: {falha.mensagem}</li>)}
                  </ul>
                  {resultado.falhas.length > 10 && <p className="text-xs font-bold text-neutral-500">+ {resultado.falhas.length - 10} outros</p>}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border-2 border-primary/10 bg-white p-5">
              {ignorados > 0 && (
                <p data-testid="acao-massa-ignorados" className="text-xs font-bold text-amber-700">
                  {ignorados} título(s) da seleção não aceitam esta ação e serão ignorados.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-primary/10 p-6">
          {resultado ? (
            <button type="button" onClick={fecharResultado} className="h-10 rounded-xl bg-primary px-5 text-xs font-black uppercase tracking-widest text-white">Fechar</button>
          ) : (
            <>
              <button data-testid="acao-massa-cancelar" type="button" onClick={onClose} disabled={executando} className="h-10 rounded-xl border-2 border-primary/10 bg-white px-5 text-xs font-black uppercase tracking-widest text-primary disabled:opacity-50">Cancelar</button>
              <button data-testid="acao-massa-confirmar" type="button" onClick={confirmar} disabled={executando} className="h-10 rounded-xl bg-primary px-5 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50">{executando ? 'Processando...' : confirmarLabel}</button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
