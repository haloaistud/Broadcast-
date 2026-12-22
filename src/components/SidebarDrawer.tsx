import React from 'react';
import { Headphones, HelpCircle, Plus, Radio, Tv, Users, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { UserAvatarBadge } from './UserAvatarBadge';

const TOPIC_OPTIONS = ['all', '#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'];

export const SidebarDrawer: React.FC = () => {
  const {
    drawerOpen,
    setDrawerOpen,
    channels,
    activeChannelId,
    activeTopicFilter,
    setActiveTopicFilter,
    joinChannel,
    participants,
    setRole,
    setViewerSubTab,
    setHelpWidgetOpen,
    setHelpButtonHidden,
    episodes,
  } = useStudio();

  if (!drawerOpen) return null;

  const filteredChannels = channels.filter(
    ch => activeTopicFilter === 'all' || ch.topic === activeTopicFilter
  );

  const liveCount = channels.filter(c => c.isLive).length;

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={() => setDrawerOpen(false)}
      />

      {/* Drawer panel */}
      <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-white/[0.08] bg-[#0E131D] text-slate-200">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
          <div>
            <h2 className="font-heading text-sm font-bold text-white">Channels & People</h2>
            <p className="text-[11px] text-slate-400">
              Click a room to tune in or any participant to view profile
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close directory"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {/* Quick Explore */}
          <div className="space-y-1">
            <div className="px-2 pb-1 text-[11px] font-semibold text-slate-500">
              Studio directory
            </div>
            <button
              type="button"
              onClick={() => {
                setHelpButtonHidden(false);
                setHelpWidgetOpen(true);
                setDrawerOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-white/[0.05]"
            >
              <span className="inline-flex items-center gap-2">
                <HelpCircle className="h-3.5 w-3.5 text-emerald-400" />
                Help &amp; Quick Guide
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('viewer');
                setViewerSubTab('stage');
                setDrawerOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-white/[0.05]"
            >
              <span className="inline-flex items-center gap-2">
                <Tv className="h-3.5 w-3.5 text-indigo-400" />
                Active Broadcast Stage
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">{liveCount} live</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('viewer');
                setViewerSubTab('podcasts');
                setDrawerOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-white/[0.05]"
            >
              <span className="inline-flex items-center gap-2">
                <Headphones className="h-3.5 w-3.5 text-amber-400" />
                Podcast Catalog
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">{episodes.length} eps</span>
            </button>
          </div>

          {/* Topic Filter */}
          <div>
            <div className="px-2 pb-2 text-[11px] font-semibold text-slate-500">
              Filter by topic
            </div>
            <div className="flex flex-wrap gap-1.5 px-1">
              {TOPIC_OPTIONS.map(topic => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setActiveTopicFilter(topic)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                    activeTopicFilter === topic
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-slate-200'
                  }`}
                >
                  {topic === 'all' ? 'All Topics' : topic}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Channels List */}
          <div>
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="text-[11px] font-semibold text-slate-500">
                Active channels ({filteredChannels.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setRole('broadcaster');
                  setDrawerOpen(false);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
              >
                <Plus className="h-3 w-3" />
                New
              </button>
            </div>
            <div className="space-y-1">
              {filteredChannels.map(ch => {
                const isSelected = ch.id === activeChannelId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      joinChannel(ch.id);
                      setRole('viewer');
                      setViewerSubTab('stage');
                      setDrawerOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition ${
                      isSelected
                        ? 'bg-indigo-500/15 border border-indigo-400/30 text-white'
                        : 'border border-transparent hover:bg-white/[0.05] text-slate-300'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <Radio className={`h-3 w-3 shrink-0 ${ch.isLive ? 'text-red-400' : 'text-slate-500'}`} />
                        <span className="truncate text-xs font-medium">{ch.name}</span>
                      </div>
                      <p className="truncate text-[11px] text-slate-400 pl-4">
                        {ch.hostName ? `${ch.hostName} · ${ch.topic}` : `Idle · ${ch.topic}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      {ch.isLive ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                          LIVE
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 tabular-nums">{ch.viewerCount} in</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clickable Participants in Current Room */}
          <div>
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <Users className="h-3 w-3" />
                In current room ({participants.length})
              </span>
            </div>
            {participants.length === 0 ? (
              <p className="px-2 text-xs text-slate-500">No participants connected yet.</p>
            ) : (
              <div className="space-y-1">
                {participants.map(person => (
                  <div
                    key={person.id}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-white/[0.05] transition"
                  >
                    <UserAvatarBadge
                      profileId={person.profileId}
                      name={person.username}
                      avatarColor={person.avatarColor}
                      subtitle={`${person.isHost ? 'Host' : person.isBot ? 'Companion' : person.role} · ${person.tagline}`}
                      size="md"
                      nameClassName="text-xs font-medium text-slate-200"
                      fallback={{
                        role: person.role,
                        tagline: person.tagline,
                        isRegistered: person.isRegistered,
                      }}
                    />
                    {person.isBot && (
                      <span className="rounded border border-white/10 bg-[#0B0F17] px-1 py-px text-[9px] font-medium text-slate-400 shrink-0 ml-1.5">
                        Bot
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
