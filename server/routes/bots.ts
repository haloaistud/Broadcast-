import { Router, type Request, type Response } from 'express';
import type { Server } from 'socket.io';
import type { BotRole } from '../../src/types/studio';
import { requireCreatorProfile } from '../store';
import { emitChannelPresence } from '../realtime';
import {
  clearRoomSlowMode,
  generateUxFrictionSummary,
  getBotDashboardSnapshot,
  liftTempMute,
  notifyBotsUpdated,
  resetOrchestratorCircuit,
  resolveEscalationTicket,
  rollbackPersonaConfig,
  runCappedBanterExchange,
  runErrorCorrection,
  triggerBotEngagement,
  updateOrchestratorSettings,
  updatePersonaConfig,
} from '../botOrchestrator';

const VALID_BOT_ROLES: BotRole[] = ['npc_admin', 'npc_user', 'npc_mod', 'npc_ux'];

function isValidBotRole(value: unknown): value is BotRole {
  return typeof value === 'string' && VALID_BOT_ROLES.includes(value as BotRole);
}

function requireBotAdmin(req: Request, res: Response): boolean {
  const authUser = (req as any).authUser;
  if (!authUser?.isAdmin) {
    res.status(403).json({
      error: 'Only platform administrators can modify bot orchestrator controls.',
    });
    return false;
  }
  return true;
}

export function createBotsRouter(io: Server): Router {
  const router = Router();

  router.get('/bots/dashboard', requireCreatorProfile, (_req: Request, res: Response) => {
    res.json(getBotDashboardSnapshot(io));
  });

  router.patch('/bots/settings', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    updateOrchestratorSettings(req.body || {});
    // Refresh participant rosters so minimal Bot tags appear/disappear immediately
    for (const ch of getBotDashboardSnapshot(io).channels) {
      emitChannelPresence(io, ch.id);
    }
    notifyBotsUpdated(io);
    res.json(getBotDashboardSnapshot(io));
  });

  router.patch('/bots/personas/:role', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const { role } = req.params;
    if (!isValidBotRole(role)) {
      res.status(400).json({ error: 'Invalid bot role.' });
      return;
    }
    const actor = String((req as any).authUser?.displayName || 'Admin');
    const updated = updatePersonaConfig(
      role,
      {
        systemPrompt: req.body?.systemPrompt,
        tone: req.body?.tone,
        slangLevel: req.body?.slangLevel,
      },
      actor
    );
    notifyBotsUpdated(io);
    res.json({ persona: updated, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/personas/:role/rollback', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const { role } = req.params;
    if (!isValidBotRole(role)) {
      res.status(400).json({ error: 'Invalid bot role.' });
      return;
    }
    const version =
      typeof req.body?.version === 'number' ? req.body.version : undefined;
    const rolled = rollbackPersonaConfig(role, version);
    if (!rolled) {
      res.status(404).json({ error: 'No previous persona version available to restore.' });
      return;
    }
    notifyBotsUpdated(io);
    res.json({ persona: rolled, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/escalations/:id/resolve', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const decision = req.body?.decision === 'approve' ? 'approve' : 'dismiss';
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const actor = String((req as any).authUser?.displayName || 'Admin');
    const ticket = resolveEscalationTicket(io, String(req.params.id), decision, actor, note);
    if (!ticket) {
      res.status(404).json({ error: 'Escalation ticket not found.' });
      return;
    }
    res.json({ ticket, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/mutes/lift', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const muteId = String(req.body?.muteId || '').trim();
    if (!muteId || !liftTempMute(io, muteId)) {
      res.status(404).json({ error: 'Active mute not found.' });
      return;
    }
    res.json({ ok: true, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/slowmode/clear', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const channelId = String(req.body?.channelId || '').trim();
    if (!channelId) {
      res.status(400).json({ error: 'channelId is required.' });
      return;
    }
    clearRoomSlowMode(io, channelId);
    res.json({ ok: true, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/ux/summarize', requireCreatorProfile, async (_req: Request, res: Response) => {
    const summary = await generateUxFrictionSummary();
    notifyBotsUpdated(io);
    res.json({ summary, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/reset-circuit', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    resetOrchestratorCircuit();
    notifyBotsUpdated(io);
    res.json({ ok: true, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/error-correct', requireCreatorProfile, (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const report = runErrorCorrection(io);
    res.json({ report, snapshot: getBotDashboardSnapshot(io) });
  });

  router.post('/bots/test-banter', requireCreatorProfile, async (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const channelId = String(req.body?.channelId || 'main-stage').trim().slice(0, 64);
    try {
      const result = await runCappedBanterExchange(io, channelId);
      res.json({ ok: true, ...result, snapshot: getBotDashboardSnapshot(io) });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to run banter check.' });
    }
  });

  router.post('/bots/engage', requireCreatorProfile, async (req: Request, res: Response) => {
    if (!requireBotAdmin(req, res)) return;
    const channelId = String(req.body?.channelId || 'main-stage').trim().slice(0, 64);
    const role: BotRole = isValidBotRole(req.body?.role) ? req.body.role : 'npc_user';
    try {
      const result = await triggerBotEngagement(io, channelId, role);
      res.json({ ok: true, ...result, snapshot: getBotDashboardSnapshot(io) });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to trigger bot engagement.' });
    }
  });

  return router;
}
