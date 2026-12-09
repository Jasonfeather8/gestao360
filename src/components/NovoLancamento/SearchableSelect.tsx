import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Search, ChevronRight } from 'lucide-react';

interface SearchableSelectProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: { id: string; label: string; sublabel?: string }[];
  placeholder: string;
  required?: boolean;
  onAddClick?: () => void;
  onQuickAddClick?: () => void;
  quickAddLabel?: string;
  disabled?: boolean;
}

export default function SearchableSelect(props: SearchableSelectProps) {
  const { label, value, onChange, options, placeholder, required, onAddClick, onQuickAddClick, quickAddLabel, disabled } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = options.filter(o => 
    o.label.toLowerCase().includes(search.toLowerCase()) || 
    o.sublabel?.toLowerCase().includes(search.toLowerCase())
  );

  const selectedOption = options.find(o => o.id === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="flex flex-col gap-2 relative" ref={containerRef}>
      <div className="flex justify-between items-center">
        <label className="text-[10px] font-black text-secondary uppercase tracking-widest">{label} {required && <span className="text-alert-red">*</span>}</label>
        <div className="flex gap-3">
          {onAddClick && (
            <button
              type="button"
              onClick={onAddClick}
              className="text-[10px] font-black text-primary hover:underline uppercase tracking-widest flex items-center gap-1 z-50 relative"
            >
              <Plus className="w-3.5 h-3.5" /> Cadastro Rápido
            </button>
          )}
          {onQuickAddClick && (
            <button
              type="button"
              onClick={onQuickAddClick}
              className="text-[10px] font-black text-primary hover:underline uppercase tracking-widest flex items-center gap-1 z-50 relative"
            >
              <Plus className="w-3.5 h-3.5" /> {quickAddLabel || 'Novo'}
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full h-12 bg-white border-2 border-neutral-200 rounded-xl px-4 flex items-center justify-between text-sm font-bold transition-all shadow-xs ${isOpen ? 'border-primary' : ''}`}
      >
        <span className={selectedOption ? 'text-on-surface' : 'text-secondary/50'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronRight className={`w-4 h-4 text-secondary transition-transform ${isOpen ? 'rotate-90' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-[calc(100%+8px)] left-0 w-full bg-white border-2 border-neutral-100 rounded-2xl shadow-2xl z-[100] overflow-hidden"
          >
            <div className="p-3 border-b border-neutral-100 bg-neutral-50">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  autoFocus
                  placeholder="Pesquisar..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 bg-white border border-neutral-200 rounded-lg text-xs font-bold focus:outline-none focus:border-primary transition-all"
                />
              </div>
            </div>
            <div className="max-h-60 overflow-y-auto p-1.5 scrollbar-thin">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-[10px] font-black uppercase text-neutral-300">Nenhum resultado</div>
              ) : (
                filtered.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange(opt.id);
                      setIsOpen(false);
                      setSearch('');
                    }}
                    className={`w-full p-3 text-left rounded-xl transition-all flex flex-col gap-0.5 ${value === opt.id ? 'bg-primary/5 border border-primary/20' : 'hover:bg-neutral-50 border border-transparent'}`}
                  >
                    <span className="text-xs font-black uppercase tracking-tight text-neutral-900">{opt.label}</span>
                    {opt.sublabel && <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-widest">{opt.sublabel}</span>}
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
