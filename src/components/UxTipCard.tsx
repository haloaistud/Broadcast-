import React from 'react';
import { ArrowRight, Compass, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const UxTipCard: React.FC = () => {
  const { activeUxTip, dismissUxTip, setRole, setViewerSubTab, openAuthModal, setHelpWidgetOpen } =
    useStudio();

  if (!activeUxTip) return null;

  const handleAction = () => {
    const target = activeUxTip.actionTarget;
    dismissUxTip();
    if (!target) return;
    if (target === 'help') {
      setHelpWidgetOpen(true);
      return;
    }
    if (target === 'auth') {
      openAuthModal('login', 'Sign in to access this studio feature.');
      return;
    }
    if (target === 'broadcaster') {
      setRole('broadcaster');
      return;
    }
    setRole('viewer');
    setViewerSubTab(target);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-indigo-400/25 bg-[#111827] p-3.5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="h-4 w-4 text-indigo-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-white truncate">{activeUxTip.title}</span>
              <span className="rounded border border-white/10 bg-[#0B0F17] px-1 py-px text-[9px] font-medium text-slate-400 shrink-0">
                Bot
              </span>
            </div>
            <div className="text-[10px] text-slate-500">Studio Guide · Private tip</div>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissUxTip}
          aria-label="Dismiss tip"
          className="rounded p-0.5 text-slate-500 hover:bg-white/[0.06] hover:text-slate-200 shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-300">{activeUxTip.message}</p>

      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={dismissUxTip}
          className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-400 hover:text-white"
        >
          Dismiss
        </button>
        {activeUxTip.actionLabel && activeUxTip.actionTarget && (
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
          >
            {activeUxTip.actionLabel}
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
