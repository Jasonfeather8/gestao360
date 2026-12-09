interface AbasFinanceiroExtratoProps {
  isFinanceiroView: boolean;
  isExtratoView: boolean;
  selecionarAba: (aba: 'financeiro' | 'extrato') => void;
}

export default function AbasFinanceiroExtrato({ isExtratoView, selecionarAba }: AbasFinanceiroExtratoProps) {
  return (
    <nav aria-label="Abas do Financeiro e do Extrato" className="flex gap-2 border-b border-neutral-100">
      <button
        type="button"
        data-testid="aba-financeiro"
        aria-current={!isExtratoView ? 'page' : undefined}
        onClick={() => selecionarAba('financeiro')}
        className={`border-b-2 px-4 py-3 text-[11px] font-black uppercase tracking-widest transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${!isExtratoView ? 'border-primary text-primary' : 'border-transparent text-neutral-400 hover:text-neutral-700'}`}
      >
        Financeiro
      </button>
      <button
        type="button"
        data-testid="aba-extrato"
        aria-current={isExtratoView ? 'page' : undefined}
        onClick={() => selecionarAba('extrato')}
        className={`border-b-2 px-4 py-3 text-[11px] font-black uppercase tracking-widest transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${isExtratoView ? 'border-primary text-primary' : 'border-transparent text-neutral-400 hover:text-neutral-700'}`}
      >
        Extrato
      </button>
    </nav>
  );
}
