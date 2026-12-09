import { LancamentoFinanceiro } from '../../types';

interface EspelhoRolagemFinanceiroProps {
  mirrorScrollRef: React.RefObject<HTMLDivElement | null>;
  selectedPrintLancamentos: LancamentoFinanceiro[];
  mirrorGridWidth: string;
  mirrorGridTemplateColumns: string;
  isOperationalView: boolean;
  operationalTotals: any;
  printTotals: any;
  valueFormatter: (value: number) => string;
  typeOverride?: 'entrada' | 'saida';
  tableWidth: number;
}

export default function EspelhoRolagemFinanceiro({ mirrorScrollRef, selectedPrintLancamentos, mirrorGridWidth, mirrorGridTemplateColumns, isOperationalView, operationalTotals, printTotals, valueFormatter, typeOverride, tableWidth }: EspelhoRolagemFinanceiroProps) {
  return (
    <>
        {/* Floating Horizontal Scrollbar Mirror - Stays fixed at viewport bottom */}
        <div
          ref={mirrorScrollRef}
          className={
            selectedPrintLancamentos.length > 0
              ? 'sticky bottom-0 z-[60] overflow-x-auto scrollbar-thin bg-neutral-50 border-y-2 border-neutral-200 shadow-[0_-2px_6px_rgba(0,0,0,0.08)] flex min-h-[52px]'
              : 'sticky bottom-0 z-[60] overflow-x-auto scrollbar-thin bg-neutral-50 border-y border-neutral-200 flex h-5'
          }
          style={{ marginBottom: '-1px' }}
        >
          {selectedPrintLancamentos.length > 0 ? (
            <div
              className="grid min-w-[1200px] shrink-0 text-left"
              style={{
                width: mirrorGridWidth,
                gridTemplateColumns: mirrorGridTemplateColumns
              }}
            >
              {isOperationalView ? (
                <>
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4 font-black uppercase tracking-widest text-neutral-900">TOTAL</div>
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4 text-right font-black font-mono text-xs text-neutral-900">
                    {valueFormatter(operationalTotals.valorDocOriginal)}
                  </div>
                  <div className={`py-3 px-4 text-right font-black font-mono text-xs ${typeOverride === 'entrada' ? 'text-bank-truth-green' : 'text-neutral-950'}`}>
                    {valueFormatter(operationalTotals.valorParcOriginal)}
                  </div>
                  <div className="py-3 px-4 text-right font-black font-mono text-xs text-neutral-900">
                    {valueFormatter(operationalTotals.desconto)}
                  </div>
                  <div className="py-3 px-4 text-right font-black font-mono text-xs text-neutral-900">
                    {valueFormatter(operationalTotals.acrescimo)}
                  </div>
                  <div className="py-3 px-4 text-right font-black font-mono text-xs text-neutral-900">
                    {valueFormatter(operationalTotals.valorPago)}
                  </div>
                  <div className={`py-3 px-4 text-right font-black font-mono text-xs ${typeOverride === 'entrada' ? 'text-bank-truth-green' : 'text-neutral-950'}`}>
                    {valueFormatter(operationalTotals.aPagar)}
                  </div>
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-3" />
                  <div className="py-3 px-4" />
                </>
              ) : (
                <>
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4 font-black uppercase tracking-widest text-neutral-900">TOTAL</div>
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4 text-right font-black font-mono text-xs text-neutral-900">
                    {valueFormatter(printTotals.liquido)}
                  </div>
                  <div className="py-3 px-4" />
                  <div className="py-3 px-4" />
                  <div className="py-3 px-3" />
                  <div className="py-3 px-4" />
                </>
              )}
            </div>
          ) : (
            <div style={{ width: tableWidth, height: 1 }} className="shrink-0" />
          )}
        </div>
    </>
  );
}
