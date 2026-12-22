import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useStudio();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map(toast => {
        const Icon =
          toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;
        const borderCls =
          toast.type === 'success'
            ? 'border-emerald-500/35 text-emerald-100'
            : toast.type === 'error'
            ? 'border-red-500/45 text-red-100'
            : 'border-white/15 text-slate-100';
        const iconCls =
          toast.type === 'success'
            ? 'text-emerald-400'
            : toast.type === 'error'
            ? 'text-red-400'
            : 'text-indigo-400';

        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-lg border bg-[#111827]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md ${borderCls}`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconCls}`} />
              <span className="leading-snug break-words line-clamp-3">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white shrink-0 mt-0.5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
