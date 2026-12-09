import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Repeat, CheckCircle2, Plus, FileText } from 'lucide-react';

// Os tipos do motion não declaram `key`, mas o React exige key única entre os
// filhos diretos do AnimatePresence externo (filhos sem key colidem em "").
const KeyedAnimatePresence = AnimatePresence as React.ComponentType<React.PropsWithChildren<{ key?: React.Key }>>;

interface ModaisConfirmacaoBaixaProps {
  isQuickAddOpen: boolean;
  setIsQuickAddOpen: (open: boolean) => void;
  handleQuickAddReason: (e: React.FormEvent) => void;
  quickAddType: string;
  quickAddName: string;
  setQuickAddName: (value: string) => void;
  isAVRConfirmationOpen: boolean;
  setIsAVRConfirmationOpen: (open: boolean) => void;
  setPropagateAVR: (value: 'none' | 'open' | 'all') => void;
  executeSubmit: () => void;
  isFinalConfirmationOpen: boolean;
  setIsFinalConfirmationOpen: (open: boolean) => void;
  isAVR: boolean;
  tipoBaixa: string;
  entName: string;
  valorFormatado: string;
  onAjustarSomenteEsta: () => void;
  onAjustarTodasEmAberto: () => void;
}

export default function ModaisConfirmacaoBaixa({
  isQuickAddOpen, setIsQuickAddOpen, handleQuickAddReason, quickAddType, quickAddName, setQuickAddName,
  isAVRConfirmationOpen, setIsAVRConfirmationOpen, executeSubmit, isFinalConfirmationOpen,
  setIsFinalConfirmationOpen, isAVR, tipoBaixa, entName, valorFormatado, onAjustarSomenteEsta, onAjustarTodasEmAberto
}: ModaisConfirmacaoBaixaProps) {
  return (
    <>
      {/* Quick Add Reason Modal */}
      <KeyedAnimatePresence key="baixa-motivo-rapido">
        {isQuickAddOpen && (
          <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsQuickAddOpen(false)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.form
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onSubmit={handleQuickAddReason}
              className="bg-white w-full max-w-[360px] rounded-3xl shadow-2xl relative z-10 overflow-hidden"
            >
              <header className="px-6 py-4 border-b border-neutral-100 flex justify-between items-center">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-neutral-900">Novo Motivo de {quickAddType}</h4>
                <button type="button" onClick={() => setIsQuickAddOpen(false)}><X className="w-4 h-4 text-neutral-400" /></button>
              </header>
              <div className="p-6">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-secondary tracking-widest">Nome do Motivo</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={quickAddName}
                    onChange={(e) => setQuickAddName(e.target.value)}
                    className="w-full h-11 bg-neutral-50 border-2 border-neutral-100 rounded-xl px-4 text-xs font-bold outline-none focus:border-primary"
                    placeholder="Ex: Pagamento Antecipado"
                  />
                </div>
              </div>
              <footer className="px-6 py-4 border-t border-neutral-100 bg-neutral-50 flex justify-end gap-2">
                <button type="button" onClick={() => setIsQuickAddOpen(false)} className="px-4 py-2 text-[9px] font-black uppercase text-secondary">Cancelar</button>
                <button type="submit" className="px-6 py-2 bg-neutral-900 text-white text-[9px] font-black uppercase tracking-widest rounded-lg">Salvar</button>
              </footer>
            </motion.form>
          </div>
        )}
      </KeyedAnimatePresence>
  
        {/* AVR Propagation Modal */}
        <KeyedAnimatePresence key="baixa-avr-confirmacao">
          {isAVRConfirmationOpen && (
            <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsAVRConfirmationOpen(false)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white w-full max-w-[420px] rounded-[32px] shadow-2xl relative z-10 overflow-hidden border border-neutral-100"
              >
                <button
                  onClick={() => setIsAVRConfirmationOpen(false)}
                  className="absolute top-6 right-6 p-2 hover:bg-neutral-100 rounded-xl transition-all z-20"
                >
                  <X className="w-4 h-4 text-secondary" />
                </button>

                <div className="p-8 text-center space-y-4">
                  <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto text-primary">
                    <Repeat className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-neutral-900">Propagar Ajuste (AVR)?</h3>
                    <p className="text-[10px] font-bold text-secondary uppercase leading-relaxed mt-2">
                      Este lançamento faz parte de uma recorrência. Como deseja aplicar este novo valor de <span className="text-primary font-black">R$ {valorFormatado}</span>?
                    </p>
                  </div>
  
                  <div className="flex flex-col gap-3 pt-4 items-center">
                    <button
                      type="button"
                      onClick={onAjustarSomenteEsta}
                      className="w-full py-4 bg-neutral-900 hover:bg-black text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-white/40" /> Ajustar apenas esta
                    </button>

                    <span className="text-[8px] font-black uppercase text-secondary/40 tracking-[0.3em] py-1">ou</span>

                    <button
                      type="button"
                      onClick={onAjustarTodasEmAberto}
                      className="w-full py-4 bg-neutral-900 hover:bg-black text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <Plus className="w-4 h-4 text-white/40" /> Todas em aberto
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </KeyedAnimatePresence>

        {/* General Confirmation Modal */}
        <KeyedAnimatePresence key="baixa-confirmacao-final">
          {isFinalConfirmationOpen && (
            <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsFinalConfirmationOpen(false)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white w-full max-w-[420px] rounded-[32px] shadow-2xl relative z-10 overflow-hidden border border-neutral-100"
              >
                <button
                  onClick={() => setIsFinalConfirmationOpen(false)}
                  className="absolute top-6 right-6 p-2 hover:bg-neutral-100 rounded-xl transition-all z-20"
                >
                  <X className="w-4 h-4 text-secondary" />
                </button>

                <div className="p-8 text-center space-y-4">
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto ${
                    isAVR ? 'bg-primary/10 text-primary' : 'bg-bank-truth-green/10 text-bank-truth-green'
                  }`}>
                    {isAVR ? <FileText className="w-8 h-8" /> : <CheckCircle2 className="w-8 h-8" />}
                  </div>
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-neutral-900">
                      {isAVR ? 'Confirmar Ajuste AVR?' : (tipoBaixa === 'bpi' ? 'Confirmar Baixa por Inatividade?' : 'Confirmar Baixa de Título?')}
                    </h3>
                    <p className="text-[10px] font-bold text-secondary uppercase leading-relaxed mt-2">
                      {isAVR ? (
                        <>Você está corrigindo o valor original para <span className="text-primary font-black">R$ {valorFormatado}</span> sem gerar movimentação de caixa.</>
                      ) : (tipoBaixa === 'bpi' ? (
                        <>Você está prestes a realizar a baixa por inatividade (cancelamento) do título de <span className="text-primary font-black">{entName}</span>.</>
                      ) : (
                        <>Você está prestes a baixar o título de <span className="text-primary font-black">{entName}</span> no valor de <span className="text-primary font-black">R$ {valorFormatado}</span>.</>
                      ))}
                    </p>
                  </div>
  
                  <div className="grid grid-cols-1 gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => executeSubmit()}
                      className={`w-full py-4 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] active:scale-[0.98] ${
                        isAVR ? 'bg-primary hover:bg-primary-hover' : 'bg-neutral-900 hover:bg-black'
                      }`}
                    >
                      {isAVR ? <FileText className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                      {isAVR ? 'Confirmar e Salvar' : 'Confirmar e Baixar'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </KeyedAnimatePresence>
    </>
  );
}
