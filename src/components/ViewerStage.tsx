import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Headphones,
  Maximize,
  Mic,
  MicOff,
  Minimize,
  Pause,
  PictureInPicture2,
  Pin,
  PinOff,
  Play,
  Radio,
  RefreshCw,
  Reply,
  Send,
  Share2,
  Tv,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { UserAvatarBadge } from './UserAvatarBadge';
import {
  CompactSidebarPollBanner,
  HighlightedQABanner,
} from './PollAndQAWidget';

const PollAndQAWidget = lazy(() =>
  import('./PollAndQAWidget').then(m => ({ default: m.PollAndQAWidget }))
);
const PodcastChannelsSection = lazy(() =>
  import('./PodcastChannelsSection').then(m => ({ default: m.PodcastChannelsSection }))
);
import {
  FALLBACK_COVER_DATA_URI,
  formatClockTime,
  formatDuration,
  formatShortMinutes,
  getInitials,
} from '../utils/format';

const REACTION_EMOJIS = ['👏', '🔥', '❤️', '🎉', '🎙️'];
const QUICK_CHAT_SNIPPETS = ['Great audio quality!', 'Love this topic', 'Hello from the stream!'];

const GuestVideoCard: React.FC<{
  socketId: string;
  profileId: string;
  avatarColor: string;
  username: string;
  mode: 'video' | 'audio';
  muted: boolean;
  isSelf: boolean;
  stream?: MediaStream;
}> = ({ profileId, avatarColor, username, mode, muted, isSelf, stream }) => {
  const { openUserProfile } = useStudio();
  const vidRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (vidRef.current && vidRef.current.srcObject !== (stream || null)) {
      vidRef.current.srcObject = stream || null;
      if (stream) {
        vidRef.current.play().catch(() => {});
      }
    }
    if (audioRef.current && audioRef.current.srcObject !== (stream || null)) {
      audioRef.current.srcObject = stream || null;
      if (stream && !isSelf) {
        audioRef.current.play().catch(() => {});
      }
    }
  }, [stream, isSelf, mode]);

  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#0B0F17] p-2.5 flex items-center gap-3">
      {!isSelf && mode === 'audio' && stream && (
        <audio ref={audioRef} autoPlay playsInline className="sr-only" />
      )}
      {mode === 'video' && stream ? (
        <video
          ref={vidRef}
          autoPlay
          playsInline
          muted={isSelf || muted}
          className="h-12 w-16 rounded-md object-cover bg-black shrink-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => openUserProfile(profileId, { displayName: username, avatarColor })}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
          style={{ backgroundColor: avatarColor || '#6366f1' }}
        >
          {getInitials(username)}
        </button>
      )}
      <div className="min-w-0 flex-1">
        <UserAvatarBadge
          profileId={profileId}
          name={username}
          avatarColor={avatarColor}
          showAvatar={false}
          nameClassName="text-xs font-semibold text-white hover:text-indigo-300"
        />
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          {mode === 'video' ? <Video className="h-3 w-3 text-indigo-400" /> : <Mic className="h-3 w-3 text-amber-400" />}
          <span>{mode === 'video' ? 'Video Guest' : 'Audio Guest'}</span>
          {muted && <span className="text-red-400">· Muted</span>}
        </div>
      </div>
    </div>
  );
};

export const ViewerStage: React.FC = () => {
  const {
    channels,
    activeChannel,
    activeChannelId,
    joinChannel,
    viewerSubTab,
    setViewerSubTab,
    preferredMediaChannel,
    setPreferredMediaChannel,
    effectiveStageStream,
    isSelfBroadcastingActiveChannel,
    reconnectViewerStream,
    streamDiagnostics,
    viewerAudioLevel,
    setViewerAudioLevel,
    stageMuted,
    setStageMuted,
    rttMs,
    messages,
    typingUser,
    floatingReactions,
    sendChatMessage,
    emitTyping,
    pinMessage,
    sendReaction,
    qaQuestions,
    guestJoined,
    guestMode,
    guestMuted,
    guestStreams,
    localGuestStream,
    joinAsGuest,
    leaveGuestMode,
    toggleGuestMute,
    socketId,
    hasCreatorProfile,
    openUserProfile,
    openInviteModal,
    participants,
    episodes,
    togglePodcastPlayback,
    isPodcastPlaying,
    activePlayingAudioUrl,
    podcastPositionSec,
    podcastDurationOverrideSec,
    seekPodcast,
    setPodcastVolume,
    playExternalAudio,
    clearCuedAudioFromChannel,
    lastFiredStinger,
    moderationState,
    reportUxFriction,
    notify,
  } = useStudio();

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [chatTab, setChatTab] = useState<'room' | 'engage'>('room');
  const [replyTo, setReplyTo] = useState<{ username: string; text: string } | null>(null);
  const [streamElapsedSec, setStreamElapsedSec] = useState(0);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const reconnectClicksRef = useRef<number[]>([]);

  const effectiveMuted = stageMuted || isSelfBroadcastingActiveChannel;
  const hasVisibleVideo = Boolean(
    effectiveStageStream &&
      preferredMediaChannel === 'video' &&
      effectiveStageStream.getVideoTracks().some(t => t.readyState === 'live')
  );
  const openQACount = useMemo(
    () => qaQuestions.filter(q => q.status !== 'answered').length,
    [qaQuestions]
  );
  const engageBadgeCount = openQACount + (activeChannel?.activePoll ? 1 : 0);

  // Sync WebRTC stream onto persistent <video> element without re-triggering on slider ticks
  useEffect(() => {
    const el = stageVideoRef.current;
    if (!el) return;
    if (el.srcObject !== (effectiveStageStream || null)) {
      el.srcObject = effectiveStageStream || null;
    }
    el.volume = Math.min(1, Math.max(0, viewerAudioLevel / 100));
    el.muted = effectiveMuted;
    if (effectiveStageStream && el.paused) {
      el.play().catch(() => {
        if (!el.muted) {
          el.muted = true;
          setStageMuted(true);
          el.play().catch(() => {});
        }
      });
    }
  }, [effectiveStageStream, viewerAudioLevel, preferredMediaChannel, effectiveMuted, setStageMuted]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (
      typeof document !== 'undefined' &&
      document.pictureInPictureElement &&
      document.pictureInPictureElement === stageVideoRef.current &&
      !hasVisibleVideo
    ) {
      document.exitPictureInPicture().catch(() => {});
    }
  }, [hasVisibleVideo]);

  const toggleStageFullscreen = async () => {
    const container = stageContainerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      notify('Fullscreen mode is blocked by the current viewport.', 'info');
    }
  };

  const togglePictureInPicture = async () => {
    const vid = stageVideoRef.current;
    if (!vid || !hasVisibleVideo) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await vid.requestPictureInPicture();
      } else {
        notify('Picture-in-Picture is not supported in this browser.', 'info');
      }
    } catch {
      notify('Unable to enter Picture-in-Picture right now.', 'info');
    }
  };

  // Elapsed live broadcast timer
  useEffect(() => {
    if (!activeChannel?.isLive || !activeChannel.startTime) {
      setStreamElapsedSec(0);
      return;
    }
    const updateElapsed = () => {
      setStreamElapsedSec(Math.max(0, Math.floor((Date.now() - (activeChannel.startTime || Date.now())) / 1000)));
    };
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(timer);
  }, [activeChannel?.isLive, activeChannel?.startTime]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const muteRemainingSec =
    moderationState?.mutedUntil && moderationState.mutedUntil > nowMs
      ? Math.max(1, Math.ceil((moderationState.mutedUntil - nowMs) / 1000))
      : 0;
  const slowModeRemainingSec =
    moderationState &&
    moderationState.slowModeSec > 0 &&
    moderationState.slowModeUntil &&
    moderationState.slowModeUntil > nowMs &&
    moderationState.lastSentAt
      ? Math.max(
          0,
          Math.ceil(
            (moderationState.lastSentAt + moderationState.slowModeSec * 1000 - nowMs) / 1000
          )
        )
      : 0;

  useEffect(() => {
    if (moderationState) {
      setNowMs(Date.now());
    }
  }, [moderationState]);

  useEffect(() => {
    if (muteRemainingSec === 0 && slowModeRemainingSec === 0) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [muteRemainingSec, slowModeRemainingSec, moderationState?.mutedUntil, moderationState?.lastSentAt]);

  const handleReconnectClick = () => {
    const now = Date.now();
    reconnectClicksRef.current = [...reconnectClicksRef.current.filter(t => now - t < 6000), now];
    if (reconnectClicksRef.current.length >= 3) {
      reconnectClicksRef.current = [];
      reportUxFriction({
        screen: 'stage',
        intent: 'reconnect_stream',
        dropOffStep: 'repeated_reconnect_clicks',
        resolution: 'inline_tip_shown',
        triggerType: 'rage_click',
      });
    }
    reconnectViewerStream();
  };

  const otherChannels = useMemo(
    () => channels.filter(c => c.id !== activeChannelId),
    [channels, activeChannelId]
  );

  const featuredPodcasts = useMemo(() => episodes.slice(0, 3), [episodes]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendChatMessage(chatInput, replyTo);
    setChatInput('');
    setReplyTo(null);
    emitTyping(false);
  };

  return (
    <div className="space-y-5">
      {/* Compact Workspace Sub-Nav & Video / Audio Channel Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#111827] p-1">
          <button
            type="button"
            onClick={() => setViewerSubTab('stage')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              viewerSubTab === 'stage' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Stage & Chat
          </button>
          <button
            type="button"
            onClick={() => setViewerSubTab('multiview')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              viewerSubTab === 'multiview' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            All Channels ({channels.length})
          </button>
          <button
            type="button"
            onClick={() => setViewerSubTab('podcasts')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              viewerSubTab === 'podcasts' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Podcasts ({episodes.length})
          </button>
        </div>

        {/* Dedicated 2-Channel Mode Selector: Video Channel vs Audio Channel */}
        <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#111827] p-1">
          <button
            type="button"
            onClick={() => setPreferredMediaChannel('video')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              preferredMediaChannel === 'video'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Tv className="h-3.5 w-3.5 text-indigo-400" />
            Video Channel
          </button>
          <button
            type="button"
            onClick={() => setPreferredMediaChannel('audio')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              preferredMediaChannel === 'audio'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Headphones className="h-3.5 w-3.5 text-amber-400" />
            Audio Channel
            {activeChannel?.cuedAudio && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse"
                aria-label="Audio broadcast cued"
              />
            )}
          </button>
        </div>
      </div>

      {/* Minimized strip for additional real dynamic channels ONLY when >1 channel exists */}
      {otherChannels.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
            Other Channels:
          </span>
          {otherChannels.map(ch => (
            <button
              key={ch.id}
              type="button"
              onClick={() => joinChannel(ch.id)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 py-1 text-xs text-slate-300 hover:border-indigo-400/40 hover:text-white whitespace-nowrap shrink-0"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  ch.isLive ? 'bg-red-500 animate-pulse' : 'bg-slate-500'
                }`}
              />
              <span>{ch.name}</span>
              <span className="text-[11px] text-slate-500 tabular-nums">{ch.viewerCount}</span>
            </button>
          ))}
        </div>
      )}

      {/* Main Stage + Live Chat 12-Col Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Media Stage, Controls, Guests, Quick Podcasts */}
        <div className="xl:col-span-8 space-y-4">
          {/* Primary Video / Audio Channel Viewport */}
          <div
            ref={stageContainerRef}
            className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#080B12] shadow-xl"
          >
            <div className="relative aspect-video w-full flex items-center justify-center bg-[#080B12]">
              <video
                ref={stageVideoRef}
                autoPlay
                playsInline
                muted={effectiveMuted}
                className={
                  hasVisibleVideo
                    ? 'h-full w-full object-cover'
                    : 'sr-only'
                }
              />

              {!hasVisibleVideo ? (
                activeChannel?.cuedAudio && (preferredMediaChannel === 'audio' || !activeChannel.isLive) ? (
                  (() => {
                    const cued = activeChannel.cuedAudio!;
                    const isCuedPlaying =
                      isPodcastPlaying && activePlayingAudioUrl === cued.audioUrl;
                    const durationSec = Math.max(
                      1,
                      podcastDurationOverrideSec && activePlayingAudioUrl === cued.audioUrl
                        ? podcastDurationOverrideSec
                        : cued.durationSeconds || 1
                    );
                    const currentSec =
                      activePlayingAudioUrl === cued.audioUrl
                        ? Math.min(durationSec, Math.max(0, podcastPositionSec))
                        : 0;

                    return (
                      <div className="flex w-full max-w-2xl flex-col gap-4 px-5 py-6 sm:flex-row sm:items-center sm:px-8">
                        <div className="relative mx-auto shrink-0 sm:mx-0">
                          <img
                            src={cued.coverUrl || FALLBACK_COVER_DATA_URI}
                            alt={`${cued.showName} artwork`}
                            referrerPolicy="no-referrer"
                            onError={e => {
                              e.currentTarget.src = FALLBACK_COVER_DATA_URI;
                            }}
                            className={`h-24 w-24 rounded-xl border object-cover sm:h-28 sm:w-28 ${
                              isCuedPlaying
                                ? 'border-amber-400/70 shadow-[0_0_24px_rgba(245,158,11,0.28)]'
                                : 'border-white/10'
                            }`}
                          />
                          {isCuedPlaying && (
                            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded border border-amber-400/40 bg-[#0B0F17] px-1.5 py-px font-mono text-[9px] font-semibold text-amber-300">
                              ON AIR
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
                          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                            <span className="inline-flex items-center gap-1.5 rounded border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              <Radio className="h-3 w-3" />
                              {isCuedPlaying ? 'AUDIO BROADCAST LIVE' : 'CUED AUDIO BROADCAST'}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {cued.showName} · Cued by {cued.cuedBy}
                            </span>
                          </div>

                          <h2 className="font-heading text-base font-bold text-white line-clamp-2 sm:text-lg">
                            {cued.title}
                          </h2>

                          {/* Progress / Seek Bar */}
                          <div className="space-y-1">
                            <input
                              type="range"
                              min={0}
                              max={durationSec}
                              value={currentSec}
                              onChange={e => {
                                if (activePlayingAudioUrl === cued.audioUrl) {
                                  seekPodcast(Number(e.target.value));
                                }
                              }}
                              aria-label="Cued audio broadcast position"
                              className="w-full accent-amber-400"
                            />
                            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                              <span>{formatDuration(currentSec)}</span>
                              <span>{cued.durationSeconds > 0 ? formatDuration(durationSec) : 'LIVE'}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                            <button
                              type="button"
                              onClick={() => {
                                setPreferredMediaChannel('audio');
                                playExternalAudio({
                                  id: cued.id,
                                  title: cued.title,
                                  showName: cued.showName,
                                  audioUrl: cued.audioUrl,
                                  coverUrl: cued.coverUrl,
                                  durationSeconds: cued.durationSeconds,
                                });
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                                isCuedPlaying
                                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                  : 'bg-white text-slate-950 hover:bg-slate-200'
                              }`}
                            >
                              {isCuedPlaying ? (
                                <>
                                  <Pause className="h-3.5 w-3.5" />
                                  Pause Broadcast
                                </>
                              ) : (
                                <>
                                  <Play className="h-3.5 w-3.5" />
                                  Play Audio Broadcast
                                </>
                              )}
                            </button>

                            {hasCreatorProfile && (
                              <button
                                type="button"
                                onClick={() => clearCuedAudioFromChannel(activeChannel.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs text-slate-300 hover:border-red-400/40 hover:text-red-300"
                              >
                                <X className="h-3.5 w-3.5" />
                                Clear Cue
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="flex flex-col items-center justify-center px-6 text-center max-w-md">
                    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-[#111827]">
                      {preferredMediaChannel === 'audio' ? (
                        <Headphones className="h-6 w-6 text-amber-400" />
                      ) : (
                        <Radio className={`h-6 w-6 ${activeChannel?.isLive ? 'text-red-400' : 'text-indigo-400'}`} />
                      )}
                    </div>
                    <h2 className="font-heading text-lg font-bold text-white">
                      {activeChannel?.isLive
                        ? preferredMediaChannel === 'audio'
                          ? 'Audio Channel Focus Active'
                          : 'Connecting Video Feed...'
                        : `${activeChannel?.name || 'Main Channel'} Ready`}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {activeChannel?.isLive
                        ? `${activeChannel.hostName || 'Broadcaster'} is live now (${streamDiagnostics.viewerPeerState}). Use the volume slider below or click Reconnect Feed if video is delayed.`
                        : 'No live broadcast is active on this channel yet. Open Broadcaster Studio to go live, or cue a podcast channel below onto the Audio Channel.'}
                    </p>
                    {activeChannel?.isLive && activeChannel.broadcasterId && !isSelfBroadcastingActiveChannel && (
                      <button
                        type="button"
                        onClick={handleReconnectClick}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reconnect Video Feed
                      </button>
                    )}
                  </div>
                )
              ) : null}

              {/* Top Overlay Scrim */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/75 to-transparent" />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {activeChannel?.isLive ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-red-600/95 px-2 py-0.5 text-[11px] font-bold text-white">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      LIVE
                    </span>
                  ) : activeChannel?.cuedAudio ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/90 px-2 py-0.5 text-[11px] font-bold text-slate-950">
                      <span
                        className={`h-1.5 w-1.5 rounded-full bg-slate-950 ${
                          isPodcastPlaying &&
                          activePlayingAudioUrl === activeChannel.cuedAudio.audioUrl
                            ? 'animate-pulse'
                            : ''
                        }`}
                      />
                      {isPodcastPlaying &&
                      activePlayingAudioUrl === activeChannel.cuedAudio.audioUrl
                        ? 'ON AIR'
                        : 'CUED'}
                    </span>
                  ) : (
                    <span className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                      STANDBY
                    </span>
                  )}
                  <span className="truncate text-xs font-medium text-white">
                    {activeChannel?.scene || 'Video Channel: Main Cam'}
                  </span>
                  {isSelfBroadcastingActiveChannel && (
                    <span className="rounded bg-indigo-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Your Broadcast
                    </span>
                  )}
                  {lastFiredStinger && (
                    <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/90 px-2 py-0.5 text-[10px] font-bold text-slate-950 animate-pulse shrink-0">
                      <Radio className="h-3 w-3" />
                      SFX: {lastFiredStinger.label}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-200 tabular-nums shrink-0">
                  {activeChannel?.isLive && <span>{formatDuration(streamElapsedSec)}</span>}
                  {rttMs !== null && <span className="text-emerald-400">{rttMs} ms</span>}
                  <span className="inline-flex items-center gap-1 rounded-md bg-black/55 px-2 py-0.5">
                    <Users className="h-3 w-3" />
                    {activeChannel?.viewerCount || 0}
                  </span>
                </div>
              </div>

              {/* Lower Third Banner */}
              {activeChannel?.lowerThird?.enabled && activeChannel.lowerThird.text && (
                <div className="absolute bottom-14 left-4 right-4 max-w-lg rounded-lg border border-white/15 bg-black/75 px-3.5 py-2 backdrop-blur-md">
                  <div className="text-[10px] font-semibold text-amber-400">
                    On Air
                  </div>
                  <div className="text-xs font-semibold text-white truncate">
                    {activeChannel.lowerThird.text}
                  </div>
                </div>
              )}

              {/* Floating Reactions */}
              <div className="pointer-events-none absolute inset-x-0 bottom-12 h-32 overflow-hidden">
                {floatingReactions.map(r => (
                  <span
                    key={r.id}
                    style={{ left: `${r.offsetPct}%` }}
                    className="absolute bottom-0 text-xl animate-bounce opacity-90"
                  >
                    {r.emoji}
                  </span>
                ))}
              </div>

              {/* Unmute overlay button when live stream is playing muted */}
              {effectiveStageStream && stageMuted && !isSelfBroadcastingActiveChannel && (
                <button
                  type="button"
                  onClick={() => setStageMuted(false)}
                  className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/95 px-3 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-indigo-500"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  Unmute Stream Audio
                </button>
              )}
            </div>

            {/* Channel Info + Audio Gain + Reactions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#111827] px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-heading text-base font-bold text-white truncate">
                    {activeChannel?.name || 'Main Channel'}
                  </h1>
                  <span className="text-xs text-slate-400">· {activeChannel?.topic || 'General'}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                  <span>Host:</span>
                  {activeChannel?.hostName ? (
                    <button
                      type="button"
                      onClick={() =>
                        activeChannel.hostProfileId &&
                        openUserProfile(activeChannel.hostProfileId, {
                          displayName: activeChannel.hostName,
                          role: 'broadcaster',
                          activeChannelId: activeChannel.id,
                          activeChannelName: activeChannel.name,
                        })
                      }
                      className="font-medium text-indigo-300 hover:underline"
                    >
                      {activeChannel.hostName}
                    </button>
                  ) : (
                    <span className="text-slate-500">Unclaimed standby</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Audio Channel Gain Slider */}
                <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0B0F17] px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={() => setStageMuted(!stageMuted)}
                    aria-label={stageMuted ? 'Unmute audio channel' : 'Mute audio channel'}
                    className="text-slate-300 hover:text-white"
                  >
                    {stageMuted ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5 text-amber-400" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={viewerAudioLevel}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setViewerAudioLevel(val);
                      setPodcastVolume(val);
                      if (val > 0 && stageMuted) setStageMuted(false);
                    }}
                    aria-label="Audio channel volume"
                    className="w-20 accent-indigo-500"
                  />
                </div>

                {/* Reaction Buttons */}
                <div className="flex items-center gap-1">
                  {REACTION_EMOJIS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => sendReaction(emoji)}
                      className="rounded-lg border border-white/[0.08] bg-[#0B0F17] px-2 py-1 text-sm hover:border-indigo-400/40 hover:bg-white/[0.05] transition"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                {hasVisibleVideo && (
                  <>
                    <button
                      type="button"
                      onClick={togglePictureInPicture}
                      aria-label="Toggle Picture in Picture"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                    >
                      <PictureInPicture2 className="h-3.5 w-3.5" />
                      PiP
                    </button>
                    <button
                      type="button"
                      onClick={toggleStageFullscreen}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                    >
                      {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowDiagnostics(!showDiagnostics)}
                  aria-label="Toggle stream diagnostics"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    showDiagnostics
                      ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Stream Info
                </button>

                <button
                  type="button"
                  onClick={() => openInviteModal(activeChannelId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Invite
                </button>
              </div>
            </div>

            {/* Stream Diagnostics Bar */}
            {showDiagnostics && (
              <div className="border-t border-white/[0.06] bg-[#0B0F17] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
                <div className="flex flex-wrap items-center gap-3">
                  <span>Peer: <strong className="text-white">{streamDiagnostics.viewerPeerState}</strong></span>
                  <span>ICE: <strong className="text-white">{streamDiagnostics.viewerIceState}</strong></span>
                  <span>Tracks: <strong className="text-indigo-300">{streamDiagnostics.remoteVideoTracks}V</strong> / <strong className="text-amber-300">{streamDiagnostics.remoteAudioTracks}A</strong></span>
                  {streamDiagnostics.resolution && (
                    <span>Res: <strong className="text-white">{streamDiagnostics.resolution}</strong></span>
                  )}
                  {streamDiagnostics.fps !== null && (
                    <span>FPS: <strong className="text-emerald-300">{streamDiagnostics.fps}</strong></span>
                  )}
                  {streamDiagnostics.bitrateKbps !== null && (
                    <span>Bitrate: <strong className="text-emerald-300">{streamDiagnostics.bitrateKbps} kbps</strong></span>
                  )}
                  {streamDiagnostics.lastError && (
                    <span className="text-red-400 font-sans">{streamDiagnostics.lastError}</span>
                  )}
                </div>
                {activeChannel?.isLive && activeChannel.broadcasterId && !isSelfBroadcastingActiveChannel && (
                  <button
                    type="button"
                    onClick={reconnectViewerStream}
                    className="inline-flex items-center gap-1 rounded border border-indigo-400/30 bg-indigo-500/15 px-2 py-1 font-sans text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reconnect Feed
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Concise Component Instructions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-white/[0.07] bg-[#111827]/70 p-3">
              <div className="font-semibold text-white">Video Channel</div>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Watch live WebRTC camera or screen feeds with low-latency RTT telemetry.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#111827]/70 p-3">
              <div className="font-semibold text-white">Audio Channel</div>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Focus on crystal-clear host audio, cued podcast replays, or audio guest co-hosting.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#111827]/70 p-3">
              <div className="font-semibold text-white">Member Profiles</div>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Click any participant name in Chat, Room Roster, or Guest Stage to open their public profile.
              </p>
            </div>
          </div>

          {/* Guest Co-Host Panel */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-sm font-bold text-white">Guest Co-Host Stage</h3>
                <p className="text-xs text-slate-400">
                  Step on stage with your microphone or camera feed to join the live conversation.
                </p>
              </div>
              {!guestJoined ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => joinAsGuest('audio')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/40"
                  >
                    <Mic className="h-3.5 w-3.5 text-amber-400" />
                    Join Audio Guest
                  </button>
                  <button
                    type="button"
                    onClick={() => joinAsGuest('video')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Video className="h-3.5 w-3.5" />
                    Join Video Guest
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={toggleGuestMute}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-white"
                  >
                    {guestMuted ? <MicOff className="h-3.5 w-3.5 text-red-400" /> : <Mic className="h-3.5 w-3.5 text-emerald-400" />}
                    {guestMuted ? 'Unmute' : 'Mute Mic'}
                  </button>
                  <button
                    type="button"
                    onClick={leaveGuestMode}
                    className="rounded-lg bg-red-600/85 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                  >
                    Leave Stage
                  </button>
                </div>
              )}
            </div>

            {activeChannel && activeChannel.guests.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {activeChannel.guests.map(g => (
                  <GuestVideoCard
                    key={g.socketId}
                    socketId={g.socketId}
                    profileId={g.profileId}
                    avatarColor={g.avatarColor}
                    username={g.username}
                    mode={g.mode}
                    muted={g.muted}
                    isSelf={g.socketId === socketId}
                    stream={g.socketId === socketId ? localGuestStream || undefined : guestStreams[g.socketId]}
                  />
                ))}
              </div>
            )}
            {(!activeChannel || activeChannel.guests.length === 0) && guestJoined && (
              <div className="text-xs text-slate-400">
                Connected as {guestMode === 'video' ? 'Video' : 'Audio'} Guest.
              </div>
            )}
          </div>

          {/* Featured Podcasts Quick Strip */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-heading text-sm font-bold text-white">Podcast Episodes</h3>
              <button
                type="button"
                onClick={() => setViewerSubTab('podcasts')}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                Open Podcast Studio
              </button>
            </div>
            {featuredPodcasts.length === 0 ? (
              <div className="rounded-lg border border-white/[0.06] bg-[#0B0F17] px-4 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-400">
                  No podcast episodes published yet. Import a live public RSS feed or upload audio inside Podcast Studio.
                </p>
                <button
                  type="button"
                  onClick={() => setViewerSubTab('podcasts')}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 shrink-0"
                >
                  Open Podcasts
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {featuredPodcasts.map(ep => (
                  <div
                    key={ep.id}
                    className="rounded-lg border border-white/[0.06] bg-[#0B0F17] p-3 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <img
                        src={ep.coverUrl}
                        alt={ep.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={e => {
                          e.currentTarget.src = FALLBACK_COVER_DATA_URI;
                        }}
                        className="h-10 w-10 rounded-md object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] font-medium text-indigo-300 truncate">{ep.showName}</div>
                        <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                          {ep.title}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{formatShortMinutes(ep.durationSeconds)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          togglePodcastPlayback(ep);
                          setViewerSubTab('podcasts');
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-300 hover:text-white"
                      >
                        <Play className="h-3 w-3" />
                        Listen
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Columns: Live Chat & Room Participants */}
        <div className="xl:col-span-4 rounded-xl border border-white/[0.08] bg-[#111827] flex flex-col h-[640px] overflow-hidden">
          <div className="border-b border-white/[0.08] px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-heading text-sm font-bold text-white">Live Chat</h2>
                <p className="text-[11px] text-slate-400 tabular-nums truncate">
                  {chatTab === 'room'
                    ? `${participants.length} in room · Click any name for profile`
                    : activeChannel?.activePoll
                    ? 'Live poll active · Submit & upvote questions'
                    : 'Live polls & audience Q&A'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openInviteModal(activeChannelId)}
                aria-label="Invite and share room"
                className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white shrink-0"
              >
                <Share2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-[#0B0F17] p-0.5">
              <button
                type="button"
                onClick={() => setChatTab('room')}
                className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                  chatTab === 'room'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => setChatTab('engage')}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                  chatTab === 'engage'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Polls &amp; Q&amp;A</span>
                {engageBadgeCount > 0 && (
                  <span className="font-mono text-[10px] tabular-nums opacity-85">
                    ({engageBadgeCount})
                  </span>
                )}
              </button>
            </div>
          </div>

          {chatTab === 'engage' ? (
            <Suspense
              fallback={
                <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
                  Loading polls &amp; Q&amp;A...
                </div>
              }
            >
              <PollAndQAWidget mode="viewer" />
            </Suspense>
          ) : (
            <>

          {/* Clickable active participants bar */}
          {participants.length > 0 && (
            <div className="border-b border-white/[0.06] bg-[#0E131D] px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
              {participants.slice(0, 8).map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    openUserProfile(p.profileId, {
                      displayName: p.username,
                      role: p.role,
                      avatarColor: p.avatarColor,
                      tagline: p.tagline,
                      isRegistered: p.isRegistered,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-[#161E2E] px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-400/40 whitespace-nowrap shrink-0"
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: p.avatarColor || '#6366f1' }}
                  />
                  <span>{p.username}</span>
                  {p.isBot && (
                    <span className="rounded border border-white/10 bg-[#0B0F17] px-1 py-px text-[9px] font-medium text-slate-400">
                      Bot
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Pinned Message */}
          {activeChannel?.pinnedMessage && (
            <div className="border-b border-amber-400/20 bg-amber-500/10 px-3.5 py-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-amber-300 flex items-center gap-1">
                  <Pin className="h-3 w-3" />
                  Pinned by host
                </div>
                <p className="text-xs text-slate-100 truncate">
                  <span className="font-semibold">{activeChannel.pinnedMessage.username}:</span>{' '}
                  {activeChannel.pinnedMessage.text}
                </p>
              </div>
              {hasCreatorProfile && (
                <button
                  type="button"
                  onClick={() => pinMessage(null)}
                  aria-label="Unpin message"
                  className="text-amber-300 hover:text-white shrink-0"
                >
                  <PinOff className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <CompactSidebarPollBanner onOpenFull={() => setChatTab('engage')} />
          <HighlightedQABanner onOpenQA={() => setChatTab('engage')} />

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
            {messages.length === 0 ? (
              <p className="text-center text-xs text-slate-500 pt-10">
                No chat messages yet in {activeChannel?.name || 'this room'}. Say hello below.
              </p>
            ) : (
              messages.map(msg => {
                if (msg.type === 'system') {
                  return (
                    <div key={msg.id} className="text-center text-[11px] text-slate-400 py-1">
                      {msg.text}
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className="group rounded-lg border border-white/[0.05] bg-[#0B0F17]/80 px-3 py-2 space-y-1"
                  >
                    {msg.replyTo && (
                      <div className="rounded bg-indigo-500/10 px-2 py-0.5 text-[10px] text-indigo-200 truncate">
                        Replying to {msg.replyTo.username}: {msg.replyTo.text}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <UserAvatarBadge
                          profileId={msg.senderProfileId || msg.senderId}
                          name={msg.username}
                          avatarColor={msg.senderAvatarColor}
                          size="xs"
                          nameClassName={`text-xs font-semibold ${
                            msg.type === 'broadcaster'
                              ? 'text-amber-300'
                              : msg.isBot
                              ? 'text-slate-200'
                              : 'text-indigo-300'
                          }`}
                        />
                        {msg.isBot && (
                          <span className="rounded border border-white/10 bg-[#111827] px-1 py-px text-[9px] font-medium text-slate-400 shrink-0">
                            Bot
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 shrink-0">
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          {formatClockTime(msg.timestamp)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReplyTo({ username: msg.username, text: msg.text })}
                          aria-label="Reply to message"
                          className="p-0.5 text-slate-400 hover:text-white"
                        >
                          <Reply className="h-3 w-3" />
                        </button>
                        {hasCreatorProfile && (
                          <button
                            type="button"
                            onClick={() => pinMessage(msg.id)}
                            aria-label="Pin message"
                            className="p-0.5 text-slate-400 hover:text-amber-300"
                          >
                            <Pin className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed break-words">{msg.text}</p>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {typingUser && (
            <div className="px-4 py-1 text-[11px] text-slate-400">{typingUser} is typing...</div>
          )}

          {/* Quick Chat + Send Bar */}
          <div className="border-t border-white/[0.08] p-3 space-y-2 bg-[#0E131D]">
            {replyTo && (
              <div className="flex items-center justify-between rounded bg-indigo-500/10 px-2.5 py-1 text-[11px] text-indigo-200">
                <span className="truncate">Replying to {replyTo.username}</span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-indigo-300 hover:text-white ml-2"
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_CHAT_SNIPPETS.map(snippet => (
                <button
                  key={snippet}
                  type="button"
                  onClick={() => sendChatMessage(snippet)}
                  className="rounded-md border border-white/[0.08] bg-[#161E2E] px-2 py-1 text-[11px] text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                >
                  {snippet}
                </button>
              ))}
            </div>

            {(muteRemainingSec > 0 || slowModeRemainingSec > 0) && (
              <div className="text-[11px] text-amber-300 tabular-nums">
                {muteRemainingSec > 0
                  ? `Temporarily muted (${muteRemainingSec}s remaining)`
                  : `Slow mode active · Wait ${slowModeRemainingSec}s`}
              </div>
            )}

            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                disabled={muteRemainingSec > 0}
                onChange={e => {
                  setChatInput(e.target.value);
                  emitTyping(e.target.value.length > 0);
                }}
                placeholder={
                  muteRemainingSec > 0
                    ? `Muted (${muteRemainingSec}s)...`
                    : slowModeRemainingSec > 0
                    ? `Slow mode (${slowModeRemainingSec}s)...`
                    : 'Send a message...'
                }
                className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={muteRemainingSec > 0 || slowModeRemainingSec > 0}
                aria-label="Send message"
                className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-45 shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
            </>
          )}
        </div>
      </div>

      {/* Real RSS Podcast Channels */}
      <Suspense
        fallback={
          <div className="h-36 animate-pulse rounded-xl border border-white/[0.06] bg-[#111827]" />
        }
      >
        <PodcastChannelsSection />
      </Suspense>
    </div>
  );
};
