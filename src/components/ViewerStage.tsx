import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Headphones,
  Maximize,
  Mic,
  MicOff,
  Minimize,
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
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { UserAvatarBadge } from './UserAvatarBadge';
import { GoogleChatPanel } from './GoogleChatPanel';
import {
  copyTextSafe,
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
  }, [stream, isSelf]);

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
    submitVote,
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
    participants,
    episodes,
    togglePodcastPlayback,
    notify,
  } = useStudio();

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [chatTab, setChatTab] = useState<'room' | 'google'>('room');
  const [replyTo, setReplyTo] = useState<{ username: string; text: string } | null>(null);
  const [streamElapsedSec, setStreamElapsedSec] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const effectiveMuted = stageMuted || isSelfBroadcastingActiveChannel;
  const hasVisibleVideo = Boolean(
    effectiveStageStream &&
      preferredMediaChannel === 'video' &&
      effectiveStageStream.getVideoTracks().some(t => t.readyState === 'live')
  );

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

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/?channel=${encodeURIComponent(activeChannelId)}`;
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopiedShare(true);
      notify('Channel link copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  return (
    <div className="space-y-4">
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

              {!hasVisibleVideo && (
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
                      : 'No live broadcast is active on this channel yet. Log in to Broadcaster Studio to go live, or browse the Podcast Catalog.'}
                  </p>
                  {activeChannel?.isLive && !isSelfBroadcastingActiveChannel && (
                    <button
                      type="button"
                      onClick={reconnectViewerStream}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reconnect Video Feed
                    </button>
                  )}
                </div>
              )}

              {/* Top Overlay Scrim */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/75 to-transparent" />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {activeChannel?.isLive ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-red-600/95 px-2 py-0.5 text-[11px] font-bold text-white">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      LIVE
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
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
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
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  {copiedShare ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
                  {copiedShare ? 'Copied' : 'Share'}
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
                {activeChannel?.isLive && !isSelfBroadcastingActiveChannel && (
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

          {/* Active Poll Banner */}
          {activeChannel?.activePoll && (
            <div className="rounded-xl border border-indigo-400/30 bg-[#111827] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-sm font-bold text-white">
                  Live Poll: {activeChannel.activePoll.question}
                </h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  {activeChannel.activePoll.totalVotes} votes
                </span>
              </div>
              <div className="space-y-2">
                {activeChannel.activePoll.options.map((opt, idx) => {
                  const pct =
                    activeChannel.activePoll!.totalVotes > 0
                      ? Math.round((opt.votes / activeChannel.activePoll!.totalVotes) * 100)
                      : 0;
                  return (
                    <button
                      key={`${opt.text}-${idx}`}
                      type="button"
                      onClick={() => submitVote(idx)}
                      className="relative w-full overflow-hidden rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-left text-xs text-white hover:border-indigo-400/50 transition"
                    >
                      <div
                        className="absolute inset-y-0 left-0 bg-indigo-500/20"
                        style={{ width: `${pct}%` }}
                      />
                      <div className="relative flex items-center justify-between gap-2">
                        <span className="font-medium">{opt.text}</span>
                        <span className="font-mono text-[11px] text-indigo-300 tabular-nums">
                          {pct}% ({opt.votes})
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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
                    : activeChannel?.googleChatSpace
                    ? `Linked: ${activeChannel.googleChatSpace.displayName}`
                    : 'Google Workspace Chat'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyTextSafe(window.location.href).then(ok => ok && notify('Room URL copied.', 'success'))}
                aria-label="Copy room link"
                className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-[#0B0F17] p-0.5">
              <button
                type="button"
                onClick={() => setChatTab('room')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  chatTab === 'room'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Room Chat
              </button>
              <button
                type="button"
                onClick={() => setChatTab('google')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  chatTab === 'google'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Google Chat</span>
                {activeChannel?.googleChatSpace && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      chatTab === 'google' ? 'bg-white' : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
            </div>
          </div>

          {chatTab === 'google' ? (
            <GoogleChatPanel mode="viewer" />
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
                </button>
              ))}
            </div>
          )}

          {/* Pinned Message */}
          {activeChannel?.pinnedMessage && (
            <div className="border-b border-amber-400/20 bg-amber-500/10 px-3.5 py-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                  <Pin className="h-3 w-3" />
                  Pinned by Host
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
                      <UserAvatarBadge
                        profileId={msg.senderProfileId || msg.senderId}
                        name={msg.username}
                        avatarColor={msg.senderAvatarColor}
                        size="xs"
                        nameClassName={`text-xs font-semibold ${
                          msg.type === 'broadcaster' ? 'text-amber-300' : 'text-indigo-300'
                        }`}
                      />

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

            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={e => {
                  setChatInput(e.target.value);
                  emitTyping(e.target.value.length > 0);
                }}
                placeholder="Send a message..."
                className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
