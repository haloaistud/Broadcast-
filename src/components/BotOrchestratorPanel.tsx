import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { BotPersonaConfig, BotRole } from '../types/studio';
import { readJsonSafe } from '../utils/format';

const ROLE_LABELS: Record<BotRole, string> = {
  npc_admin: 'Main Admin',
  npc_user: 'Host Companion',
  npc_mod: 'Room Moderator',
  npc_ux: 'Studio Guide',
};

export const BotOrchestratorPanel: React.FC = () => {
  const {
    botDashboard,
    setBotDashboard,
    refreshBotDashboard,
    actorHeaders,
    authUser,
    openUserProfile,
    notify,
  } = useStudio();

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [escalationFilter, setEscalationFilter] = useState<'open' | 'all'>('open');
  const [editingRole, setEditingRole] = useState<BotRole | null>(null);
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftTone, setDraftTone] = useState<BotPersonaConfig['tone']>('warm');
  const [draftSlang, setDraftSlang] = useState<BotPersonaConfig['slangLevel']>('none');
  const [budgetDraft, setBudgetDraft] = useState<string>('');
  const [cooldownDraft, setCooldownDraft] = useState<string>('');

  const isAdmin = Boolean(authUser?.isAdmin);

  useEffect(() => {
    refreshBotDashboard();
  }, [refreshBotDashboard]);

  useEffect(() => {
    if (botDashboard?.settings) {
      setBudgetDraft(String(botDashboard.settings.dailyAiLimit));
      setCooldownDraft(String(botDashboard.settings.perRoomCooldownSec));
    }
  }, [botDashboard?.settings?.dailyAiLimit, botDashboard?.settings?.perRoomCooldownSec]);

  const callBotApi = async (
    key: string,
    url: string,
    method: 'PATCH' | 'POST',
    body?: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusyKey(key);
    try {
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: {
          ...actorHeaders(),
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await readJsonSafe<any>(res);
      if (!res.ok) {
        notify(data?.error || 'Request failed.', 'error');
        return;
      }
      if (data?.snapshot) setBotDashboard(data.snapshot);
      else if (data?.settings) setBotDashboard(data);
      if (successMsg) notify(successMsg, 'success');
    } catch {
      notify('Network error communicating with Bot Orchestrator.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const filteredEscalations = useMemo(() => {
    const list = botDashboard?.escalations || [];
    return escalationFilter === 'open' ? list.filter(e => e.status === 'open') : list;
  }, [botDashboard?.escalations, escalationFilter]);

  if (!botDashboard) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-8 text-center text-xs text-slate-400">
        Loading bot orchestrator telemetry...
      </div>
    );
  }

  const {
    settings,
    budget,
    health,
    personas,
    mutes,
    slowModes,
    uxEvents,
    latestUxSummary,
    lastErrorCorrection,
    channels,
  } = botDashboard;
  const budgetPct =
    budget.dailyAiLimit > 0
      ? Math.min(100, Math.round((budget.usedToday / budget.dailyAiLimit) * 100))
      : 0;
  const openCount = botDashboard.escalations.filter(e => e.status === 'open').length;

  const startEditPersona = (persona: BotPersonaConfig) => {
    setEditingRole(persona.role);
    setDraftPrompt(persona.systemPrompt);
    setDraftTone(persona.tone);
    setDraftSlang(persona.slangLevel);
  };

  return (
    <div className="space-y-5">
      {/* Global Controls & Health Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#111827] p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-indigo-400" />
            <h2 className="font-heading text-sm font-bold text-white">Main Admin Bot &amp; Orchestrator</h2>
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                health.mode === 'hybrid'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : health.mode === 'paused'
                  ? 'border-red-500/30 bg-red-500/10 text-red-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {health.mode === 'hybrid'
                ? 'Hybrid AI Active'
                : health.mode === 'paused'
                ? 'Paused'
                : 'Deterministic Fallback'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Main Channel starts active by default; other channels stay off until enabled. Bots carry a minimal{' '}
            <span className="text-slate-200">Bot</span> tag and are excluded from human analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              disabled={busyKey === 'error-correct'}
              onClick={() =>
                callBotApi(
                  'error-correct',
                  '/api/bots/error-correct',
                  'POST',
                  {},
                  'Main Admin Bot error correction complete.'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {busyKey === 'error-correct' ? 'Checking...' : 'Run Error Correction'}
            </button>
          )}
          <button
            type="button"
            onClick={() => refreshBotDashboard()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.05]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            disabled={!isAdmin || busyKey === 'kill'}
            onClick={() =>
              callBotApi(
                'kill',
                '/api/bots/settings',
                'PATCH',
                { globalEnabled: !settings.globalEnabled },
                settings.globalEnabled ? 'All bots paused globally.' : 'Bot orchestrator resumed.'
              )
            }
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-45 ${
              settings.globalEnabled
                ? 'border border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {settings.globalEnabled ? 'Kill Switch (Pause All)' : 'Resume Orchestrator'}
          </button>
        </div>
      </div>

      {lastErrorCorrection && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/25 bg-[#111827] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-indigo-100 min-w-0">
            <ShieldCheck className="h-4 w-4 text-indigo-400 shrink-0" />
            <span className="truncate">{lastErrorCorrection.summary}</span>
          </div>
          <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
            {new Date(lastErrorCorrection.recoveredAt).toLocaleTimeString()}
          </span>
        </div>
      )}

      {!isAdmin && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-2.5 text-xs text-amber-200">
          Read-only view: sign in with a platform administrator account to change kill-switch, room toggles, personas, or moderation escalations.
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Daily Gemini Calls</div>
          <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
            {budget.usedToday} / {budget.dailyAiLimit}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#0B0F17]">
            <div
              className={`h-full transition-all ${
                budgetPct >= budget.alertThresholdPct ? 'bg-amber-400' : 'bg-indigo-500'
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <div className="mt-1 text-[10px] text-slate-500 tabular-nums">
            {budget.deterministicCountToday} deterministic actions · {budget.skippedBusyCount} skipped busy
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Open Escalations</div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-400 tabular-nums">{openCount}</div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {mutes.length} active mutes · {slowModes.length} slow-mode
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Queue &amp; Circuit</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-400 tabular-nums">
            {health.queueDepth} queued
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {health.consecutiveErrors} errors · Banter cap {health.banterTurnsUsed}/3
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">UX Friction Events</div>
          <div className="mt-1 font-mono text-xl font-bold text-indigo-300 tabular-nums">
            {uxEvents.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {health.geminiConfigured ? 'Gemini key ready' : 'Rule fallback mode'}
          </div>
        </div>
      </div>

      {/* Circuit Breaker Alert */}
      {(health.lastError || health.backoffUntil) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-[#111827] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-amber-200 min-w-0">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            <span className="truncate">
              {health.backoffUntil
                ? `Backoff active until ${new Date(health.backoffUntil).toLocaleTimeString()} · `
                : ''}
              {health.lastError}
            </span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => callBotApi('circuit', '/api/bots/reset-circuit', 'POST', {}, 'Circuit reset.')}
              className="rounded border border-amber-400/35 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/15"
            >
              Reset Circuit
            </button>
          )}
        </div>
      )}

      {/* Budget & Cooldown Settings + Per-Room Toggle Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
          <div className="border-b border-white/[0.08] px-4 py-3 flex items-center justify-between">
            <h3 className="font-heading text-sm font-bold text-white">Per-Room Activation Matrix</h3>
            <span className="text-[11px] text-slate-400">Main Channel defaults ON</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0B0F17] text-[11px] font-medium text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Channel</th>
                  <th className="px-3 py-2.5 text-center">Main Admin</th>
                  <th className="px-3 py-2.5 text-center">Companion</th>
                  <th className="px-3 py-2.5 text-center">Moderator</th>
                  <th className="px-3 py-2.5 text-center">Studio Guide</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {channels.map(ch => {
                  const cfg = settings.rooms[ch.id] || {
                    npc_admin: false,
                    npc_user: false,
                    npc_mod: false,
                    npc_ux: false,
                  };
                  const slow = slowModes.find(s => s.channelId === ch.id);
                  return (
                    <tr key={ch.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-white">{ch.name}</div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {ch.humanViewerCount} human viewers{slow ? ` · Slow-mode ${slow.seconds}s` : ''}
                        </div>
                      </td>
                      {(['npc_admin', 'npc_user', 'npc_mod', 'npc_ux'] as BotRole[]).map(role => (
                        <td key={role} className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={!isAdmin || busyKey === `${ch.id}:${role}`}
                            onClick={() =>
                              callBotApi(`${ch.id}:${role}`, '/api/bots/settings', 'PATCH', {
                                rooms: { [ch.id]: { [role]: !cfg[role] } },
                              })
                            }
                            aria-label={`Toggle ${ROLE_LABELS[role]} in ${ch.name}`}
                            className={`rounded border px-2 py-0.5 text-[11px] font-medium transition disabled:opacity-45 ${
                              cfg[role]
                                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                : 'border-white/10 bg-[#0B0F17] text-slate-500 hover:text-slate-300'
                            }`}
                          >
                            {cfg[role] ? 'On' : 'Off'}
                          </button>
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {slow && isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                callBotApi(
                                  `slow:${ch.id}`,
                                  '/api/bots/slowmode/clear',
                                  'POST',
                                  { channelId: ch.id },
                                  `Cleared slow-mode on ${ch.name}.`
                                )
                              }
                              className="rounded border border-amber-500/30 px-2 py-1 text-[10px] text-amber-300 hover:bg-amber-500/10"
                            >
                              Clear Slow-Mode
                            </button>
                          )}
                          {isAdmin && cfg.npc_user && (
                            <button
                              type="button"
                              disabled={busyKey === `banter:${ch.id}`}
                              onClick={() =>
                                callBotApi(
                                  `banter:${ch.id}`,
                                  '/api/bots/test-banter',
                                  'POST',
                                  { channelId: ch.id },
                                  'Triggered capped 2-turn check-in.'
                                )
                              }
                              className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[10px] text-slate-300 hover:text-white"
                            >
                              Test 2-Turn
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

        <form
          onSubmit={e => {
            e.preventDefault();
            if (!isAdmin) return;
            callBotApi(
              'limits',
              '/api/bots/settings',
              'PATCH',
              {
                dailyAiLimit: Number(budgetDraft),
                perRoomCooldownSec: Number(cooldownDraft),
              },
              'Budget and cooldown updated.'
            );
          }}
          className="xl:col-span-4 rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3"
        >
          <h3 className="font-heading text-sm font-bold text-white">Orchestrator Guardrails</h3>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Daily Gemini Call Budget</label>
            <input
              type="number"
              min={0}
              max={2000}
              value={budgetDraft}
              disabled={!isAdmin}
              onChange={e => setBudgetDraft(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-xs text-white tabular-nums disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Per-Room Cooldown (seconds)</label>
            <input
              type="number"
              min={5}
              max={600}
              value={cooldownDraft}
              disabled={!isAdmin}
              onChange={e => setCooldownDraft(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-xs text-white tabular-nums disabled:opacity-50"
            />
          </div>
          <div className="text-[11px] text-slate-500">
            Skips engagement replies above <span className="font-mono text-slate-300">{settings.busyChatMsgsPerMin}</span> msgs/min.
            Auto-ignores <span className="font-mono text-slate-300">isBot: true</span> messages.
          </div>
          {isAdmin && (
            <button
              type="submit"
              disabled={busyKey === 'limits'}
              className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              Save Guardrails
            </button>
          )}
        </form>
      </div>

      {/* Moderation Escalation Queue & Active Temporary Mutes */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
          <div className="border-b border-white/[0.08] px-4 py-3 flex items-center justify-between gap-2">
            <h3 className="font-heading text-sm font-bold text-white flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Moderation Escalation Queue
            </h3>
            <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0B0F17] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setEscalationFilter('open')}
                className={`rounded px-2 py-0.5 ${
                  escalationFilter === 'open' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                Open ({openCount})
              </button>
              <button
                type="button"
                onClick={() => setEscalationFilter('all')}
                className={`rounded px-2 py-0.5 ${
                  escalationFilter === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                All ({botDashboard.escalations.length})
              </button>
            </div>
          </div>

          {filteredEscalations.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              No {escalationFilter === 'open' ? 'open ' : ''}escalation tickets. Severe violations and @mod pings appear here for human review.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredEscalations.slice(0, 12).map(t => (
                <div key={t.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-white">{t.username}</span>
                      <span className="text-slate-500">· {t.channelName}</span>
                      <span
                        className={`rounded border px-1.5 py-px text-[10px] font-medium ${
                          t.severity === 'high'
                            ? 'border-red-500/35 bg-red-500/10 text-red-300'
                            : t.severity === 'medium'
                            ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                            : 'border-white/10 bg-[#0B0F17] text-slate-300'
                        }`}
                      >
                        {t.severity}
                      </span>
                      <span className="text-[10px] text-slate-500">{t.recommendedAction.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="text-xs text-slate-300 break-words">“{t.messageText}”</p>
                    <p className="text-[11px] text-slate-500">
                      {t.reason} · {new Date(t.createdAt).toLocaleTimeString()}
                    </p>
                  </div>
                  {t.status === 'open' && isAdmin ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          callBotApi(
                            `esc-a:${t.id}`,
                            `/api/bots/escalations/${t.id}/resolve`,
                            'POST',
                            { decision: 'approve' },
                            'Escalation approved.'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
                      >
                        <Check className="h-3 w-3" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          callBotApi(
                            `esc-d:${t.id}`,
                            `/api/bots/escalations/${t.id}/resolve`,
                            'POST',
                            { decision: 'dismiss' },
                            'Escalation dismissed.'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] capitalize text-slate-400 shrink-0">{t.status}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-4 rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
          <div className="border-b border-white/[0.08] px-4 py-3">
            <h3 className="font-heading text-sm font-bold text-white">Active Temporary Mutes ({mutes.length})</h3>
          </div>
          {mutes.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">No users are currently muted.</div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {mutes.map(m => (
                <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">{m.username}</div>
                    <div className="text-[11px] text-slate-400 truncate">{m.reason}</div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      Until {new Date(m.expiresAt).toLocaleTimeString()}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        callBotApi(
                          `lift:${m.id}`,
                          '/api/bots/mutes/lift',
                          'POST',
                          { muteId: m.id },
                          `Lifted mute for ${m.username}.`
                        )
                      }
                      className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-400/50 shrink-0"
                    >
                      Lift
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* UX Friction Audit Log & AI Summary */}
      <div className="rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
        <div className="border-b border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-sm font-bold text-white">UI/UX Friction Audit Log</h3>
            <p className="text-[11px] text-slate-400">
              Captured from abandoned setup, rage-clicks, failed taps, and help queries.
            </p>
          </div>
          <button
            type="button"
            disabled={busyKey === 'ux-sum'}
            onClick={() =>
              callBotApi(
                'ux-sum',
                '/api/bots/ux/summarize',
                'POST',
                undefined,
                'Generated UX friction summary.'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {busyKey === 'ux-sum' ? 'Summarizing...' : 'Summarize Friction'}
          </button>
        </div>

        {latestUxSummary && (
          <div className="border-b border-white/[0.06] bg-[#0B0F17] px-4 py-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">{latestUxSummary.headline}</span>
              <span className="text-[10px] text-slate-500">{latestUxSummary.source}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-slate-300">
              <div>
                <div className="text-slate-500 mb-0.5">Top Friction Points</div>
                {latestUxSummary.topFrictionPoints.map((p, i) => (
                  <div key={i}>· {p}</div>
                ))}
              </div>
              <div>
                <div className="text-slate-500 mb-0.5">Recommended Fixes</div>
                {latestUxSummary.recommendedFixes.map((f, i) => (
                  <div key={i}>· {f}</div>
                ))}
              </div>
            </div>
          </div>
        )}

        {uxEvents.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No UX friction events logged yet. Studio Guide records structured entries automatically as users navigate.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0B0F17] text-[11px] font-medium text-slate-400">
                <tr>
                  <th className="px-4 py-2">Screen</th>
                  <th className="px-4 py-2">Intent</th>
                  <th className="px-4 py-2">Drop-Off Step</th>
                  <th className="px-4 py-2">Resolution</th>
                  <th className="px-4 py-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {uxEvents.slice(0, 15).map(ev => (
                  <tr key={ev.id}>
                    <td className="px-4 py-2 font-medium text-white">{ev.screen}</td>
                    <td className="px-4 py-2 text-slate-300">{ev.intent}</td>
                    <td className="px-4 py-2 text-slate-400">{ev.dropOffStep}</td>
                    <td className="px-4 py-2 text-slate-300">{ev.resolution}</td>
                    <td className="px-4 py-2 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Versioned Persona Prompts */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {personas.map(p => {
          const isEditing = editingRole === p.role;
          return (
            <div key={p.role} className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-white truncate">{p.displayName}</span>
                    <span className="rounded border border-white/10 bg-[#0B0F17] px-1 py-px text-[9px] text-slate-400">
                      Bot
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {p.role} · v{p.version} · {p.tone}
                  </div>
                </div>
                {isAdmin && p.history.length > 0 && !isEditing && (
                  <button
                    type="button"
                    onClick={() =>
                      callBotApi(
                        `rb:${p.role}`,
                        `/api/bots/personas/${p.role}/rollback`,
                        'POST',
                        {},
                        `Restored previous prompt for ${p.displayName}.`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Undo
                  </button>
                )}
              </div>

              {isEditing ? (
                <div className="space-y-2">
                  <textarea
                    rows={4}
                    value={draftPrompt}
                    onChange={e => setDraftPrompt(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] p-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={draftTone}
                      onChange={e => setDraftTone(e.target.value as BotPersonaConfig['tone'])}
                      className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="warm">Warm</option>
                      <option value="neutral">Neutral</option>
                      <option value="concise">Concise</option>
                      <option value="playful">Playful</option>
                    </select>
                    <select
                      value={draftSlang}
                      onChange={e => setDraftSlang(e.target.value as BotPersonaConfig['slangLevel'])}
                      className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="none">No slang</option>
                      <option value="light">Light slang</option>
                      <option value="casual">Casual</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingRole(null)}
                      className="rounded border border-white/10 px-2.5 py-1 text-[11px] text-slate-400"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        callBotApi(
                          `save:${p.role}`,
                          `/api/bots/personas/${p.role}`,
                          'PATCH',
                          { systemPrompt: draftPrompt, tone: draftTone, slangLevel: draftSlang },
                          `Saved ${p.displayName} v${p.version + 1}.`
                        );
                        setEditingRole(null);
                      }}
                      className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                    >
                      Save Version
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs leading-relaxed text-slate-300 line-clamp-4">{p.systemPrompt}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const id = botDashboard.identities.find(item => item.role === p.role);
                          openUserProfile(id?.id || `bot:${p.role}`, {
                            displayName: p.displayName,
                            avatarColor: id?.avatarColor,
                            tagline: id?.tagline,
                            bio: id?.bio,
                            favoriteTopic: id?.favoriteTopic,
                            createdAt: id?.createdAt,
                            isBot: true,
                            botRole: p.role,
                            isRegistered: true,
                          });
                        }}
                        className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[10px] font-medium text-slate-300 hover:border-indigo-400/40 hover:text-white"
                      >
                        Profile
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busyKey === `engage:${p.role}`}
                          onClick={() =>
                            callBotApi(
                              `engage:${p.role}`,
                              '/api/bots/engage',
                              'POST',
                              { channelId: 'main-stage', role: p.role },
                              `${p.displayName} engaged Main Channel.`
                            )
                          }
                          className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                        >
                          {busyKey === `engage:${p.role}` ? 'Sending...' : 'Engage'}
                        </button>
                      )}
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => startEditPersona(p)}
                        className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 shrink-0"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
