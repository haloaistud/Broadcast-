import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Pin,
  PinOff,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { UserAvatarBadge } from './UserAvatarBadge';
import { formatClockTime } from '../utils/format';
import type { Poll, QAQuestion } from '../types/studio';

const MAX_QUESTION_LENGTH = 280;
const MIN_QUESTION_LENGTH = 5;
const SUBMIT_COOLDOWN_SEC = 5;

interface LivePollResultsCardProps {
  poll: Poll;
  selectedIndex?: number | null;
  interactive?: boolean;
  closed?: boolean;
  onVote?: (index: number) => void;
  onDismiss?: () => void;
  onClosePoll?: () => void;
}

export const LivePollResultsCard: React.FC<LivePollResultsCardProps> = ({
  poll,
  selectedIndex = null,
  interactive = true,
  closed = false,
  onVote,
  onDismiss,
  onClosePoll,
}) => {
  const maxVotes = useMemo(
    () => poll.options.reduce((max, opt) => Math.max(max, opt.votes), 0),
    [poll.options]
  );
  const hasVoted = typeof selectedIndex === 'number' && selectedIndex >= 0;

  return (
    <div
      className={`rounded-lg border p-3 space-y-2.5 ${
        closed
          ? 'border-emerald-400/25 bg-emerald-500/[0.06]'
          : 'border-indigo-400/30 bg-[#0B0F17]/90'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
            {closed ? (
              <span className="text-emerald-300">Final Results</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-indigo-300">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-pulse" />
                Live Poll
              </span>
            )}
            <span className="text-slate-500">·</span>
            <span className="font-mono text-slate-400 tabular-nums lowercase font-normal">
              {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
            </span>
          </div>
          <p className="text-xs font-bold text-white leading-snug break-words">{poll.question}</p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!closed && onClosePoll && (
            <button
              type="button"
              onClick={onClosePoll}
              className="rounded border border-red-400/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-300 hover:bg-red-500/20"
            >
              End
            </button>
          )}
          {closed && onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss closed poll results"
              className="p-0.5 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt, idx) => {
          const pct = poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
          const isSelected = selectedIndex === idx;
          const isWinner = closed && maxVotes > 0 && opt.votes === maxVotes;
          const canClick = interactive && !closed && Boolean(onVote);

          const barClass = isWinner
            ? 'bg-emerald-500/25'
            : isSelected
            ? 'bg-indigo-500/30'
            : 'bg-white/[0.07]';

          const borderClass = isWinner
            ? 'border-emerald-400/45'
            : isSelected
            ? 'border-indigo-400/60'
            : canClick
            ? 'border-white/10 hover:border-indigo-400/40'
            : 'border-white/[0.08]';

          const content = (
            <>
              <div
                className={`absolute inset-y-0 left-0 transition-[width] duration-300 ease-out ${barClass}`}
                style={{ width: `${pct}%` }}
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0">
                  {canClick &&
                    (isSelected ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                    ) : (
                      <span className="h-3.5 w-3.5 rounded-full border border-white/25 shrink-0" />
                    ))}
                  <span
                    className={`truncate font-medium ${
                      isWinner ? 'text-emerald-100' : isSelected ? 'text-white' : 'text-slate-200'
                    }`}
                  >
                    {opt.text}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-slate-300 tabular-nums shrink-0">
                  {pct}% <span className="text-slate-500">({opt.votes})</span>
                </span>
              </div>
            </>
          );

          if (!canClick) {
            return (
              <div
                key={`${poll.id}-${idx}`}
                className={`relative w-full overflow-hidden rounded-md border bg-[#111827]/80 px-2.5 py-1.5 text-[11px] ${borderClass}`}
              >
                {content}
              </div>
            );
          }

          return (
            <button
              key={`${poll.id}-${idx}`}
              type="button"
              onClick={() => onVote?.(idx)}
              aria-pressed={isSelected}
              className={`relative w-full overflow-hidden rounded-md border bg-[#111827]/80 px-2.5 py-1.5 text-left text-[11px] transition ${borderClass}`}
            >
              {content}
            </button>
          );
        })}
      </div>

      {interactive && !closed && (
        <p className="text-[10px] text-slate-400">
          {hasVoted
            ? 'Vote recorded · Select another option to switch.'
            : 'Select an option to cast your vote.'}
        </p>
      )}
    </div>
  );
};

/**
 * Collapsible inline poll banner docked inside the Room Chat tab so viewers can vote
 * immediately without leaving the live chat stream.
 */
export const CompactSidebarPollBanner: React.FC<{ onOpenFull?: () => void }> = ({ onOpenFull }) => {
  const { activeChannel, myPollVote, submitVote, connected } = useStudio();
  const poll = activeChannel?.activePoll || null;
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (poll?.id) {
      setCollapsed(false);
    }
  }, [poll?.id]);

  if (!poll) return null;

  return (
    <div className="border-b border-indigo-400/20 bg-indigo-500/[0.08] px-3 py-2">
      {collapsed ? (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="flex items-center gap-1.5 min-w-0 text-left text-[11px] text-indigo-100 hover:text-white"
          >
            <BarChart2 className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
            <span className="font-semibold truncate">{poll.question}</span>
            <span className="text-[10px] text-indigo-200/80 font-mono tabular-nums shrink-0">
              ({poll.totalVotes})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand live poll"
            className="p-0.5 text-indigo-300 hover:text-white shrink-0"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <LivePollResultsCard
            poll={poll}
            selectedIndex={myPollVote}
            interactive={connected}
            onVote={submitVote}
          />
          <div className="flex items-center justify-between gap-2 px-0.5 text-[10px]">
            {onOpenFull ? (
              <button
                type="button"
                onClick={onOpenFull}
                className="text-indigo-300 hover:text-indigo-200 font-medium"
              >
                Open Polls &amp; Q&amp;A
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="inline-flex items-center gap-0.5 text-slate-400 hover:text-white"
            >
              <span>Minimize</span>
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Compact highlighted Q&A callout shown inside Room Chat when the host pins a viewer question.
 */
export const HighlightedQABanner: React.FC<{ onOpenQA?: () => void }> = ({ onOpenQA }) => {
  const { qaQuestions } = useStudio();
  const pinned = useMemo(() => qaQuestions.find(q => q.pinned) || null, [qaQuestions]);

  if (!pinned) return null;

  return (
    <div className="border-b border-amber-400/20 bg-amber-500/[0.08] px-3 py-2 flex items-start justify-between gap-2">
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
          <HelpCircle className="h-3 w-3 shrink-0" />
          <span>Featured Q&amp;A</span>
          <span className="text-amber-200/70 font-normal normal-case">
            · {pinned.authorName}
          </span>
        </div>
        <p className="text-[11px] text-slate-100 leading-snug line-clamp-2 break-words">
          {pinned.text}
        </p>
      </div>
      {onOpenQA && (
        <button
          type="button"
          onClick={onOpenQA}
          className="rounded border border-amber-300/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25 shrink-0"
        >
          View
        </button>
      )}
    </div>
  );
};

interface PollAndQAWidgetProps {
  mode: 'viewer' | 'broadcaster';
}

export const PollAndQAWidget: React.FC<PollAndQAWidgetProps> = ({ mode }) => {
  const {
    activeChannel,
    authUser,
    socketId,
    hasCreatorProfile,
    connected,
    myPollVote,
    lastClosedPoll,
    submitVote,
    closePoll,
    dismissClosedPoll,
    qaQuestions,
    myUpvotedQuestionIds,
    submitQAQuestion,
    toggleQAUpvote,
    moderateQAQuestion,
  } = useStudio();

  const [filter, setFilter] = useState<'open' | 'answered'>('open');
  const [sortBy, setSortBy] = useState<'top' | 'newest'>('top');
  const [questionText, setQuestionText] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [formHint, setFormHint] = useState<string | null>(null);

  const canModerate = mode === 'broadcaster' && hasCreatorProfile;
  const activePoll = activeChannel?.activePoll || null;

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec(prev => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  const { openCount, answeredCount, visibleQuestions } = useMemo(() => {
    let open = 0;
    let answered = 0;
    qaQuestions.forEach(q => {
      if (q.status === 'answered') answered += 1;
      else open += 1;
    });

    const filtered = qaQuestions.filter(q =>
      filter === 'answered' ? q.status === 'answered' : q.status !== 'answered'
    );

    const sorted = [...filtered].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'top' && a.upvotes !== b.upvotes) {
        return b.upvotes - a.upvotes;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return { openCount: open, answeredCount: answered, visibleQuestions: sorted };
  }, [qaQuestions, filter, sortBy]);

  const isOwnQuestion = (q: QAQuestion) =>
    q.authorId === socketId || (Boolean(authUser?.id) && q.authorProfileId === authUser?.id);

  const handleSubmitQuestion = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = questionText.replace(/\s+/g, ' ').trim();
    if (trimmed.length < MIN_QUESTION_LENGTH) {
      setFormHint(`Enter at least ${MIN_QUESTION_LENGTH} characters.`);
      return;
    }
    if (cooldownSec > 0 && !hasCreatorProfile) {
      setFormHint(`Wait ${cooldownSec}s before asking another question.`);
      return;
    }
    const ok = submitQAQuestion(trimmed, anonymous);
    if (ok) {
      setQuestionText('');
      setFormHint(null);
      setFilter('open');
      if (!hasCreatorProfile) {
        setCooldownSec(SUBMIT_COOLDOWN_SEC);
      }
    }
  };

  const trimmedLength = questionText.replace(/\s+/g, ' ').trim().length;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Live Poll Section */}
      <div className="border-b border-white/[0.08] bg-[#0E131D] px-3 py-2.5 shrink-0">
        {activePoll ? (
          <LivePollResultsCard
            poll={activePoll}
            selectedIndex={myPollVote}
            interactive={connected && mode === 'viewer'}
            onVote={submitVote}
            onClosePoll={canModerate ? closePoll : undefined}
          />
        ) : lastClosedPoll ? (
          <LivePollResultsCard
            poll={lastClosedPoll}
            interactive={false}
            closed
            onDismiss={dismissClosedPoll}
          />
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-[#0B0F17]/70 px-3 py-2 text-[11px] text-slate-400">
            <BarChart2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span>
              {mode === 'broadcaster'
                ? 'No live poll running. Launch one in Live Poll Control above.'
                : 'No active poll right now. New polls from the host appear here.'}
            </span>
          </div>
        )}
      </div>

      {/* Q&A Filter & Sort Bar */}
      <div className="border-b border-white/[0.06] bg-[#0E131D]/70 px-3 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setFilter('open')}
            className={`rounded-md px-2 py-1 text-[11px] font-medium tabular-nums transition ${
              filter === 'open'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Open ({openCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('answered')}
            className={`rounded-md px-2 py-1 text-[11px] font-medium tabular-nums transition ${
              filter === 'answered'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Answered ({answeredCount})
          </button>
        </div>

        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value as 'top' | 'newest')}
          aria-label="Sort questions"
          className="rounded-md border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-200 focus:border-indigo-500 focus:outline-none"
        >
          <option value="top">Top voted</option>
          <option value="newest">Newest</option>
        </select>
      </div>

      {/* Scrollable Q&A List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-2">
        {visibleQuestions.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 px-4">
            <HelpCircle className="h-5 w-5 text-slate-600 mx-auto" />
            <p className="text-xs text-slate-400">
              {filter === 'open'
                ? 'No questions submitted yet.'
                : 'No questions have been marked answered yet.'}
            </p>
            {filter === 'open' && mode === 'viewer' && (
              <p className="text-[11px] text-slate-500">
                Submit a question below or upvote others you want the host to answer.
              </p>
            )}
          </div>
        ) : (
          visibleQuestions.map(q => {
            const upvoted = myUpvotedQuestionIds.includes(q.id);
            const mine = isOwnQuestion(q);
            const canDelete = canModerate || (mine && q.status === 'open');

            return (
              <div
                key={q.id}
                className={`rounded-lg border px-2.5 py-2 flex items-start gap-2.5 ${
                  q.pinned
                    ? 'border-amber-400/40 bg-amber-500/[0.08]'
                    : q.status === 'answered'
                    ? 'border-emerald-400/20 bg-emerald-500/[0.04]'
                    : 'border-white/[0.06] bg-[#0B0F17]/80'
                }`}
              >
                {/* Upvote column */}
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => toggleQAUpvote(q.id)}
                  aria-label={upvoted ? 'Remove upvote' : 'Upvote question'}
                  aria-pressed={upvoted}
                  className={`flex flex-col items-center justify-center rounded-md border min-w-[36px] py-1 px-1 transition disabled:opacity-40 shrink-0 ${
                    upvoted
                      ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                      : 'border-white/10 bg-[#111827] text-slate-400 hover:border-indigo-400/35 hover:text-white'
                  }`}
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span className="font-mono text-[10px] font-semibold leading-none tabular-nums">
                    {q.upvotes}
                  </span>
                </button>

                {/* Question body */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {q.anonymous ? (
                        <span className="text-[11px] font-semibold text-slate-300 truncate">
                          Anonymous
                        </span>
                      ) : (
                        <UserAvatarBadge
                          profileId={q.authorProfileId || q.authorId}
                          name={q.authorName}
                          avatarColor={q.authorAvatarColor}
                          size="xs"
                          nameClassName="text-[11px] font-semibold text-indigo-300"
                        />
                      )}
                      {mine && (
                        <span className="text-[10px] text-slate-400 shrink-0">(You)</span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {formatClockTime(q.createdAt)}
                    </span>
                  </div>

                  {q.pinned && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                      <Pin className="h-2.5 w-2.5" />
                      <span>Featured by Host</span>
                    </div>
                  )}

                  {q.status === 'answered' && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      <span>
                        Answered{q.answeredBy ? ` by ${q.answeredBy}` : ''}
                      </span>
                    </div>
                  )}

                  <p className="text-xs text-slate-100 leading-relaxed break-words">{q.text}</p>

                  {(canModerate || canDelete) && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px]">
                      {canModerate && q.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => moderateQAQuestion(q.id, q.pinned ? 'unpin' : 'pin')}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-300"
                        >
                          {q.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                          <span>{q.pinned ? 'Unpin' : 'Feature'}</span>
                        </button>
                      )}
                      {canModerate && (
                        <button
                          type="button"
                          onClick={() =>
                            moderateQAQuestion(q.id, q.status === 'answered' ? 'reopen' : 'answer')
                          }
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-300"
                        >
                          {q.status === 'answered' ? (
                            <>
                              <RotateCcw className="h-3 w-3" />
                              <span>Reopen</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Mark Answered</span>
                            </>
                          )}
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => moderateQAQuestion(q.id, 'delete')}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Viewer / Host Q&A Submission Form */}
      <form
        onSubmit={handleSubmitQuestion}
        className="border-t border-white/[0.08] bg-[#0E131D] p-2.5 space-y-2 shrink-0"
      >
        <textarea
          rows={2}
          value={questionText}
          maxLength={MAX_QUESTION_LENGTH}
          onChange={e => {
            setQuestionText(e.target.value);
            if (formHint) setFormHint(null);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmitQuestion();
            }
          }}
          placeholder="Ask the host a question..."
          className="w-full resize-none rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
        />

        {formHint && <p className="text-[10px] text-amber-300">{formHint}</p>}

        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={e => setAnonymous(e.target.checked)}
              className="accent-indigo-500"
            />
            <span>Ask anonymously</span>
          </label>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`font-mono text-[10px] tabular-nums ${
                questionText.length > MAX_QUESTION_LENGTH - 30 ? 'text-amber-300' : 'text-slate-500'
              }`}
            >
              {questionText.length}/{MAX_QUESTION_LENGTH}
            </span>
            <button
              type="submit"
              disabled={
                !connected ||
                trimmedLength < MIN_QUESTION_LENGTH ||
                (cooldownSec > 0 && !hasCreatorProfile)
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
            >
              <Send className="h-3 w-3" />
              <span>{cooldownSec > 0 && !hasCreatorProfile ? `Wait ${cooldownSec}s` : 'Ask'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
