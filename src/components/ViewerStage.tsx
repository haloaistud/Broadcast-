import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Headphones,
  Mic,
  MicOff,
  Pin,
  PinOff,
  Play,
  Radio,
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
  stream?: MediaStream;
}> = ({ profileId, avatarColor, username, mode, muted, stream }) => {
  const { openUserProfile } = useStudio();
  const vidRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (vidRef.current) {
      vidRef.current.srcObject = stream || null;
    }
  }, [stream]);

  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#0B0F17] p-2.5 flex items-center gap-3">
      {mode === 'video' && stream ? (
        <video
          ref={vidRef}
          autoPlay
          playsInline
          muted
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
        <button
          type="button"
          onClick={() => openUserProfile(profileId, { displayName: username, avatarColor })}
          className="truncate text-xs font-semibold text-white hover:text-indigo-300 hover:underline block text-left"
        >
          {username}
        </button>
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
    remoteStageStream,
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

  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [replyTo, setReplyTo] = useState<{ username: string; text: string } | null>(null);
  const [streamElapsedSec, setStreamElapsedSec] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);

  // Sync WebRTC remote stream onto stage <video>
  useEffect(() => {
    if (stageVideoRef.current) {
      stageVideoRef.current.srcObject = remoteStageStream || null;
      stageVideoRef.current.volume = Math.min(1, Math.max(0, viewerAudioLevel / 100));
    }
  }, [remoteStageStream, viewerAudioLevel]);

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
          <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#080B12] shadow-xl">
            <div className="relative aspect-video w-full flex items-center justify-center">
              {remoteStageStream && preferredMediaChannel === 'video' ? (
                <video
                  ref={stageVideoRef}
                  autoPlay
                  playsInline
                  muted={stageMuted}
                  className="h-full w-full object-cover"
                />
              ) : (
                /* Hidden audio/video element when Audio Channel is prioritized with live stream */
                <>
                  {remoteStageStream && (
                    <video
                      ref={stageVideoRef}
                      autoPlay
                      playsInline
                      muted={stageMuted}
                      className="sr-only"
                    />
                  )}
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
                        ? `${activeChannel.hostName || 'Broadcaster'} is live now. Use the volume slider below or click Unmute Audio.`
                        : 'No live broadcast is active on this channel yet. Log in to Broadcaster Studio to go live, or browse the Podcast Catalog.'}
                    </p>
                  </div>
                </>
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
              {remoteStageStream && stageMuted && (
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
              <h3 className="font-heading text-sm font-bold text-white">Featured Podcast Episodes</h3>
              <button
                type="button"
                onClick={() => setViewerSubTab('podcasts')}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                Open Full Catalog
              </button>
            </div>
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
          </div>
        </div>

        {/* Right 4 Columns: Live Chat & Room Participants */}
        <div className="xl:col-span-4 rounded-xl border border-white/[0.08] bg-[#111827] flex flex-col h-[640px] overflow-hidden">
          <div className="border-b border-white/[0.08] px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-sm font-bold text-white">Live Chat</h2>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {participants.length} in room · Click any name for profile
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyTextSafe(window.location.href).then(ok => ok && notify('Room URL copied.', 'success'))}
              aria-label="Copy room link"
              className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>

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
                      <div className="text-[10px] text-slate-400 border-l-2 border-indigo-400/50 pl-2 truncate">
                        Replying to {msg.replyTo.username}: {msg.replyTo.text}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          openUserProfile(msg.senderProfileId || msg.senderId, {
                            displayName: msg.username,
                            avatarColor: msg.senderAvatarColor,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-left hover:underline min-w-0"
                      >
                        <span
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9px] font-bold text-white"
                          style={{ backgroundColor: msg.senderAvatarColor || '#6366f1' }}
                        >
                          {getInitials(msg.username)}
                        </span>
                        <span
                          className={`truncate text-xs font-semibold ${
                            msg.type === 'broadcaster' ? 'text-amber-300' : 'text-indigo-300'
                          }`}
                        >
                          {msg.username}
                        </span>
                      </button>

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
        </div>
      </div>
    </div>
  );
};
