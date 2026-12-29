import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import Button from '../Button';
import MoneyInput from '../MoneyInput';

interface ModaisCadastroRapidoProps {
  isQuickCatOpen: boolean;
  setIsQuickCatOpen: (open: boolean) => void;
  isQuickCCOpen: boolean;
  setIsQuickCCOpen: (open: boolean) => void;
  isQuickAccountOpen: boolean;
  setIsQuickAccountOpen: (open: boolean) => void;
  isQuickReasonOpen: boolean;
  setIsQuickReasonOpen: (open: boolean) => void;
  quickCatName: string;
  setQuickCatName: (value: string) => void;
  quickCCName: string;
  setQuickCCName: (value: string) => void;
  quickAccountName: string;
  setQuickAccountName: (value: string) => void;
  quickAccountSaldo: string;
  setQuickAccountSaldo: (value: string) => void;
  quickReasonName: string;
  setQuickReasonName: (value: string) => void;
  quickAddReasonType: 'desconto' | 'acrescimo' | 'avr';
  onSubmitQuickCat: (e: React.FormEvent) => void;
  onSubmitQuickCC: (e: React.FormEvent) => void;
  onSubmitQuickAccount: (e: React.FormEvent) => void;
  onSubmitQuickReason: (e: React.FormEvent) => void;
}

export default function ModaisCadastroRapido({
  isQuickCatOpen, setIsQuickCatOpen, isQuickCCOpen, setIsQuickCCOpen, isQuickAccountOpen, setIsQuickAccountOpen, isQuickReasonOpen, setIsQuickReasonOpen,
  quickCatName, setQuickCatName, quickCCName, setQuickCCName, quickAccountName, setQuickAccountName, quickAccountSaldo, setQuickAccountSaldo,
  quickReasonName, setQuickReasonName, quickAddReasonType, onSubmitQuickCat, onSubmitQuickCC, onSubmitQuickAccount, onSubmitQuickReason
}: ModaisCadastroRapidoProps) {
  return (
    <>
      {/* Quick Action Modals */}
      <AnimatePresence>
        {isQuickCatOpen && (
          <div key="quick-categoria" className="fixed inset-0 z-[350] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsQuickCatOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.form initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onSubmit={onSubmitQuickCat} className="bg-white w-full max-w-[400px] rounded-3xl shadow-2xl relative z-10 overflow-hidden">
              <header className="px-8 py-5 border-b border-neutral-100 flex justify-between items-center"><h3 className="text-xs font-black uppercase tracking-widest text-neutral-900">Nova Categoria</h3><button type="button" onClick={() => setIsQuickCatOpen(false)}><X className="w-5 h-5 text-neutral-400" /></button></header>
              <div className="p-8 space-y-4">
                <div className="space-y-2"><label className="text-[10px] font-black uppercase text-neutral-400">Nome</label><input type="text" required value={quickCatName} onChange={(e) => setQuickCatName(e.target.value)} className="w-full h-12 bg-neutral-50 border-2 border-neutral-100 rounded-xl px-4 text-xs font-bold outline-none focus:border-primary" /></div>
              </div>
              <footer className="px-8 py-6 border-t border-neutral-100 bg-neutral-50 flex justify-end gap-3">
                <button type="button" onClick={() => setIsQuickCatOpen(false)} className="px-4 py-2 text-[10px] font-black uppercase text-neutral-500">Cancelar</button>
                <Button type="submit">Adicionar</Button>
              </footer>
            </motion.form>
          </div>
        )}

        {isQuickCCOpen && (
          <div key="quick-centro-custo" className="fixed inset-0 z-[350] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsQuickCCOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.form initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onSubmit={onSubmitQuickCC} className="bg-white w-full max-w-[400px] rounded-3xl shadow-2xl relative z-10 overflow-hidden">
              <header className="px-8 py-5 border-b border-neutral-100 flex justify-between items-center"><h3 className="text-xs font-black uppercase tracking-widest text-neutral-900">Novo Centro de Custo</h3><button type="button" onClick={() => setIsQuickCCOpen(false)}><X className="w-5 h-5 text-neutral-400" /></button></header>
              <div className="p-8 space-y-4">
                <div className="space-y-2"><label className="text-[10px] font-black uppercase text-neutral-400">Nome</label><input type="text" required value={quickCCName} onChange={(e) => setQuickCCName(e.target.value)} className="w-full h-12 bg-neutral-50 border-2 border-neutral-100 rounded-xl px-4 text-xs font-bold outline-none focus:border-primary" /></div>
              </div>
              <footer className="px-8 py-6 border-t border-neutral-100 bg-neutral-50 flex justify-end gap-3">
                <button type="button" onClick={() => setIsQuickCCOpen(false)} className="px-4 py-2 text-[10px] font-black uppercase text-neutral-500">Cancelar</button>
                <Button type="submit">Adicionar</Button>
              </footer>
            </motion.form>
          </div>
        )}

        {isQuickAccountOpen && (
          <div key="quick-conta" className="fixed inset-0 z-[350] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsQuickAccountOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.form initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onSubmit={onSubmitQuickAccount} className="bg-white w-full max-w-[400px] rounded-3xl shadow-2xl relative z-10 overflow-hidden">
              <header className="px-8 py-5 border-b border-neutral-100 flex justify-between items-center"><h3 className="text-xs font-black uppercase tracking-widest text-neutral-900">Nova Conta Bancária</h3><button type="button" onClick={() => setIsQuickAccountOpen(false)}><X className="w-5 h-5 text-neutral-400" /></button></header>
              <div className="p-8 space-y-4">
                <div className="space-y-2"><label className="text-[10px] font-black uppercase text-neutral-400">Nome do Banco / Conta</label><input type="text" required value={quickAccountName} onChange={(e) => setQuickAccountName(e.target.value)} className="w-full h-12 bg-neutral-50 border-2 border-neutral-100 rounded-xl px-4 text-xs font-bold outline-none focus:border-primary" /></div>
                <div className="space-y-2"><label className="text-[10px] font-black uppercase text-neutral-400">Saldo Inicial</label><MoneyInput value={quickAccountSaldo} onChange={setQuickAccountSaldo} className="w-full h-12 bg-neutral-50 border-2 border-neutral-100 rounded-xl px-4 text-xs font-bold outline-none focus:border-primary" /></div>
              </div>
              <footer className="px-8 py-6 border-t border-neutral-100 bg-neutral-50 flex justify-end gap-3">
                <button type="button" onClick={() => setIsQuickAccountOpen(false)} className="px-4 py-2 text-[10px] font-black uppercase text-neutral-500">Cancelar</button>
                <Button type="submit">Adicionar</Button>
              </footer>
            </motion.form>
          </div>
        )}

        {isQuickReasonOpen && (
          <div key="quick-motivo" className="fixed inset-0 z-[350] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsQuickReasonOpen(false)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.form initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onSubmit={onSubmitQuickReason} className="bg-white w-full max-w-[360px] rounded-3xl shadow-2xl relative z-10 overflow-hidden">
              <header className="px-6 py-4 border-b border-neutral-100 flex justify-between items-center">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-neutral-900">Novo Motivo de {quickAddReasonType === 'desconto' ? 'Desconto' : quickAddReasonType === 'acrescimo' ? 'Acréscimo' : 'AVR'}</h4>
                <button type="button" onClick={() => setIsQuickReasonOpen(false)}><X className="w-4 h-4 text-neutral-400" /></button>
              </header>
              <div className="p-6">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase text-secondary tracking-widest">Nome do Motivo</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={quickReasonName}
                    onChange={(e) => setQuickReasonName(e.target.value)}
                    className="w-full h-11 bg-neutral-50 border-2 border-neutral-100 rounded-xl px-4 text-xs font-bold outline-none focus:border-primary"
                    placeholder="Ex: Pagamento Antecipado"
                  />
                </div>
              </div>
              <footer className="px-6 py-4 border-t border-neutral-100 bg-neutral-50 flex justify-end gap-2">
                <button type="button" onClick={() => setIsQuickReasonOpen(false)} className="px-4 py-2 text-[9px] font-black uppercase text-secondary">Cancelar</button>
                <button type="submit" className="px-6 py-2 bg-neutral-900 text-white text-[9px] font-black uppercase tracking-widest rounded-lg">Salvar</button>
              </footer>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
