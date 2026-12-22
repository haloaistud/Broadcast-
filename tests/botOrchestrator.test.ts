import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbh-bot-test-'));
process.env.DATA_DIR = tempDir;

// Dynamic imports ensure DATA_DIR is set before store/orchestrator resolve file paths
const store = await import('../server/store');
const bots = await import('../server/botOrchestrator');
const realtime = await import('../server/realtime');

function createMockIo() {
  const emitted: { room?: string; event: string; payload: any }[] = [];
  const sockets = new Map<string, any>();
  return {
    emitted,
    sockets: { sockets },
    to(room: string) {
      return {
        emit(event: string, payload: any) {
          emitted.push({ room, event, payload });
        },
      };
    },
    emit(event: string, payload: any) {
      emitted.push({ event, payload });
    },
  };
}

function createMockSocket(id: string, channelId = 'main-stage', username = 'Tester') {
  const events: { event: string; payload: any }[] = [];
  return {
    id,
    events,
    data: { activeChannelId: channelId, username, isAdmin: false },
    emit(event: string, payload: any) {
      events.push({ event, payload });
    },
    disconnect() {
      // No-op in unit test
    },
  };
}

describe('Main Admin Bot & 3-Tier Bot Orchestrator', () => {
  const io = createMockIo();

  before(() => {
    store.channels.set(
      'main-stage',
      store.createChannelRecord('main-stage', 'Main Channel', 'General', '', 'main', null)
    );
    store.channels.set(
      'side-room',
      store.createChannelRecord('side-room', 'Side Room', '#Podcasts', '', 'custom', null)
    );
    bots.loadBotOrchestratorState();
    bots.updateOrchestratorSettings({
      globalEnabled: true,
      rooms: {
        'main-stage': { npc_admin: true, npc_user: true, npc_mod: true, npc_ux: true },
      },
    });
  });

  after(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('enables Main Admin and all three bot tiers in Main Channel only by default', () => {
    assert.equal(bots.isBotEnabledInRoom('main-stage', 'npc_admin'), true);
    assert.equal(bots.isBotEnabledInRoom('main-stage', 'npc_user'), true);
    assert.equal(bots.isBotEnabledInRoom('main-stage', 'npc_mod'), true);
    assert.equal(bots.isBotEnabledInRoom('main-stage', 'npc_ux'), true);

    assert.equal(bots.isBotEnabledInRoom('side-room', 'npc_admin'), false);
    assert.equal(bots.isBotEnabledInRoom('side-room', 'npc_user'), false);
    assert.equal(bots.isBotEnabledInRoom('side-room', 'npc_mod'), false);
    assert.equal(bots.isBotEnabledInRoom('side-room', 'npc_ux'), false);

    assert.equal(bots.getBotParticipantsForChannel('main-stage').length, 4);
    assert.equal(bots.getBotParticipantsForChannel('side-room').length, 0);
  });

  it('excludes bot timestamps from human chat velocity metrics', () => {
    realtime.cleanMessageTimestamps();
    const beforeCount = realtime.buildPlatformAnalyticsPayload(io as any).chatVelocity;
    realtime.recordChatMessageTimestamp(true);
    const afterBot = realtime.buildPlatformAnalyticsPayload(io as any).chatVelocity;
    assert.equal(afterBot, beforeCount);

    realtime.recordChatMessageTimestamp(false);
    const afterHuman = realtime.buildPlatformAnalyticsPayload(io as any).chatVelocity;
    assert.equal(afterHuman, beforeCount + 1);
  });

  it('bypasses moderation rules for isBot: true messages (anti-loop rule)', () => {
    const sock = createMockSocket('sock-bot');
    for (let i = 0; i < 6; i++) {
      const res = bots.checkInboundChatModeration({
        io: io as any,
        socket: sock as any,
        channelId: 'main-stage',
        actorKey: 'bot:npc_user',
        username: 'Host Companion',
        text: 'Repeated bot line',
        isAdmin: false,
        isBot: true,
      });
      assert.equal(res.allowed, true);
    }
  });

  it('detects duplicate spam and applies a temporary mute that can be lifted', () => {
    const sock = createMockSocket('sock-spam', 'main-stage', 'Spammer');
    const params = {
      io: io as any,
      socket: sock as any,
      channelId: 'main-stage',
      actorKey: 'user-spam',
      username: 'Spammer',
      text: 'buy my promo link now',
      isAdmin: false,
      isBot: false,
    };

    assert.equal(bots.checkInboundChatModeration(params).allowed, true);
    assert.equal(bots.checkInboundChatModeration(params).allowed, true);
    const third = bots.checkInboundChatModeration(params);
    assert.equal(third.allowed, false);

    const snap = bots.getBotDashboardSnapshot(io as any);
    const mute = snap.mutes.find(m => m.targetKey === 'user-spam');
    assert.ok(mute, 'Expected temporary mute record to be created');

    assert.equal(bots.liftTempMute(io as any, mute.id), true);
    assert.equal(
      bots.getBotDashboardSnapshot(io as any).mutes.some(m => m.targetKey === 'user-spam'),
      false
    );
  });

  it('escalates severe violations to human review rather than permanent auto-ban', () => {
    const sock = createMockSocket('sock-sev', 'main-stage', 'FlaggedUser');
    const res = bots.checkInboundChatModeration({
      io: io as any,
      socket: sock as any,
      channelId: 'main-stage',
      actorKey: 'user-sev',
      username: 'FlaggedUser',
      text: 'i will kill you',
      isAdmin: false,
      isBot: false,
    });
    assert.equal(res.allowed, false);

    const ticket = bots
      .getBotDashboardSnapshot(io as any)
      .escalations.find(e => e.targetKey === 'user-sev');
    assert.ok(ticket);
    assert.equal(ticket.recommendedAction, 'human_ban_review');
    assert.equal(ticket.status, 'open');

    const resolved = bots.resolveEscalationTicket(io as any, ticket.id, 'dismiss', 'AdminTester');
    assert.equal(resolved?.status, 'dismissed');
  });

  it('logs UX friction events and delivers private tip cards', () => {
    const sock = createMockSocket('sock-ux', 'main-stage', 'NewHost');
    bots.triggerUxTipAndLog({
      socket: sock as any,
      channelId: 'main-stage',
      screen: 'broadcaster',
      intent: 'go_live',
      dropOffStep: 'exited_after_preview',
      resolution: 'inline_tip_shown',
      triggerType: 'abandoned_setup',
    });

    const tipEvt = sock.events.find(e => e.event === 'ux:tip');
    assert.ok(tipEvt, 'Expected private ux:tip event');
    assert.equal(
      bots.getBotDashboardSnapshot(io as any).uxEvents.some(e => e.intent === 'go_live'),
      true
    );
  });

  it('versions persona prompts and supports rollback', () => {
    const initial = bots
      .getBotDashboardSnapshot(io as any)
      .personas.find(p => p.role === 'npc_user')!;
    const updated = bots.updatePersonaConfig(
      'npc_user',
      { systemPrompt: 'Updated calm companion prompt', tone: 'concise' },
      'AdminTester'
    );
    assert.equal(updated.version, initial.version + 1);
    assert.equal(updated.systemPrompt, 'Updated calm companion prompt');

    const rolled = bots.rollbackPersonaConfig('npc_user');
    assert.ok(rolled);
    assert.equal(rolled.systemPrompt, initial.systemPrompt);
  });

  it('respects the global kill switch immediately', () => {
    bots.updateOrchestratorSettings({ globalEnabled: false });
    assert.equal(bots.isBotEnabledInRoom('main-stage', 'npc_admin'), false);
    assert.equal(bots.isBotEnabledInRoom('main-stage', 'npc_user'), false);
    assert.equal(bots.getBotParticipantsForChannel('main-stage').length, 0);
    assert.equal(bots.getBotDashboardSnapshot(io as any).health.mode, 'paused');

    bots.updateOrchestratorSettings({ globalEnabled: true });
    assert.equal(bots.isBotEnabledInRoom('main-stage', 'npc_user'), true);
  });

  it('runs Main Admin Bot error correction to clear orphaned rooms and store a report', () => {
    bots.updateOrchestratorSettings({
      rooms: {
        'ghost-room-deleted': { npc_admin: true, npc_user: true, npc_mod: true, npc_ux: true },
      },
    });
    const report = bots.runErrorCorrection(io as any);
    assert.equal(report.clearedOrphanRooms, 1);
    assert.ok(report.recoveredAt);
    assert.ok(report.summary.includes('Main Admin'));

    const snap = bots.getBotDashboardSnapshot(io as any);
    assert.equal(snap.lastErrorCorrection?.clearedOrphanRooms, 1);
    assert.equal('ghost-room-deleted' in snap.settings.rooms, false);
  });
});
