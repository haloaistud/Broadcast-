import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Link2,
  Loader2,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Reply,
  Send,
  SmilePlus,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { GOOGLE_CHAT_CONSOLE_URL } from '../firebase';
import {
  addReaction,
  createSpace,
  deleteMessage,
  deleteReaction,
  formatSpaceLabel,
  GoogleChatApiError,
  listMessages,
  listSpaceMembers,
  listSpaces,
  sendMessage,
  type GoogleChatMessage,
  type GoogleChatSpace,
} from '../services/googleChat';
import { formatClockTime } from '../utils/format';

const QUICK_REACTIONS = ['👍', '❤️', '🔥', '🎉', '👏', '😂'];
const POLL_INTERVAL_MS = 10_000;

interface GoogleChatPanelProps {
  mode: 'broadcaster' | 'viewer';
}

interface ReplyTarget {
  messageName: string;
  threadName?: string;
  senderName: string;
  preview: string;
}

type PendingAction =
  | {
      kind: 'send';
      spaceName: string;
      spaceLabel: string;
      text: string;
      replyTo: ReplyTarget | null;
    }
  | {
      kind: 'delete';
      messageName: string;
      spaceLabel: string;
      preview: string;
    }
  | {
      kind: 'addReaction';
      messageName: string;
      emoji: string;
      preview: string;
    }
  | {
      kind: 'removeReaction';
      messageName: string;
      emoji: string;
      reactionName: string;
      preview: string;
    }
  | {
      kind: 'createSpace';
      displayName: string;
    };

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

function getMessagePreview(msg: GoogleChatMessage): string {
  const text = (msg.text || '').trim();
  if (text) return text.length > 140 ? `${text.slice(0, 140)}…` : text;
  if (msg.attachment && msg.attachment.length > 0) {
    return `[Attachment: ${msg.attachment[0]?.contentName || 'file'}]`;
  }
  return '[Empty message]';
}

export const GoogleChatPanel: React.FC<GoogleChatPanelProps> = ({ mode }) => {
  const {
    activeChannel,
    activeChannelId,
    hasCreatorProfile,
    googleChatAuthChecking,
    googleChatToken,
    googleChatUserEmail,
    googleChatConnecting,
    googleChatAuthNotice,
    connectGoogleChat,
    disconnectGoogleChat,
    invalidateGoogleChatToken,
    linkChannelGoogleChatSpace,
    notify,
  } = useStudio();

  const [includeAdminScopes, setIncludeAdminScopes] = useState(false);
  const [spaces, setSpaces] = useState<GoogleChatSpace[]>([]);
  const [loadingSpaces, setLoadingSpaces] = useState(false);
  const [selectedSpaceName, setSelectedSpaceName] = useState('');

  const [messages, setMessages] = useState<GoogleChatMessage[]>([]);
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [apiError, setApiError] = useState<GoogleChatApiError | Error | null>(null);
  const [composerText, setComposerText] = useState('');
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [reactionPickerFor, setReactionPickerFor] = useState<string | null>(null);
  const [myReactions, setMyReactions] = useState<Record<string, string>>({});

  const [showCreateSpace, setShowCreateSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const lastAutoLinkedRef = useRef<string | null>(null);
  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const prevMessageCountRef = useRef<number>(0);

  const linkedSpace = activeChannel?.googleChatSpace || null;
  const isBroadcaster = mode === 'broadcaster' && hasCreatorProfile;

  const selectedSpace = useMemo(
    () => spaces.find(s => s.name === selectedSpaceName) || null,
    [spaces, selectedSpaceName]
  );

  const selectedSpaceLabel = useMemo(() => {
    if (selectedSpace) return formatSpaceLabel(selectedSpace);
    if (linkedSpace && linkedSpace.name === selectedSpaceName) return linkedSpace.displayName;
    return selectedSpaceName || 'Google Chat';
  }, [selectedSpace, linkedSpace, selectedSpaceName]);

  const linkedSpaceAccessible = useMemo(
    () => Boolean(linkedSpace && spaces.some(s => s.name === linkedSpace.name)),
    [linkedSpace, spaces]
  );

  const handleChatApiFailure = useCallback(
    (err: unknown) => {
      if (isAbortError(err)) return;
      if (err instanceof GoogleChatApiError) {
        if (err.isUnauthorized) {
          setApiError(null);
          setSpaces([]);
          setMessages([]);
          setSelectedSpaceName('');
          invalidateGoogleChatToken('Your Google Chat session expired. Sign in again to reconnect.');
          return;
        }
        setApiError(err);
        return;
      }
      setApiError(
        err instanceof Error ? err : new Error('Unable to reach Google Chat right now.')
      );
    },
    [invalidateGoogleChatToken]
  );

  const fetchSpaces = useCallback(
    async (signal?: AbortSignal) => {
      if (!googleChatToken) return;
      setLoadingSpaces(true);
      setApiError(null);
      try {
        const fetched = await listSpaces(googleChatToken, signal);
        if (signal?.aborted) return;
        setSpaces(fetched);
        setSelectedSpaceName(prev => {
          if (prev && fetched.some(s => s.name === prev)) return prev;
          if (linkedSpace && fetched.some(s => s.name === linkedSpace.name)) {
            lastAutoLinkedRef.current = linkedSpace.name;
            return linkedSpace.name;
          }
          return fetched[0]?.name || '';
        });
      } catch (err) {
        handleChatApiFailure(err);
      } finally {
        if (!signal?.aborted) setLoadingSpaces(false);
      }
    },
    [googleChatToken, linkedSpace, handleChatApiFailure]
  );

  const fetchMessagesForSpace = useCallback(
    async (
      spaceName: string,
      opts: { silent?: boolean; loadMembers?: boolean; signal?: AbortSignal } = {}
    ) => {
      if (!googleChatToken || !spaceName) return;
      if (!opts.silent) {
        setLoadingMessages(true);
      }
      try {
        const [msgs, members] = await Promise.all([
          listMessages(googleChatToken, spaceName, 50, opts.signal),
          opts.loadMembers
            ? listSpaceMembers(googleChatToken, spaceName, opts.signal)
            : Promise.resolve(null),
        ]);
        if (opts.signal?.aborted) return;
        setMessages(msgs);
        if (members) {
          setMemberNames(members);
        }
        setApiError(null);
      } catch (err) {
        handleChatApiFailure(err);
      } finally {
        if (!opts.signal?.aborted && !opts.silent) {
          setLoadingMessages(false);
        }
      }
    },
    [googleChatToken, handleChatApiFailure]
  );

  // Reset state when disconnected or load spaces when connected
  useEffect(() => {
    if (!googleChatToken) {
      setSpaces([]);
      setSelectedSpaceName('');
      setMessages([]);
      setMemberNames({});
      setApiError(null);
      setReplyTarget(null);
      setReactionPickerFor(null);
      setMyReactions({});
      setShowCreateSpace(false);
      lastAutoLinkedRef.current = null;
      return;
    }
    const controller = new AbortController();
    void fetchSpaces(controller.signal);
    return () => controller.abort();
  }, [googleChatToken, fetchSpaces]);

  // Auto-select linked space when the active channel's linked space changes
  useEffect(() => {
    if (!googleChatToken || !linkedSpace) return;
    if (lastAutoLinkedRef.current === linkedSpace.name) return;
    if (spaces.some(s => s.name === linkedSpace.name)) {
      lastAutoLinkedRef.current = linkedSpace.name;
      setSelectedSpaceName(linkedSpace.name);
      setReplyTarget(null);
    }
  }, [googleChatToken, linkedSpace, spaces]);

  // Load messages + members whenever the selected space changes
  useEffect(() => {
    if (!googleChatToken || !selectedSpaceName) {
      setMessages([]);
      setMemberNames({});
      prevMessageCountRef.current = 0;
      return;
    }
    setMessages([]);
    setMemberNames({});
    setReplyTarget(null);
    setReactionPickerFor(null);
    prevMessageCountRef.current = 0;

    const controller = new AbortController();
    void fetchMessagesForSpace(selectedSpaceName, {
      silent: false,
      loadMembers: true,
      signal: controller.signal,
    });
    return () => controller.abort();
  }, [googleChatToken, selectedSpaceName, fetchMessagesForSpace]);

  // Poll for new messages while connected, space selected, tab visible, and healthy
  useEffect(() => {
    if (!googleChatToken || !selectedSpaceName || apiError) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchMessagesForSpace(selectedSpaceName, {
        silent: true,
        loadMembers: false,
        signal: controller.signal,
      });
    }, POLL_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [googleChatToken, selectedSpaceName, apiError, fetchMessagesForSpace]);

  // Scroll feed to bottom when initial messages load or new messages arrive
  useEffect(() => {
    const el = feedContainerRef.current;
    if (!el) return;
    const wasEmpty = prevMessageCountRef.current === 0 && messages.length > 0;
    const grew = messages.length > prevMessageCountRef.current;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
    if (wasEmpty || (grew && nearBottom)) {
      el.scrollTop = el.scrollHeight;
    }
    prevMessageCountRef.current = messages.length;
  }, [messages]);

  // Allow Escape key to close confirmation modal when idle
  useEffect(() => {
    if (!pendingAction || confirmBusy) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingAction(null);
        setConfirmError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingAction, confirmBusy]);

  const handleManualRefresh = async () => {
    if (!googleChatToken || refreshing) return;
    setRefreshing(true);
    try {
      await fetchSpaces();
      if (selectedSpaceName) {
        await fetchMessagesForSpace(selectedSpaceName, { silent: true, loadMembers: true });
      }
    } finally {
      setRefreshing(false);
    }
  };

  const resolveSenderName = (msg: GoogleChatMessage): string => {
    const direct = msg.sender?.displayName?.trim();
    if (direct) return direct;
    const senderKey = msg.sender?.name || '';
    if (senderKey && memberNames[senderKey]) return memberNames[senderKey];
    if (msg.sender?.type === 'BOT') return 'Chat App';
    if (msg.sender?.isAnonymous) return 'Anonymous';
    return 'Workspace Member';
  };

  const requestSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = composerText.trim();
    if (!clean || !selectedSpaceName) return;
    setConfirmError(null);
    setPendingAction({
      kind: 'send',
      spaceName: selectedSpaceName,
      spaceLabel: selectedSpaceLabel,
      text: clean,
      replyTo: replyTarget,
    });
  };

  const requestCreateSpace = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSpaceName.trim();
    if (!clean) return;
    setConfirmError(null);
    setPendingAction({
      kind: 'createSpace',
      displayName: clean,
    });
  };

  const requestReactionToggle = (msg: GoogleChatMessage, emoji: string) => {
    setReactionPickerFor(null);
    setConfirmError(null);
    const key = `${msg.name}|${emoji}`;
    const existingReactionName = myReactions[key];
    const preview = getMessagePreview(msg);
    if (existingReactionName) {
      setPendingAction({
        kind: 'removeReaction',
        messageName: msg.name,
        emoji,
        reactionName: existingReactionName,
        preview,
      });
    } else {
      setPendingAction({
        kind: 'addReaction',
        messageName: msg.name,
        emoji,
        preview,
      });
    }
  };

  const requestDeleteMessage = (msg: GoogleChatMessage) => {
    setConfirmError(null);
    setPendingAction({
      kind: 'delete',
      messageName: msg.name,
      spaceLabel: selectedSpaceLabel,
      preview: getMessagePreview(msg),
    });
  };

  const executePendingAction = async () => {
    if (!pendingAction || !googleChatToken || confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (pendingAction.kind === 'send') {
        const created = await sendMessage(
          googleChatToken,
          pendingAction.spaceName,
          pendingAction.text,
          pendingAction.replyTo?.threadName
        );
        setComposerText('');
        setReplyTarget(null);
        setMessages(prev => (prev.some(m => m.name === created.name) ? prev : [...prev, created]));
        notify('Message sent to Google Chat.', 'success');
      } else if (pendingAction.kind === 'delete') {
        await deleteMessage(googleChatToken, pendingAction.messageName);
        setMessages(prev => prev.filter(m => m.name !== pendingAction.messageName));
        notify('Message deleted from Google Chat.', 'info');
      } else if (pendingAction.kind === 'addReaction') {
        const created = await addReaction(
          googleChatToken,
          pendingAction.messageName,
          pendingAction.emoji
        );
        if (created?.name) {
          setMyReactions(prev => ({
            ...prev,
            [`${pendingAction.messageName}|${pendingAction.emoji}`]: created.name,
          }));
        }
        if (selectedSpaceName) {
          await fetchMessagesForSpace(selectedSpaceName, { silent: true, loadMembers: false });
        }
        notify(`Added ${pendingAction.emoji} reaction.`, 'success');
      } else if (pendingAction.kind === 'removeReaction') {
        await deleteReaction(googleChatToken, pendingAction.reactionName);
        setMyReactions(prev => {
          const next = { ...prev };
          delete next[`${pendingAction.messageName}|${pendingAction.emoji}`];
          return next;
        });
        if (selectedSpaceName) {
          await fetchMessagesForSpace(selectedSpaceName, { silent: true, loadMembers: false });
        }
        notify(`Removed ${pendingAction.emoji} reaction.`, 'info');
      } else if (pendingAction.kind === 'createSpace') {
        const created = await createSpace(googleChatToken, pendingAction.displayName);
        setNewSpaceName('');
        setShowCreateSpace(false);
        setSpaces(prev => [created, ...prev.filter(s => s.name !== created.name)]);
        setSelectedSpaceName(created.name);
        notify(`Created Google Chat space "${formatSpaceLabel(created)}".`, 'success');
      }
      setPendingAction(null);
    } catch (err) {
      if (err instanceof GoogleChatApiError && err.isUnauthorized) {
        setPendingAction(null);
        handleChatApiFailure(err);
        return;
      }
      if (err instanceof GoogleChatApiError && err.status === 409 && pendingAction.kind === 'addReaction') {
        setConfirmError('You have already added that reaction to this message.');
        if (selectedSpaceName) {
          void fetchMessagesForSpace(selectedSpaceName, { silent: true, loadMembers: false });
        }
      } else {
        setConfirmError(
          err instanceof Error && err.message
            ? err.message
            : 'Google Chat could not complete that request.'
        );
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleToggleLinkChannel = () => {
    if (!isBroadcaster || !activeChannelId) return;
    if (linkedSpace && linkedSpace.name === selectedSpaceName) {
      linkChannelGoogleChatSpace(activeChannelId, null);
      notify('Unlinked Google Chat space from this channel.', 'info');
    } else if (selectedSpaceName) {
      linkChannelGoogleChatSpace(activeChannelId, {
        name: selectedSpaceName,
        displayName: selectedSpaceLabel,
      });
      lastAutoLinkedRef.current = selectedSpaceName;
      notify(`Linked "${selectedSpaceLabel}" to ${activeChannel?.name || 'this channel'}.`, 'success');
    }
  };

  // Auth check spinner
  if (googleChatAuthChecking) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 px-4 py-8 text-xs text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
        <span>Checking Google Chat session…</span>
      </div>
    );
  }

  // Signed-out / connect screen (no mock data)
  if (!googleChatToken) {
    return (
      <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col justify-center">
        <div className="mx-auto w-full max-w-xs space-y-4 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10">
            <MessageSquare className="h-5 w-5 text-emerald-400" />
          </div>

          <div className="space-y-1">
            <h3 className="font-heading text-sm font-bold text-white">Connect Google Chat</h3>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {mode === 'broadcaster'
                ? 'Sign in with your Google Workspace account to browse spaces, send and reply to messages, create rooms, and link a space to this broadcast.'
                : 'Sign in with your Google Workspace account to view and participate in Google Chat spaces right beside the live stream.'}
            </p>
          </div>

          {linkedSpace && (
            <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-left text-[11px] text-emerald-200">
              <div className="font-semibold flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Channel space: {linkedSpace.displayName}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-emerald-200/80">
                Sign in to open this space if you are a member.
              </p>
            </div>
          )}

          <button
            type="button"
            disabled={googleChatConnecting}
            onClick={() => void connectGoogleChat(includeAdminScopes)}
            className="mx-auto inline-flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-[#747775] bg-white px-4 text-xs font-medium text-[#1f1f1f] shadow-sm transition hover:bg-[#f8fafd] hover:shadow disabled:cursor-not-allowed disabled:opacity-60"
          >
            {googleChatConnecting ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#4285F4]" />
            ) : (
              <span className="h-[18px] w-[18px] shrink-0">
                <svg viewBox="0 0 48 48" className="block h-full w-full" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </span>
            )}
            <span>{googleChatConnecting ? 'Connecting…' : 'Sign in with Google'}</span>
          </button>

          {googleChatAuthNotice && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 text-left">
              {googleChatAuthNotice}
            </div>
          )}

          <label className="flex items-center justify-center gap-2 text-[10px] text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeAdminScopes}
              onChange={e => setIncludeAdminScopes(e.target.checked)}
              className="accent-indigo-500"
            />
            <span>Include Workspace Admin permissions</span>
          </label>

          <p className="text-[10px] leading-relaxed text-slate-500">
            Requires a Business or Enterprise Google Workspace account. Consumer{' '}
            <span className="text-slate-400">@gmail.com</span> accounts are not supported by the
            Google Chat API. Access tokens stay in memory for this tab only.
          </p>
        </div>
      </div>
    );
  }

  const isSelectedLinked = Boolean(linkedSpace && linkedSpace.name === selectedSpaceName);
  const typedApiError = apiError instanceof GoogleChatApiError ? apiError : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Space selector & controls toolbar */}
      <div className="border-b border-white/[0.06] bg-[#0E131D] px-3 py-2 space-y-2">
        <div className="flex items-center gap-1.5">
          <select
            value={selectedSpaceName}
            onChange={e => setSelectedSpaceName(e.target.value)}
            disabled={loadingSpaces || spaces.length === 0}
            aria-label="Select Google Chat space"
            className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0B0F17] px-2 py-1.5 text-[11px] text-white focus:border-indigo-500 focus:outline-none disabled:opacity-50"
          >
            {loadingSpaces && spaces.length === 0 ? (
              <option value="">Loading spaces…</option>
            ) : spaces.length === 0 ? (
              <option value="">No spaces available</option>
            ) : (
              spaces.map(sp => (
                <option key={sp.name} value={sp.name}>
                  {formatSpaceLabel(sp)}
                  {linkedSpace?.name === sp.name ? ' (Linked)' : ''}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing || loadingSpaces}
            aria-label="Refresh Google Chat"
            title="Refresh spaces and messages"
            className="rounded-md border border-white/10 bg-[#0B0F17] p-1.5 text-slate-300 hover:text-white disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          {isBroadcaster && (
            <>
              <button
                type="button"
                onClick={() => setShowCreateSpace(prev => !prev)}
                aria-label="Create Google Chat space"
                title="Create new space"
                className={`rounded-md border p-1.5 shrink-0 ${
                  showCreateSpace
                    ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>

              {selectedSpaceName && (
                <button
                  type="button"
                  onClick={handleToggleLinkChannel}
                  aria-label={isSelectedLinked ? 'Unlink space from channel' : 'Link space to channel'}
                  title={isSelectedLinked ? 'Unlink from channel' : 'Link to this channel for viewers'}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold shrink-0 ${
                    isSelectedLinked
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
                  }`}
                >
                  {isSelectedLinked ? <Unlink className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                  <span>{isSelectedLinked ? 'Linked' : 'Link'}</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={disconnectGoogleChat}
            aria-label="Disconnect Google Chat"
            title="Disconnect Google Chat"
            className="rounded-md border border-white/10 bg-[#0B0F17] p-1.5 text-slate-400 hover:text-red-300 shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Account micro-bar */}
        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
          <span className="truncate">{googleChatUserEmail || 'Google Chat connected'}</span>
          <button
            type="button"
            onClick={() => void connectGoogleChat(includeAdminScopes)}
            disabled={googleChatConnecting}
            className="text-indigo-300 hover:text-indigo-200 shrink-0"
          >
            Switch account
          </button>
        </div>

        {/* Inline create space form (broadcaster only) */}
        {isBroadcaster && showCreateSpace && (
          <form onSubmit={requestCreateSpace} className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newSpaceName}
              onChange={e => setNewSpaceName(e.target.value)}
              placeholder="New space name…"
              maxLength={128}
              className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newSpaceName.trim()}
              className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 shrink-0"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreateSpace(false);
                setNewSpaceName('');
              }}
              aria-label="Cancel creating space"
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        )}
      </div>

      {/* Linked space status banner */}
      {linkedSpace && (
        <div className="border-b border-emerald-400/15 bg-emerald-500/[0.07] px-3 py-1.5 flex items-center justify-between gap-2 text-[10px]">
          {isSelectedLinked ? (
            <span className="text-emerald-300 flex items-center gap-1 truncate">
              <Link2 className="h-3 w-3 shrink-0" />
              <span className="truncate">
                Synced with {activeChannel?.name || 'this channel'}
              </span>
            </span>
          ) : linkedSpaceAccessible ? (
            <>
              <span className="text-emerald-200 truncate">
                Host linked: <strong>{linkedSpace.displayName}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  lastAutoLinkedRef.current = linkedSpace.name;
                  setSelectedSpaceName(linkedSpace.name);
                }}
                className="rounded bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-200 hover:bg-emerald-500/30 shrink-0"
              >
                Open
              </button>
            </>
          ) : !loadingSpaces ? (
            <span className="text-amber-200 leading-snug">
              Channel linked to <strong>{linkedSpace.displayName}</strong>, which is not in your
              Google Chat list. Ask the host to add you, or browse your spaces above.
            </span>
          ) : null}
        </div>
      )}

      {/* Message feed / loading / error / empty states */}
      <div ref={feedContainerRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-2">
        {apiError && (
          <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-3 space-y-2 text-[11px] text-red-100">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-red-300 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-red-200">
                  {typedApiError?.isAppNotConfigured
                    ? 'Google Chat App Setup Required'
                    : typedApiError?.isWorkspaceRequired
                    ? 'Google Workspace Account Required'
                    : 'Google Chat Request Failed'}
                </p>
                <p className="leading-relaxed break-words text-red-100/90">
                  {typedApiError ? typedApiError.rawMessage : apiError.message}
                </p>
              </div>
            </div>

            {typedApiError?.isAppNotConfigured && (
              <div className="pl-6 space-y-1.5">
                <p className="text-[10px] text-red-100/80 leading-relaxed">
                  Complete the one-time setup (App name, Avatar URL, and Description) on the Google
                  Chat API Configuration page in Google Cloud Console, then retry.
                </p>
                <a
                  href={GOOGLE_CHAT_CONSOLE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-300/35 bg-red-500/20 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-red-500/30"
                >
                  <span>Open Google Chat API Configuration</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {typedApiError?.isWorkspaceRequired && (
              <p className="pl-6 text-[10px] text-red-100/80 leading-relaxed">
                Google Chat requires a Business or Enterprise Google Workspace account. Consumer{' '}
                @gmail.com accounts cannot call the Google Chat API.
              </p>
            )}

            <div className="pl-6 flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#0B0F17] px-2.5 py-1 text-[10px] font-medium text-white hover:bg-white/10"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => void connectGoogleChat(includeAdminScopes)}
                className="rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white hover:bg-white/15"
              >
                Switch Google Account
              </button>
            </div>
          </div>
        )}

        {(loadingSpaces || (loadingMessages && messages.length === 0)) && !apiError && (
          <div className="space-y-2.5 py-1" aria-label="Loading Google Chat messages">
            {[0, 1, 2, 3].map(idx => (
              <div
                key={idx}
                className="rounded-lg border border-white/[0.05] bg-[#0B0F17]/70 p-2.5 space-y-2 animate-pulse"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="h-2.5 w-24 rounded bg-white/10" />
                  <div className="h-2 w-10 rounded bg-white/10" />
                </div>
                <div className="h-2.5 w-5/6 rounded bg-white/[0.07]" />
              </div>
            ))}
          </div>
        )}

        {!loadingSpaces && spaces.length === 0 && !apiError && (
          <div className="py-10 text-center text-xs text-slate-400 space-y-1">
            <p>No Google Chat spaces found for this account.</p>
            {isBroadcaster && (
              <p className="text-[11px] text-slate-500">
                Use the <strong className="text-slate-300">+</strong> button above to create a new
                space.
              </p>
            )}
          </div>
        )}

        {selectedSpaceName && !loadingMessages && messages.length === 0 && !apiError && (
          <div className="py-10 text-center text-xs text-slate-500">
            No messages in {selectedSpaceLabel} yet. Send the first message below.
          </div>
        )}

        {messages.map(msg => {
          const senderName = resolveSenderName(msg);
          const reactions = msg.emojiReactionSummaries || [];
          const hasText = Boolean(msg.text && msg.text.trim());
          return (
            <div
              key={msg.name}
              className="group rounded-lg border border-white/[0.05] bg-[#0B0F17]/80 px-2.5 py-2 space-y-1"
            >
              {msg.threadReply && (
                <div className="text-[10px] text-indigo-300/80 flex items-center gap-1">
                  <Reply className="h-2.5 w-2.5" />
                  <span>Thread reply</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-emerald-300 truncate">
                  {senderName}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {msg.createTime && (
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {formatClockTime(msg.createTime)}
                    </span>
                  )}
                  <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() =>
                        setReplyTarget({
                          messageName: msg.name,
                          threadName: msg.thread?.name,
                          senderName,
                          preview: getMessagePreview(msg),
                        })
                      }
                      aria-label="Reply in thread"
                      title="Reply in thread"
                      className="p-0.5 text-slate-400 hover:text-white"
                    >
                      <Reply className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReactionPickerFor(prev => (prev === msg.name ? null : msg.name))
                      }
                      aria-label="Add reaction"
                      title="Add reaction"
                      className="p-0.5 text-slate-400 hover:text-amber-300"
                    >
                      <SmilePlus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteMessage(msg)}
                      aria-label="Delete message"
                      title="Delete message"
                      className="p-0.5 text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-200 leading-relaxed break-words whitespace-pre-wrap">
                {hasText
                  ? msg.text
                  : msg.attachment && msg.attachment.length > 0
                  ? `[Attachment: ${msg.attachment[0]?.contentName || 'file'}]`
                  : ''}
              </p>

              {reactionPickerFor === msg.name && (
                <div className="flex flex-wrap items-center gap-1 pt-1">
                  {QUICK_REACTIONS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => requestReactionToggle(msg, emoji)}
                      className="rounded border border-white/10 bg-[#161E2E] px-1.5 py-0.5 text-xs hover:border-indigo-400/50"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {reactions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {reactions.map((summary, idx) => {
                    const unicode = summary.emoji?.unicode;
                    if (!unicode) return null;
                    const mine = Boolean(myReactions[`${msg.name}|${unicode}`]);
                    return (
                      <button
                        key={`${unicode}-${idx}`}
                        type="button"
                        onClick={() => requestReactionToggle(msg, unicode)}
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] tabular-nums transition ${
                          mine
                            ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-100'
                            : 'border-white/10 bg-[#161E2E] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span>{unicode}</span>
                        <span>{summary.reactionCount ?? 1}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Composer */}
      <div className="border-t border-white/[0.08] bg-[#0E131D] p-2.5 space-y-1.5">
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 rounded bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-200">
            <span className="truncate">
              Replying to <strong>{replyTarget.senderName}</strong>: {replyTarget.preview}
            </span>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="text-indigo-300 hover:text-white shrink-0"
            >
              Cancel
            </button>
          </div>
        )}

        <form onSubmit={requestSendMessage} className="flex gap-1.5">
          <input
            type="text"
            value={composerText}
            onChange={e => setComposerText(e.target.value)}
            disabled={!selectedSpaceName || Boolean(typedApiError?.isAppNotConfigured)}
            placeholder={
              selectedSpaceName ? `Message ${selectedSpaceLabel}…` : 'Select a space to message…'
            }
            maxLength={4096}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={
              !selectedSpaceName ||
              !composerText.trim() ||
              Boolean(typedApiError?.isAppNotConfigured)
            }
            aria-label="Send Google Chat message"
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* Explicit Confirmation Modal for all mutating Google Chat actions */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gchat-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#111827] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h4 id="gchat-confirm-title" className="font-heading text-sm font-bold text-white">
                {pendingAction.kind === 'send' && 'Send message to Google Chat?'}
                {pendingAction.kind === 'delete' && 'Delete Google Chat message?'}
                {pendingAction.kind === 'addReaction' && 'Add reaction in Google Chat?'}
                {pendingAction.kind === 'removeReaction' && 'Remove reaction in Google Chat?'}
                {pendingAction.kind === 'createSpace' && 'Create new Google Chat space?'}
              </h4>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => {
                  setPendingAction(null);
                  setConfirmError(null);
                }}
                aria-label="Close confirmation dialog"
                className="text-slate-400 hover:text-white disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              {pendingAction.kind === 'send' && (
                <>
                  <p>
                    This will post a message as{' '}
                    <span className="font-semibold text-white">
                      {googleChatUserEmail || 'your Google account'}
                    </span>{' '}
                    in <span className="font-semibold text-white">{pendingAction.spaceLabel}</span>
                    {pendingAction.replyTo ? ` (replying to ${pendingAction.replyTo.senderName})` : ''}.
                  </p>
                  <div className="max-h-32 overflow-y-auto rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-slate-100 whitespace-pre-wrap break-words">
                    {pendingAction.text}
                  </div>
                </>
              )}

              {pendingAction.kind === 'delete' && (
                <>
                  <p>
                    Permanently delete this message from{' '}
                    <span className="font-semibold text-white">{pendingAction.spaceLabel}</span>?
                    This cannot be undone.
                  </p>
                  <div className="max-h-32 overflow-y-auto rounded-lg border border-red-400/20 bg-red-500/10 p-2.5 text-red-100 break-words">
                    {pendingAction.preview}
                  </div>
                </>
              )}

              {pendingAction.kind === 'addReaction' && (
                <>
                  <p>
                    Add <span className="text-base">{pendingAction.emoji}</span> to this message in
                    Google Chat?
                  </p>
                  <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-slate-200 break-words">
                    {pendingAction.preview}
                  </div>
                </>
              )}

              {pendingAction.kind === 'removeReaction' && (
                <>
                  <p>
                    Remove your <span className="text-base">{pendingAction.emoji}</span> reaction
                    from this message?
                  </p>
                  <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-slate-200 break-words">
                    {pendingAction.preview}
                  </div>
                </>
              )}

              {pendingAction.kind === 'createSpace' && (
                <p>
                  Create a new Google Chat space named{' '}
                  <span className="font-semibold text-white">{pendingAction.displayName}</span> in
                  your Google Workspace account?
                </p>
              )}
            </div>

            {confirmError && (
              <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
                {confirmError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => {
                  setPendingAction(null);
                  setConfirmError(null);
                }}
                className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executePendingAction()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${
                  pendingAction.kind === 'delete'
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-indigo-600 hover:bg-indigo-500'
                }`}
              >
                {confirmBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {pendingAction.kind === 'send' && 'Confirm Send'}
                  {pendingAction.kind === 'delete' && 'Confirm Delete'}
                  {pendingAction.kind === 'addReaction' && 'Confirm Reaction'}
                  {pendingAction.kind === 'removeReaction' && 'Remove Reaction'}
                  {pendingAction.kind === 'createSpace' && 'Create Space'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
