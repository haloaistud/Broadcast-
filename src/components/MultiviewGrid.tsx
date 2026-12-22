import React, { useEffect, useRef, useState } from 'react';
import { Plus, Radio, Share2, Tv, Users, Volume2, VolumeX } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { BroadcastChannelState } from '../types/studio';

const MultiviewTile: React.FC<{
  channel: BroadcastChannelState;
  stream?: MediaStream;
}> = React.memo(({ channel, stream }) => {
  const { joinChannel, setViewerSubTab, openUserProfile, openInviteModal, subscribeChannelMedia } = useStudio();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [tileMuted, setTileMuted] = useState(true);

  useEffect(() => {
    if (channel.isLive && channel.broadcasterId && !stream) {
      subscribeChannelMedia(channel.id);
    }
  }, [channel.id, channel.isLive, channel.broadcasterId, stream, subscribeChannelMedia]);

  useEffect(() => {
    const el = videoRef.current;
    if (el && el.srcObject !== (stream || null)) {
      el.srcObject = stream || null;
      if (stream) {
        el.play().catch(() => {});
      }
    }
  }, [stream]);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden flex flex-col">
      <div className="relative aspect-video bg-[#080B11] flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={tileMuted}
          className={stream ? 'h-full w-full object-cover' : 'sr-only'}
        />
        {!stream ? (
          <div className="flex flex-col items-center justify-center px-4 text-center">
            <Radio className={`h-7 w-7 mb-2 ${channel.isLive ? 'text-red-400' : 'text-slate-600'}`} />
            <p className="text-xs font-medium text-slate-300">
              {channel.isLive ? 'Live Audio / Video Feed Syncing...' : 'Channel Standby'}
            </p>
          </div>
        ) : null}

        {/* Scrim overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/70 to-transparent" />
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {channel.isLive ? (
              <span className="inline-flex items-center gap-1 rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                LIVE
              </span>
            ) : (
              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                STANDBY
              </span>
            )}
            <span className="truncate text-xs font-semibold text-white">{channel.topic}</span>
          </div>

          {stream && (
            <button
              type="button"
              onClick={() => setTileMuted(!tileMuted)}
              aria-label={tileMuted ? 'Unmute channel preview' : 'Mute channel preview'}
              className="rounded-md bg-black/60 p-1.5 text-slate-200 hover:bg-black/80"
            >
              {tileMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <h3 className="truncate font-heading text-sm font-bold text-white">{channel.name}</h3>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
            {channel.hostName ? (
              <button
                type="button"
                onClick={() =>
                  channel.hostProfileId &&
                  openUserProfile(channel.hostProfileId, {
                    displayName: channel.hostName,
                    role: 'broadcaster',
                    activeChannelId: channel.id,
                    activeChannelName: channel.name,
                  })
                }
                className="truncate text-indigo-300 hover:underline"
              >
                {channel.hostName}
              </button>
            ) : (
              <span>No active host</span>
            )}
            <span>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Users className="h-3 w-3" />
              {channel.viewerCount}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openInviteModal(channel.id)}
            aria-label={`Invite friends to ${channel.name}`}
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0B0F17] p-1.5 text-slate-300 hover:text-white"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              joinChannel(channel.id);
              setViewerSubTab('stage');
            }}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
          >
            Open Stage
          </button>
        </div>
      </div>
    </div>
  );
});

export const MultiviewGrid: React.FC = () => {
  const {
    channels,
    multiviewStreams,
    localBroadcasterStream,
    socketId,
    setViewerSubTab,
    setRole,
    hasCreatorProfile,
    openAuthModal,
  } = useStudio();

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">Live & Dynamic Channels</h1>
          <p className="text-xs text-slate-400">
            Main Channel and creator-launched live rooms.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewerSubTab('stage')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.06]"
          >
            <Tv className="h-3.5 w-3.5" />
            Stage & Chat
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hasCreatorProfile) {
                openAuthModal('login', 'Sign in with a profile to launch a dynamic broadcast channel.');
                return;
              }
              setRole('broadcaster');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Launch Channel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {channels.map(ch => {
          const isSelf = Boolean(ch.isLive && socketId && ch.broadcasterId === socketId && localBroadcasterStream);
          return (
            <MultiviewTile
              key={ch.id}
              channel={ch}
              stream={isSelf ? localBroadcasterStream || undefined : multiviewStreams[ch.id]}
            />
          );
        })}
      </div>
    </div>
  );
};
