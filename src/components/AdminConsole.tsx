import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Bot, RefreshCw, Shield, Star, UserX } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { UserAvatarBadge } from './UserAvatarBadge';
import { formatDuration } from '../utils/format';

const BotOrchestratorPanel = lazy(() =>
  import('./BotOrchestratorPanel').then(m => ({ default: m.BotOrchestratorPanel }))
);

export const AdminConsole: React.FC = () => {
  const {
    platformStats,
    sessions,
    connectedUsers,
    channels,
    botDashboard,
    refreshAdminData,
    refreshBotDashboard,
    performAdminAction,
    socketId,
  } = useStudio();

  const [tab, setTab] = useState<'overview' | 'bots'>('overview');

  useEffect(() => {
    refreshAdminData();
    refreshBotDashboard();
  }, [refreshAdminData, refreshBotDashboard]);

  const history = platformStats?.viewershipHistory || [];
  const maxViewers = Math.max(1, ...history.map(h => h.viewers));
  const openEscalations =
    botDashboard?.escalations?.filter(e => e.status === 'open').length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white flex items-center gap-2">
            <Shield className="h-5 w-5 text-indigo-400" />
            Admin Operations Console
          </h1>
          <p className="text-xs text-slate-400">
            Real-time room telemetry, connected participant directory, and 3-tier bot orchestrator controls.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#111827] p-1">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                tab === 'overview' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Telemetry &amp; Users
            </button>
            <button
              type="button"
              onClick={() => setTab('bots')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                tab === 'bots' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              Bot Orchestrator
              {openEscalations > 0 && (
                <span className="font-mono text-[10px] text-amber-300 tabular-nums">
                  ({openEscalations})
                </span>
              )}
            </button>
          </div>
          {tab === 'overview' && (
            <button
              type="button"
              onClick={refreshAdminData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.06] shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Telemetry
            </button>
          )}
        </div>
      </div>

      {tab === 'bots' ? (
        <Suspense
          fallback={
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-8 text-center text-xs text-slate-400">
              Loading Bot Orchestrator...
            </div>
          }
        >
          <BotOrchestratorPanel />
        </Suspense>
      ) : (
        <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Real-Time Viewers</div>
          <div className="mt-1 font-heading text-2xl font-bold text-white tabular-nums">
            {platformStats?.realTimeViewers ?? connectedUsers.length}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {platformStats?.totalConnections ?? connectedUsers.length} active sockets
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Active Streams</div>
          <div className="mt-1 font-heading text-2xl font-bold text-indigo-400 tabular-nums">
            {platformStats?.activeStreams ?? channels.filter(c => c.isLive).length}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">{channels.length} total channels</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Chat Velocity</div>
          <div className="mt-1 font-heading text-2xl font-bold text-amber-400 tabular-nums">
            {platformStats?.chatVelocity ?? 0}
          </div>
          <div className="text-[11px] text-slate-500">messages / min</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Server Status</div>
          <div className="mt-1 font-heading text-2xl font-bold text-emerald-400">
            {platformStats?.platformHealth ?? 'Healthy'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Uptime {formatDuration(platformStats?.uptimeSeconds ?? 0)}
          </div>
        </div>
      </div>

      {/* Viewership History Bar Visualization */}
      <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-sm font-bold text-white">Live Connection Telemetry</h2>
          <span className="text-[11px] text-slate-400">Recent 5s samples</span>
        </div>
        <div className="flex items-end gap-1.5 h-28 pt-2">
          {history.length === 0 ? (
            <div className="text-xs text-slate-500 my-auto">Telemetry sampling in progress...</div>
          ) : (
            history.map((sample, idx) => {
              const heightPct = Math.max(10, Math.round((sample.viewers / maxViewers) * 100));
              return (
                <div
                  key={`${sample.timestamp}-${idx}`}
                  className="flex-1 flex flex-col items-center justify-end gap-1 h-full"
                  title={`${sample.viewers} viewers · ${sample.chatVelocity} msgs/min`}
                >
                  <div
                    className="w-full rounded-t bg-indigo-500/75 hover:bg-indigo-400 transition-all"
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Connected Users Table with Clickable Profile Cards */}
      <div className="rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
        <div className="border-b border-white/[0.08] px-4 py-3 flex items-center justify-between">
          <h2 className="font-heading text-sm font-bold text-white">
            Connected Participants ({connectedUsers.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0B0F17] text-[11px] font-medium text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Participant</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Room</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {connectedUsers.map(u => {
                const isSelf = u.id === socketId;
                return (
                  <tr key={u.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <UserAvatarBadge
                        profileId={u.profileId}
                        name={u.username}
                        avatarColor={u.avatarColor}
                        subtitle={u.tagline}
                        size="md"
                        nameClassName="font-semibold text-white"
                        fallback={{
                          role: u.role,
                          tagline: u.tagline,
                          isRegistered: u.isRegistered,
                          activeChannelId: u.activeChannelId,
                          activeChannelName: u.activeChannelName,
                        }}
                      />
                    </td>
                    <td className="px-4 py-3 capitalize text-indigo-300 font-medium">{u.role}</td>
                    <td className="px-4 py-3 text-slate-300">{u.activeChannelName}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => performAdminAction('promote', u.id)}
                          className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-400/50"
                        >
                          <Star className="h-3 w-3 text-amber-400" />
                          Promote
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => performAdminAction('kick', u.id)}
                            className="inline-flex items-center gap-1 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
                          >
                            <UserX className="h-3 w-3" />
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Past Broadcast Sessions */}
      <div className="rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
        <div className="border-b border-white/[0.08] px-4 py-3">
          <h2 className="font-heading text-sm font-bold text-white">Broadcast Session History</h2>
        </div>
        {sessions.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No completed live sessions recorded in this server run yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0B0F17] text-[11px] font-medium text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Session</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Duration</th>
                  <th className="px-4 py-2.5 text-right">Peak Viewers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {sessions.map(s => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-medium text-white">{s.title}</td>
                    <td className="px-4 py-2.5 text-slate-400 tabular-nums">{s.date}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums">{s.duration}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-indigo-300 tabular-nums">
                      {s.peak_viewers}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
};
