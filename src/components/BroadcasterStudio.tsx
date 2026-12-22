import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart2,
  Camera,
  Circle,
  Copy,
  Download,
  Eye,
  EyeOff,
  Headphones,
  Megaphone,
  Mic,
  MicOff,
  MonitorUp,
  Plus,
  Radio,
  Send,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { UserAvatarBadge } from './UserAvatarBadge';
import {
  CompactSidebarPollBanner,
  HighlightedQABanner,
} from './PollAndQAWidget';
import { copyTextSafe, formatClockTime, formatDuration, readJsonSafe } from '../utils/format';

const PollAndQAWidget = lazy(() =>
  import('./PollAndQAWidget').then(m => ({ default: m.PollAndQAWidget }))
);
import type { StreamSourceMode } from '../types/studio';

const TOPIC_OPTIONS = ['#LiveMusic', '#TechTalks', '#Podcasts', '#Gaming', 'General'];
const SCENE_PRESETS = [
  'Video Channel: Main Cam',
  'Video Channel: Screen + Picture-in-Picture',
  'Audio Channel: Podcast Studio',
];

export const BroadcasterStudio: React.FC = () => {
  const {
    authUser,
    authToken,
    channels,
    activeChannel,
    activeChannelId,
    joinChannel,
    createDynamicChannel,
    deleteDynamicChannel,
    localBroadcasterStream,
    isBroadcasting,
    broadcastingChannelId,
    isPreviewingCamera,
    broadcasterMicMuted,
    broadcasterScreenSharing,
    isRecording,
    lastRecordingUrl,
    streamSourceMode,
    videoDevices,
    audioDevices,
    selectedVideoDeviceId,
    selectedAudioDeviceId,
    previewBroadcasterCamera,
    stopBroadcasterPreview,
    applyCaptureSourceChange,
    streamDiagnostics,
    startLiveBroadcast,
    stopLiveBroadcast,
    toggleBroadcasterMic,
    toggleScreenShare,
    toggleRecording,
    updateChannelSettings,
    messages,
    sendChatMessage,
    createPoll,
    closePoll,
    qaQuestions,
    removeGuestAsHost,
    connectedUsers,
    openUserProfile,
    openInviteModal,
    episodes,
    cuePodcastToChannel,
    reportUxFriction,
    notify,
  } = useStudio();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  const [channelName, setChannelName] = useState(activeChannel?.name || 'Main Channel');
  const [channelTopic, setChannelTopic] = useState(activeChannel?.topic || '#LiveMusic');
  const [hostName, setHostName] = useState(authUser?.displayName || activeChannel?.hostName || '');
  const [lowerThirdEnabled, setLowerThirdEnabled] = useState(Boolean(activeChannel?.lowerThird?.enabled));
  const [lowerThirdText, setLowerThirdText] = useState(activeChannel?.lowerThird?.text || '');
  const [elapsedSec, setElapsedSec] = useState(0);

  // Dynamic channel creation form
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelTopic, setNewChannelTopic] = useState('#Podcasts');

  // Poll form
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('Option A, Option B');

  // Chat
  const [chatInput, setChatInput] = useState('');
  const [chatTab, setChatTab] = useState<'room' | 'engage'>('room');
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  // Multi-stream RTMP verifier
  const [ytUrl, setYtUrl] = useState('rtmp://a.rtmp.youtube.com/live2');
  const [ytKey, setYtKey] = useState('');
  const [rtmpStatus, setRtmpStatus] = useState<string | null>(null);
  const [verifyingRtmp, setVerifyingRtmp] = useState(false);

  const openQACount = useMemo(
    () => qaQuestions.filter(q => q.status !== 'answered').length,
    [qaQuestions]
  );
  const engageBadgeCount = openQACount + (activeChannel?.activePoll ? 1 : 0);

  const broadcastingChannel = useMemo(
    () => channels.find(c => c.id === broadcastingChannelId) || activeChannel,
    [channels, broadcastingChannelId, activeChannel]
  );

  useEffect(() => {
    const el = localVideoRef.current;
    if (el && el.srcObject !== (localBroadcasterStream || null)) {
      el.srcObject = localBroadcasterStream || null;
      if (localBroadcasterStream) {
        el.play().catch(() => {});
      }
    }
  }, [localBroadcasterStream]);

  useEffect(() => {
    if (activeChannel) {
      setChannelName(activeChannel.name);
      setChannelTopic(activeChannel.topic);
      setHostName(activeChannel.hostName || authUser?.displayName || '');
      setLowerThirdEnabled(Boolean(activeChannel.lowerThird?.enabled));
      setLowerThirdText(activeChannel.lowerThird?.text || '');
    }
    // Only reset editor inputs when switching channels, not on viewer/reaction updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChannel?.id]);

  useEffect(() => {
    if (!hostName && authUser?.displayName) {
      setHostName(authUser.displayName);
    }
  }, [authUser?.displayName, hostName]);

  const wentLiveRef = useRef(isBroadcasting);
  const previewedRef = useRef(isPreviewingCamera);
  useEffect(() => {
    if (isBroadcasting) wentLiveRef.current = true;
    if (isPreviewingCamera) previewedRef.current = true;
  }, [isBroadcasting, isPreviewingCamera]);

  useEffect(() => {
    return () => {
      if (previewedRef.current && !wentLiveRef.current) {
        reportUxFriction({
          screen: 'broadcaster',
          intent: 'go_live',
          dropOffStep: 'exited_after_preview',
          resolution: 'inline_tip_shown',
          triggerType: 'abandoned_setup',
        });
      }
    };
  }, [reportUxFriction]);

  useEffect(() => {
    if (!isBroadcasting || !broadcastingChannel?.startTime) {
      setElapsedSec(0);
      return;
    }
    const tick = () => {
      setElapsedSec(
        Math.max(0, Math.floor((Date.now() - (broadcastingChannel.startTime || Date.now())) / 1000))
      );
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [isBroadcasting, broadcastingChannel?.startTime]);

  const handleStartOrStop = async () => {
    if (broadcastBusy) return;
    setBroadcastBusy(true);
    try {
      if (isBroadcasting) {
        stopLiveBroadcast();
      } else {
        await startLiveBroadcast(
          activeChannelId,
          channelName,
          channelTopic,
          hostName || authUser?.displayName || 'Creator'
        );
      }
    } finally {
      setBroadcastBusy(false);
    }
  };

  const handleSaveChannelMeta = (e: React.FormEvent) => {
    e.preventDefault();
    updateChannelSettings(activeChannelId, {
      name: channelName,
      topic: channelTopic,
      hostName: hostName || authUser?.displayName,
      lowerThird: { enabled: lowerThirdEnabled, text: lowerThirdText },
    });
    notify('Channel settings synced.', 'success');
  };

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;
    createDynamicChannel(newChannelName.trim(), newChannelTopic);
    setNewChannelName('');
  };

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = pollOptionsText
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    if (!pollQuestion.trim() || opts.length < 2) {
      notify('Enter a poll question and at least 2 comma-separated options.', 'error');
      return;
    }
    createPoll(pollQuestion.trim(), opts);
    setPollQuestion('');
  };

  const handleVerifyRtmp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyingRtmp) return;
    setVerifyingRtmp(true);
    setRtmpStatus(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/multistream/verify', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          destinations: [{ platform: 'YouTube Live', url: ytUrl, key: ytKey }],
        }),
      });
      const data = await readJsonSafe<{ success?: boolean; error?: string }>(res);
      if (!res.ok) {
        setRtmpStatus(data?.error || 'Unable to verify RTMP endpoint right now.');
        return;
      }
      setRtmpStatus(
        data?.success ? 'RTMP Endpoint Verified Ready' : data?.error || 'Invalid RTMP URL or Stream Key'
      );
    } catch {
      setRtmpStatus('Verification failed — check your connection and try again.');
    } finally {
      setVerifyingRtmp(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">Broadcaster Studio</h1>
          <p className="text-xs text-slate-400">
            Configure your Video & Audio channels, launch dynamic rooms, manage co-hosts, and broadcast live.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isBroadcasting && (
            <button
              type="button"
              onClick={() =>
                isPreviewingCamera
                  ? stopBroadcasterPreview()
                  : previewBroadcasterCamera(channelName, hostName || authUser?.displayName || 'Creator')
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs text-slate-200 hover:text-white"
            >
              {isPreviewingCamera ? <EyeOff className="h-3.5 w-3.5 text-amber-400" /> : <Eye className="h-3.5 w-3.5 text-indigo-400" />}
              {isPreviewingCamera ? 'Stop Preview' : 'Preview Feed'}
            </button>
          )}
          <button
            type="button"
            onClick={() => openInviteModal(activeChannelId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
          >
            <Megaphone className="h-3.5 w-3.5" />
            Promote &amp; Invite
          </button>
          <button
            type="button"
            onClick={() =>
              copyTextSafe(`${window.location.origin}/?channel=${encodeURIComponent(activeChannelId)}`).then(
                ok =>
                  ok
                    ? notify('Stage URL copied.', 'success')
                    : notify('Could not copy URL — check clipboard permissions.', 'error')
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs text-slate-300 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Stage URL
          </button>
          <button
            type="button"
            disabled={broadcastBusy}
            onClick={handleStartOrStop}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-50 ${
              isBroadcasting ? 'bg-red-600 hover:bg-red-500' : 'bg-indigo-600 hover:bg-indigo-500'
            }`}
          >
            {isBroadcasting ? <Square className="h-3.5 w-3.5" /> : <Radio className="h-3.5 w-3.5" />}
            {broadcastBusy ? 'Updating...' : isBroadcasting ? 'End Broadcast' : 'Go Live Now'}
          </button>
        </div>
      </div>

      {/* Strict 2-Column Production Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Preview Monitor + Stream Controls + Dynamic Channels + Community Roster */}
        <div className="xl:col-span-8 space-y-5">
          {/* Local Camera / Canvas Monitor */}
          <div className="rounded-xl border border-white/[0.08] bg-[#080B12] overflow-hidden">
            <div className="relative aspect-video w-full flex items-center justify-center">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={localBroadcasterStream ? 'h-full w-full object-cover' : 'sr-only'}
              />
              {!localBroadcasterStream && (
                <div className="text-center px-6">
                  <Video className="h-8 w-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-200">Studio Monitor Offline</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Click “Preview Feed” to test video hardware, or “Go Live Now” to start streaming immediately.
                  </p>
                </div>
              )}

              {/* Live Stats / Preview Overlay */}
              {(isBroadcasting || isPreviewingCamera) && (
                <div className="absolute top-3 left-3 flex items-center gap-3 rounded-lg border border-white/15 bg-black/75 px-3 py-1.5 font-mono text-xs text-slate-100 backdrop-blur-md tabular-nums">
                  {isBroadcasting ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-red-400 font-bold">
                        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        ON AIR{broadcastingChannel?.name ? ` · ${broadcastingChannel.name}` : ''}
                      </span>
                      <span>{formatDuration(elapsedSec)}</span>
                      <span>{broadcastingChannel?.viewerCount || 0} viewers</span>
                      <span>{broadcastingChannel?.reactionCount || 0} reactions</span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                      <Camera className="h-3.5 w-3.5" />
                      PREVIEW ({streamDiagnostics.sourceKind})
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Hardware Controls Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#111827] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!isBroadcasting}
                  onClick={toggleBroadcasterMic}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 disabled:opacity-40"
                >
                  {broadcasterMicMuted ? (
                    <MicOff className="h-3.5 w-3.5 text-red-400" />
                  ) : (
                    <Mic className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  {broadcasterMicMuted ? 'Mic Muted' : 'Mic Active'}
                </button>

                <button
                  type="button"
                  disabled={!isBroadcasting}
                  onClick={toggleScreenShare}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${
                    broadcasterScreenSharing
                      ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                      : 'border-white/10 bg-[#0B0F17] text-slate-200'
                  }`}
                >
                  <MonitorUp className="h-3.5 w-3.5" />
                  {broadcasterScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
                </button>

                <button
                  type="button"
                  disabled={!isBroadcasting}
                  onClick={toggleRecording}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${
                    isRecording
                      ? 'border-red-500/50 bg-red-500/15 text-red-300'
                      : 'border-white/10 bg-[#0B0F17] text-slate-200'
                  }`}
                >
                  <Circle className={`h-3 w-3 ${isRecording ? 'fill-red-400 text-red-400' : ''}`} />
                  {isRecording ? 'Stop & Save Recording' : 'Record'}
                </button>

                {lastRecordingUrl && !isRecording && (
                  <a
                    href={lastRecordingUrl}
                    download="broadcast-recording.webm"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={streamSourceMode}
                  onChange={e => applyCaptureSourceChange(e.target.value as StreamSourceMode)}
                  aria-label="Capture source mode"
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="camera">Source: Camera + Mic</option>
                  <option value="screen">Source: Screen Share</option>
                  <option value="canvas">Source: Studio Canvas</option>
                </select>
                <select
                  value={activeChannel?.scene || SCENE_PRESETS[0]}
                  onChange={e => updateChannelSettings(activeChannelId, { scene: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  {SCENE_PRESETS.map(sc => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Hardware Device Selector & Outgoing WebRTC Diagnostics */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#0B0F17] px-4 py-2 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                {videoDevices.length > 0 && (
                  <select
                    value={selectedVideoDeviceId}
                    onChange={e =>
                      applyCaptureSourceChange(streamSourceMode, e.target.value, selectedAudioDeviceId)
                    }
                    aria-label="Camera device"
                    className="max-w-[180px] rounded border border-white/10 bg-[#111827] px-2 py-1 text-[11px] text-slate-200"
                  >
                    {videoDevices.map(d => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                )}
                {audioDevices.length > 0 && (
                  <select
                    value={selectedAudioDeviceId}
                    onChange={e =>
                      applyCaptureSourceChange(streamSourceMode, selectedVideoDeviceId, e.target.value)
                    }
                    aria-label="Microphone device"
                    className="max-w-[180px] rounded border border-white/10 bg-[#111827] px-2 py-1 text-[11px] text-slate-200"
                  >
                    {audioDevices.map(d => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Activity className="h-3 w-3 text-indigo-400" />
                  {streamDiagnostics.sourceKind}
                </span>
                <span>V:{streamDiagnostics.localVideoTracks}</span>
                <span>A:{streamDiagnostics.localAudioTracks}</span>
                <span>Peers:{streamDiagnostics.broadcasterPeerCount}</span>
              </div>
            </div>
          </div>

          {/* Channel Metadata & Lower Third Editor */}
          <form
            onSubmit={handleSaveChannelMeta}
            className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3.5"
          >
            <h2 className="font-heading text-sm font-bold text-white">Active Channel Configuration</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Channel Name</label>
                <input
                  type="text"
                  value={channelName}
                  onChange={e => setChannelName(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Host Name</label>
                <input
                  type="text"
                  value={hostName}
                  onChange={e => setHostName(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Topic</label>
                <select
                  value={channelTopic}
                  onChange={e => setChannelTopic(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  {TOPIC_OPTIONS.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lowerThirdEnabled}
                  onChange={e => setLowerThirdEnabled(e.target.checked)}
                  className="accent-indigo-500"
                />
                Show Lower-Third Banner
              </label>
              <input
                type="text"
                value={lowerThirdText}
                onChange={e => setLowerThirdText(e.target.value)}
                placeholder="Live Q&A — Drop your questions in chat"
                className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 shrink-0"
              >
                Sync Settings
              </button>
            </div>
          </form>

          {/* Dynamic Channel Manager + Community Users */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Dynamic Channels */}
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3">
              <h3 className="font-heading text-sm font-bold text-white">Dynamic Channels</h3>
              <form onSubmit={handleCreateChannel} className="flex gap-2">
                <input
                  type="text"
                  value={newChannelName}
                  onChange={e => setNewChannelName(e.target.value)}
                  placeholder="New channel name..."
                  className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
                <select
                  value={newChannelTopic}
                  onChange={e => setNewChannelTopic(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2 py-1.5 text-xs text-slate-200"
                >
                  {TOPIC_OPTIONS.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  aria-label="Create channel"
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create
                </button>
              </form>

              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {channels.map(ch => (
                  <div
                    key={ch.id}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs ${
                      ch.id === activeChannelId
                        ? 'border-indigo-400/40 bg-indigo-500/15 text-white'
                        : 'border-white/[0.06] bg-[#0B0F17] text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => joinChannel(ch.id)}
                      className="flex-1 text-left truncate pr-2 font-medium"
                    >
                      {ch.name} <span className="text-slate-500">· {ch.topic}</span>
                    </button>
                    {ch.slotType === 'custom' && (
                      <button
                        type="button"
                        onClick={() => deleteDynamicChannel(ch.id)}
                        aria-label={`Delete ${ch.name}`}
                        className="text-slate-500 hover:text-red-400 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Connected Users Directory (Clickable Profiles) + Live Guests */}
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-sm font-bold text-white flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-indigo-400" />
                  Connected Community ({connectedUsers.length})
                </h3>
              </div>

              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {connectedUsers.map(u => (
                  <div
                    key={u.id}
                    className="flex w-full items-center justify-between rounded-lg border border-white/[0.06] bg-[#0B0F17] px-2.5 py-2 text-xs hover:border-indigo-400/40"
                  >
                    <UserAvatarBadge
                      profileId={u.profileId}
                      name={u.username}
                      avatarColor={u.avatarColor}
                      subtitle={u.activeChannelName}
                      size="sm"
                      fallback={{
                        role: u.role,
                        tagline: u.tagline,
                        isRegistered: u.isRegistered,
                        activeChannelId: u.activeChannelId,
                        activeChannelName: u.activeChannelName,
                      }}
                    />
                    <span className="text-[10px] capitalize text-indigo-300 shrink-0">{u.role}</span>
                  </div>
                ))}
              </div>

              {activeChannel && activeChannel.guests.length > 0 && (
                <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                  <div className="text-[11px] font-semibold text-amber-300">Active Stage Guests</div>
                  {activeChannel.guests.map(g => (
                    <div
                      key={g.socketId}
                      className="flex items-center justify-between rounded bg-[#0B0F17] px-2.5 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => openUserProfile(g.profileId, { displayName: g.username, avatarColor: g.avatarColor })}
                        className="text-slate-200 hover:underline truncate"
                      >
                        {g.username} ({g.mode})
                      </button>
                      <button
                        type="button"
                        onClick={() => removeGuestAsHost(g.socketId)}
                        aria-label={`Remove guest ${g.username}`}
                        className="text-slate-400 hover:text-red-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Audio Channel Cue, Polls, Live Chat & Multi-Stream RTMP */}
        <div className="xl:col-span-4 space-y-4">
          {/* Audio Channel Podcast Cue */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-2.5">
            <h3 className="font-heading text-sm font-bold text-white flex items-center gap-1.5">
              <Headphones className="h-4 w-4 text-amber-400" />
              Cue Episode to Audio Channel
            </h3>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {episodes.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No episodes yet. Record a broadcast or publish/import one in Podcast Studio.
                </p>
              ) : (
                episodes.slice(0, 5).map(ep => (
                  <div
                    key={ep.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0B0F17] px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate text-slate-300">{ep.title}</span>
                    <button
                      type="button"
                      onClick={() => cuePodcastToChannel(ep.id)}
                      className="rounded bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/25 shrink-0"
                    >
                      Cue
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Live Poll Builder */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-white flex items-center gap-1.5">
                <BarChart2 className="h-4 w-4 text-indigo-400" />
                Live Poll Control
              </h3>
              {activeChannel?.activePoll && (
                <button
                  type="button"
                  onClick={closePoll}
                  className="text-xs font-medium text-red-400 hover:text-red-300"
                >
                  Close Poll
                </button>
              )}
            </div>
            <form onSubmit={handleCreatePoll} className="space-y-2">
              <input
                type="text"
                value={pollQuestion}
                onChange={e => setPollQuestion(e.target.value)}
                placeholder="Ask your audience a question..."
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={pollOptionsText}
                onChange={e => setPollOptionsText(e.target.value)}
                placeholder="Comma-separated options"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Launch Live Poll
              </button>
            </form>
          </div>

          {/* Broadcaster Chat Feed (Chat / Polls & Q&A) */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111827] flex flex-col h-[500px] overflow-hidden">
            <div className="border-b border-white/[0.08] px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white truncate">Host Chat &amp; Q&amp;A</span>
              </div>
              <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-white/[0.08] bg-[#0B0F17] p-0.5">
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
                <PollAndQAWidget mode="broadcaster" />
              </Suspense>
            ) : (
              <>
                <CompactSidebarPollBanner onOpenFull={() => setChatTab('engage')} />
                <HighlightedQABanner onOpenQA={() => setChatTab('engage')} />
                <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2">
                  {messages.length === 0 ? (
                    <p className="text-center text-xs text-slate-500 pt-10">
                      No room messages yet. Say hello below.
                    </p>
                  ) : (
                    messages.map(m => (
                      <div key={m.id} className="text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            m.senderId !== 'system' &&
                            !m.isBot &&
                            openUserProfile(m.senderProfileId || m.senderId, {
                              displayName: m.username,
                              avatarColor: m.senderAvatarColor,
                            })
                          }
                          className={`font-semibold mr-1 ${
                            m.isBot ? 'text-slate-200' : 'text-indigo-300 hover:underline'
                          }`}
                        >
                          {m.username}
                        </button>
                        {m.isBot && (
                          <span className="mr-1.5 rounded border border-white/10 bg-[#0B0F17] px-1 py-px text-[9px] font-medium text-slate-400">
                            Bot
                          </span>
                        )}
                        <span className="text-slate-200">{m.text}</span>
                        <span className="ml-1.5 text-[10px] text-slate-500 tabular-nums">
                          {formatClockTime(m.timestamp)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    sendChatMessage(chatInput);
                    setChatInput('');
                  }}
                  className="border-t border-white/[0.08] p-2.5 flex gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={e => setChatInput(e.target.value)}
                    placeholder="Reply as host..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Send host chat"
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>

          {/* Multi-Stream RTMP Verifier */}
          <form
            onSubmit={handleVerifyRtmp}
            className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-2.5"
          >
            <h3 className="font-heading text-sm font-bold text-white">Multi-Stream RTMP Check</h3>
            <input
              type="text"
              value={ytUrl}
              onChange={e => setYtUrl(e.target.value)}
              placeholder="rtmp://..."
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white"
            />
            <input
              type="password"
              value={ytKey}
              onChange={e => setYtKey(e.target.value)}
              placeholder="Stream key (min 6 chars)"
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white"
            />
            <button
              type="submit"
              disabled={verifyingRtmp}
              className="w-full rounded-lg border border-white/10 bg-white/[0.06] py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1] disabled:opacity-50"
            >
              {verifyingRtmp ? 'Verifying...' : 'Verify Destination'}
            </button>
            {rtmpStatus && <p className="text-[11px] text-indigo-300">{rtmpStatus}</p>}
          </form>
        </div>
      </div>
    </div>
  );
};
