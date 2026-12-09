interface PaginacaoBarProps {
  displayedLancamentos: unknown[];
  totalCount: number;
  pageSize: 50 | 100 | 'all';
  currentPage: number;
  totalPages: number;
  visiblePages: number[];
  pageWindowStart: number;
  setCurrentPage: (page: number | ((current: number) => number)) => void;
}

export default function PaginacaoBar({ displayedLancamentos, totalCount, pageSize, currentPage, totalPages, visiblePages, pageWindowStart, setCurrentPage }: PaginacaoBarProps) {
  return (
    <>
        {/* Pagination Bar */}
        <div className="bg-neutral-50/50 px-8 py-4 border-t border-neutral-100 flex items-center justify-between rounded-b-[32px]">
          <span className="text-neutral-400 font-bold text-[9px] uppercase tracking-widest">
            Exibindo {displayedLancamentos.length} de {totalCount} registros
          </span>

          <div className="flex items-center gap-2">
            {pageSize !== 'all' && (
              <>
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => prev - 1)}
                  className="h-10 px-4 rounded-xl border-2 border-neutral-100 text-neutral-500 font-bold hover:bg-neutral-50 disabled:opacity-50 text-[10px] uppercase tracking-widest transition-all"
                >
                  Anterior
                </button>
                <div className="flex gap-1">
                  {pageWindowStart > 1 && <span className="flex items-end pb-2 text-neutral-400">...</span>}
                  {visiblePages.map(pageNum => (
                    <button
                      key={pageNum}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`w-10 h-10 rounded-xl text-[10px] font-black transition-all ${
                        currentPage === pageNum
                          ? 'bg-neutral-900 text-white shadow-md'
                          : 'border-2 border-neutral-100 text-neutral-400 hover:bg-neutral-50'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                  {pageWindowStart + visiblePages.length - 1 < totalPages && <span className="flex items-end pb-2 text-neutral-400">...</span>}
                </div>
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(prev => prev + 1)}
                  className="h-10 px-4 rounded-xl border-2 border-neutral-100 text-neutral-500 font-bold hover:bg-neutral-50 disabled:opacity-50 text-[10px] uppercase tracking-widest transition-all"
                >
                  Próximo
                </button>
              </>
            )}
          </div>
        </div>
    </>
  );
}
