import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

interface ToastsPortalProps {
  toasts: Array<{ id: number; message: string; type: 'success' | 'error' | 'warning' | 'info' }>;
}

export default function ToastsPortal({ toasts }: ToastsPortalProps) {
  return (
    <>
      {/* Toast Portal */}
      <div className="fixed bottom-6 right-6 z-[500] flex flex-col gap-3 pointer-events-none select-none max-w-sm w-full">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              data-testid="toast"
              initial={{ opacity: 0, x: 100 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 100 }}
              className={`pointer-events-auto p-4 rounded-2xl border-2 shadow-xl flex items-start gap-4 bg-white transition-all ${
                toast.type === 'success' ? 'border-emerald-100 bg-emerald-50/20 text-emerald-900' : 
                toast.type === 'error' ? 'border-alert-red/10 bg-red-50/20 text-alert-red' :
                'border-amber-100 bg-amber-50/20 text-amber-900'
              }`}
            >
              <div className="shrink-0 mt-1">
                {toast.type === 'success' && <CheckCircle2 className="w-6 h-6 text-emerald-600" />}
                {toast.type === 'error' && <XCircle className="w-6 h-6 text-alert-red" />}
                {toast.type === 'warning' && <AlertTriangle className="w-6 h-6 text-pending-amber" />}
              </div>
              <div className="flex-1">
                <p className="text-[10px] font-black uppercase tracking-widest mb-0.5 opacity-50">{toast.type}</p>
                <p className="text-xs font-bold leading-tight">{toast.message}</p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
