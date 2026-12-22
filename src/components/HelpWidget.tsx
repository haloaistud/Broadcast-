import React, { useState } from 'react';
import {
  ChevronDown,
  EyeOff,
  Headphones,
  HelpCircle,
  LayoutGrid,
  MessageSquarePlus,
  Radio,
  Tv,
  User,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';

interface HelpFaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: HelpFaqItem[] = [
  {
    id: 'go-live',
    question: 'How do I start a live stream?',
    answer:
      'Log in and complete your creator profile, switch to Broadcaster in the top bar, preview your camera or screen, and click Go Live Now.',
  },
  {
    id: 'podcasts',
    question: 'How do live podcast channels work?',
    answer:
      'Open the Podcasts tab to play real public RSS feeds including The Breakfast Club, Club Shay Shay, Drink Champs, Squirrel Friends, The 85 South Show, and Earn Your Leisure.',
  },
  {
    id: 'polls',
    question: 'Where are Polls & Q&A?',
    answer:
      'While watching any channel on the Live Stage, switch the right-side panel from Chat to Polls & Q&A to vote or submit and upvote questions.',
  },
  {
    id: 'bots',
    question: 'What are the Bot badges in chat?',
    answer:
      'Main Admin, Host Companion, Room Moderator, and Studio Guide are automated helpers clearly marked with a minimal Bot tag. Type @mod in chat to flag an issue for human admins.',
  },
];

export const HelpWidget: React.FC = () => {
  const {
    helpWidgetOpen,
    setHelpWidgetOpen,
    helpButtonHidden,
    setHelpButtonHidden,
    setRole,
    setViewerSubTab,
    openAuthModal,
    hasCreatorProfile,
    reportUxFriction,
    viewMode,
    viewerSubTab,
    notify,
  } = useStudio();

  const [openFaqId, setOpenFaqId] = useState<string | null>('go-live');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const navigateTo = (target: 'stage' | 'multiview' | 'podcasts' | 'broadcaster' | 'auth') => {
    setHelpWidgetOpen(false);
    if (target === 'auth') {
      openAuthModal('login', 'Sign in to unlock Broadcaster Studio and saving features.');
      return;
    }
    if (target === 'broadcaster') {
      setRole('broadcaster');
      return;
    }
    setRole('viewer');
    setViewerSubTab(target);
  };

  const handleSendHelpNote = (e: React.FormEvent) => {
    e.preventDefault();
    const note = feedbackText.trim();
    if (!note) return;
    reportUxFriction({
      screen: `${viewMode}:${viewerSubTab}`,
      intent: 'manual_help_request',
      dropOffStep: note.slice(0, 80),
      resolution: 'logged_via_help_widget',
      triggerType: 'help_query',
    });
    setFeedbackText('');
    setFeedbackSent(true);
    notify('Thanks! Your help note was logged for the Studio Guide.', 'success');
    window.setTimeout(() => setFeedbackSent(false), 3500);
  };

  if (!helpWidgetOpen && helpButtonHidden) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 z-40">
      {!helpWidgetOpen ? (
        <button
          type="button"
          onClick={() => setHelpWidgetOpen(true)}
          aria-label="Open optional help guide"
          className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#111827]/95 px-3 py-2 text-xs font-medium text-slate-200 shadow-lg backdrop-blur-md transition hover:border-indigo-400/45 hover:text-white"
        >
          <HelpCircle className="h-3.5 w-3.5 text-indigo-400" />
          Need help?
        </button>
      ) : (
        <div
          role="dialog"
          aria-label="Optional help guide"
          className="w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/[0.12] bg-[#111827] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <HelpCircle className="h-4 w-4 text-indigo-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="font-heading text-xs font-bold text-white">Studio Help</h2>
                <p className="text-[10px] text-slate-400">Optional quick guide &amp; feedback</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHelpWidgetOpen(false)}
              aria-label="Close help guide"
              className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[70vh] overflow-y-auto p-3.5 space-y-4">
            {/* Quick Jump */}
            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Quick Jump
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => navigateTo('stage')}
                  className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0B0F17] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-indigo-400/40"
                >
                  <Tv className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                  Live Stage
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('multiview')}
                  className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0B0F17] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-indigo-400/40"
                >
                  <LayoutGrid className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                  Multiview
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('podcasts')}
                  className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0B0F17] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-indigo-400/40"
                >
                  <Headphones className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  Podcasts
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo(hasCreatorProfile ? 'broadcaster' : 'auth')}
                  className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0B0F17] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-indigo-400/40"
                >
                  {hasCreatorProfile ? (
                    <Radio className="h-3.5 w-3.5 text-red-400 shrink-0" />
                  ) : (
                    <User className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  )}
                  {hasCreatorProfile ? 'Go Live' : 'Sign In'}
                </button>
              </div>
            </div>

            {/* Common Questions */}
            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Common Questions
              </div>
              <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#0B0F17]">
                {FAQ_ITEMS.map(item => {
                  const isOpen = openFaqId === item.id;
                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-medium text-slate-200 hover:text-white"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-slate-500 shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="px-3 pb-2.5 text-[11px] leading-relaxed text-slate-400">
                          {item.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Report friction / ask for help */}
            <form onSubmit={handleSendHelpNote} className="space-y-2">
              <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <MessageSquarePlus className="h-3 w-3" />
                Report an issue or suggestion
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={120}
                  value={feedbackText}
                  onChange={e => setFeedbackText(e.target.value)}
                  placeholder="Describe what you need help with..."
                  className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!feedbackText.trim()}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 shrink-0"
                >
                  Send
                </button>
              </div>
              {feedbackSent && (
                <p className="text-[11px] text-emerald-400">Logged to the Studio Guide audit queue.</p>
              )}
            </form>
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#0B0F17] px-3.5 py-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setHelpButtonHidden(true);
                setHelpWidgetOpen(false);
                notify('Help button hidden. Reopen anytime via the ? icon or menu.', 'info');
              }}
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-slate-200"
            >
              <EyeOff className="h-3 w-3" />
              Hide floating button
            </button>
            <button
              type="button"
              onClick={() => setHelpWidgetOpen(false)}
              className="text-slate-300 hover:text-white font-medium"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
