interface EspelhoRolagemExtratoProps {
  extratoMirrorRef: React.RefObject<HTMLDivElement | null>;
  extratoLargura: number;
}

export default function EspelhoRolagemExtrato({ extratoMirrorRef, extratoLargura }: EspelhoRolagemExtratoProps) {
  return (
    <>
      {/* Barra de rolagem horizontal fixa: fica presa no rodapé da tela para não ser
          preciso descer a lista inteira só para andar para o lado. */}
      <div
        ref={extratoMirrorRef}
        className="sticky bottom-0 z-[60] overflow-x-auto scrollbar-thin bg-neutral-50 border-y border-neutral-200 flex h-5"
        style={{ marginBottom: '-1px' }}
      >
        <div className="h-full shrink-0" style={{ width: `${Math.max(extratoLargura, 1)}px` }} />
      </div>
    </>
  );
}
