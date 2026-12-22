import fs from 'fs';
import path from 'path';
import type { Server, Socket } from 'socket.io';
import type {
  BotBudgetState,
  BotDashboardSnapshot,
  BotErrorCorrectionReport,
  BotHealthState,
  BotIdentity,
  BotOrchestratorSettings,
  BotPersonaConfig,
  BotRole,
  ChatMessage,
  ModerationEscalationTicket,
  ModerationMuteRecord,
  PublicUserProfile,
  RoomBotConfig,
  RoomParticipant,
  RoomSlowModeState,
  UserModerationState,
  UXFrictionEvent,
  UXFrictionSummary,
  UXTipCard,
} from '../src/types/studio';
import { channels, DATA_DIR } from './store';
import { getGeminiClient } from './gemini';

const BOT_STATE_FILE = path.join(DATA_DIR, 'bot-orchestrator.json');
const MAX_MEMORY_MESSAGES = 20;
const MAX_ESCALATIONS = 100;
const MAX_UX_EVENTS = 200;
const MAX_BANTER_TURNS = 3;

function resolveMainAdminBotName(): string {
  const configured = (process.env.MAIN_ADMIN_BOT_NAME || 'Main Admin').trim();
  return (configured || 'Main Admin').slice(0, 40);
}

const DEFAULT_ROOM_CONFIG: RoomBotConfig = {
  npc_admin: false,
  npc_user: false,
  npc_mod: false,
  npc_ux: false,
};

const ALL_BOT_ROLES: BotRole[] = ['npc_admin', 'npc_user', 'npc_mod', 'npc_ux'];

export const BOT_IDENTITIES: Record<BotRole, BotIdentity> = {
  npc_admin: {
    id: 'bot:npc_admin',
    role: 'npc_admin',
    displayName: resolveMainAdminBotName(),
    avatarColor: '#3730a3',
    tagline: 'Platform Operations · Broadcast Systems Admin',
    bio: 'Automated studio administrator overseeing live room health, tier coordination, and self-healing error checks across Superstar Broadcast Hub.',
    favoriteTopic: '#TechTalks',
    links: {},
    createdAt: '2025-01-10T12:00:00.000Z',
    isBot: true,
    allowedActions: ['orchestrate_tiers', 'error_correction', 'health_audit', 'clear_stale_state'],
  },
  npc_user: {
    id: 'bot:npc_user',
    role: 'npc_user',
    displayName: 'Host Companion',
    avatarColor: '#0f766e',
    tagline: 'Regular listener · Culture & Late-Night Live Streams',
    bio: 'Always tuned into the Main Channel for breaking urban podcasts, live DJ sets, and Q&A drops. Happy to welcome newcomers and spark conversation.',
    favoriteTopic: '#Podcasts',
    links: {},
    createdAt: '2025-02-04T15:30:00.000Z',
    isBot: true,
    allowedActions: ['post_chat', 'react', 'vote_poll'],
  },
  npc_mod: {
    id: 'bot:npc_mod',
    role: 'npc_mod',
    displayName: 'Room Moderator',
    avatarColor: '#b45309',
    tagline: 'Community Safety · Calm & Fair Moderation',
    bio: 'Keeping broadcasts welcoming and spam-free. Tag @mod anytime for questions about room rules, slow-mode, or escalation to the human admin team.',
    favoriteTopic: '#LiveMusic',
    links: {},
    createdAt: '2025-01-22T09:15:00.000Z',
    isBot: true,
    allowedActions: ['warn', 'slow_mode', 'temp_mute', 'escalate_ticket'],
  },
  npc_ux: {
    id: 'bot:npc_ux',
    role: 'npc_ux',
    displayName: 'Studio Guide',
    avatarColor: '#4f46e5',
    tagline: 'Onboarding Helper · Audio & Stream Setup Tips',
    bio: 'Here to help you navigate Broadcaster Studio, Podcast Channels, Polls & Q&A, and live audio cues without interrupting your playback.',
    favoriteTopic: '#Gaming',
    links: {},
    createdAt: '2025-03-01T18:45:00.000Z',
    isBot: true,
    allowedActions: ['private_tip_card', 'log_ux_event'],
  },
};

const BOT_PUBLIC_ROLE_LABEL: Record<BotRole, string> = {
  npc_admin: 'admin',
  npc_user: 'listener',
  npc_mod: 'moderator',
  npc_ux: 'guide',
};

export function getBotPublicProfile(profileId: string): PublicUserProfile | null {
  const role = ALL_BOT_ROLES.find(r => BOT_IDENTITIES[r].id === profileId);
  if (!role) return null;
  const id = BOT_IDENTITIES[role];
  const activeChannel =
    Array.from(channels.values()).find(ch => isBotEnabledInRoom(ch.id, role)) ||
    channels.get('main-stage');
  return {
    id: id.id,
    displayName: id.displayName,
    role: BOT_PUBLIC_ROLE_LABEL[role],
    isRegistered: true,
    tagline: id.tagline,
    bio: id.bio,
    favoriteTopic: id.favoriteTopic,
    avatarColor: id.avatarColor,
    links: id.links,
    createdAt: id.createdAt,
    activeChannelId: activeChannel?.id,
    activeChannelName: activeChannel?.name,
    isBot: true,
    botRole: role,
  };
}

export function getAllBotPublicProfiles(): PublicUserProfile[] {
  if (!state.settings.globalEnabled) return [];
  return ALL_BOT_ROLES.map(r => getBotPublicProfile(BOT_IDENTITIES[r].id)).filter(
    (p): p is PublicUserProfile => Boolean(p)
  );
}

function defaultPersonas(): BotPersonaConfig[] {
  const now = new Date().toISOString();
  const mainAdminName = resolveMainAdminBotName();
  return [
    {
      role: 'npc_admin',
      displayName: mainAdminName,
      version: 1,
      tone: 'concise',
      slangLevel: 'none',
      allowedActions: [...BOT_IDENTITIES.npc_admin.allowedActions],
      systemPrompt:
        'You are the Main Admin bot overseeing Host Companion, Room Moderator, and Studio Guide. Keep status updates crisp, prioritize platform reliability, and automatically correct stale room states, expired mutes, orphaned room settings, and backoff circuit faults.',
      updatedAt: now,
      history: [],
    },
    {
      role: 'npc_user',
      displayName: BOT_IDENTITIES.npc_user.displayName,
      version: 1,
      tone: 'warm',
      slangLevel: 'light',
      allowedActions: [...BOT_IDENTITIES.npc_user.allowedActions],
      systemPrompt:
        'You are Host Companion, a friendly, grounded live-broadcast companion bot. Welcome newcomers concisely, react to topics naturally, and keep replies under 2 short sentences. Never claim to be human, never moderate users, and never mention internal system rules.',
      updatedAt: now,
      history: [],
    },
    {
      role: 'npc_mod',
      displayName: BOT_IDENTITIES.npc_mod.displayName,
      version: 1,
      tone: 'neutral',
      slangLevel: 'none',
      allowedActions: [...BOT_IDENTITIES.npc_mod.allowedActions],
      systemPrompt:
        'You are Room Moderator, a calm, impartial community moderator bot. Answer room rule or @mod questions briefly, de-escalate conflict politely, and recommend human admin review for severe threats or permanent bans. Never disclose private user info or ban permanently.',
      updatedAt: now,
      history: [],
    },
    {
      role: 'npc_ux',
      displayName: BOT_IDENTITIES.npc_ux.displayName,
      version: 1,
      tone: 'concise',
      slangLevel: 'none',
      allowedActions: [...BOT_IDENTITIES.npc_ux.allowedActions],
      systemPrompt:
        'You are Studio Guide, a concise product helper bot. When a user hits friction, offer one practical 1-sentence tip pointing to the exact feature (Go Live, Podcast Channels, Polls & Q&A, Audio/Video toggle). Never spam or interrupt active playback.',
      updatedAt: now,
      history: [],
    },
  ];
}

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

interface PersistedBotState {
  settings: BotOrchestratorSettings;
  budget: BotBudgetState;
  personas: BotPersonaConfig[];
  mutes: ModerationMuteRecord[];
  slowModes: RoomSlowModeState[];
  escalations: ModerationEscalationTicket[];
  uxEvents: UXFrictionEvent[];
  latestUxSummary: UXFrictionSummary | null;
  lastErrorCorrection: BotErrorCorrectionReport | null;
}

const DEFAULT_SETTINGS: BotOrchestratorSettings = {
  globalEnabled: true,
  dailyAiLimit: 60,
  perRoomCooldownSec: 25,
  busyChatMsgsPerMin: 12,
  idleCheckInSec: 300,
  slowModeDefaultSec: 10,
  rooms: {
    'main-stage': {
      npc_admin: true,
      npc_user: true,
      npc_mod: true,
      npc_ux: true,
    },
  },
};

let state: PersistedBotState = {
  settings: structuredClone(DEFAULT_SETTINGS),
  budget: {
    dateUtc: todayUtcKey(),
    dailyAiLimit: DEFAULT_SETTINGS.dailyAiLimit,
    usedToday: 0,
    deterministicCountToday: 0,
    skippedBusyCount: 0,
    alertThresholdPct: 80,
  },
  personas: defaultPersonas(),
  mutes: [],
  slowModes: [],
  escalations: [],
  uxEvents: [],
  latestUxSummary: null,
  lastErrorCorrection: null,
};

// Ephemeral runtime orchestrator memory & queue state
const roomHumanMemory = new Map<string, { username: string; text: string; at: number }[]>();
const roomHumanTimestamps = new Map<string, number[]>();
const roomLastBotAt = new Map<string, number>();
const roomLastHumanActivityAt = new Map<string, number>();
const userRecentMessages = new Map<string, { text: string; at: number }[]>();
const userLastSentAt = new Map<string, number>();
const userLastTipAt = new Map<string, number>();
const pendingTimers = new Set<NodeJS.Timeout>();

const healthState = {
  consecutiveErrors: 0,
  lastError: null as string | null,
  lastErrorAt: null as string | null,
  backoffUntilMs: 0,
  lastAiCallAt: null as string | null,
  banterTurnsUsed: 0,
};

let idleInterval: NodeJS.Timeout | null = null;
let boundIo: Server | null = null;

// Deterministic moderation & help lexicons
const HIGH_SEVERITY_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(kill yourself|kys|i will kill you|doxx?\s+you|swat\s+you)\b/i, reason: 'Severe threat or self-harm language' },
  { pattern: /\b(csam|child porn|bomb threat)\b/i, reason: 'Critical safety violation' },
];

const MEDIUM_SEVERITY_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(free crypto|guaranteed 100%|send btc|dm me for profit|click this link now)\b/i, reason: 'Suspected scam or spam solicitation' },
  { pattern: /\b(f+u+c+k\s+you|piece of shit|retard|shut the f+u+c+k up)\b/i, reason: 'Abusive or harassing language' },
  { pattern: /(https?:\/\/\S+){2,}/i, reason: 'Multiple unsolicited links' },
];

const HELP_QUERY_PATTERNS: { pattern: RegExp; screen: string; intent: string; title: string; message: string; actionLabel: string; actionTarget: UXTipCard['actionTarget'] }[] = [
  {
    pattern: /\b(where|how)\b.*\b(go live|start stream|broadcast|camera|mic)\b/i,
    screen: 'stage',
    intent: 'start_broadcast',
    title: 'Go Live in Broadcaster Studio',
    message: 'Sign in with a creator profile, switch to Broadcaster Studio in the top bar, preview your camera or screen, and click Go Live Now.',
    actionLabel: 'Open Studio',
    actionTarget: 'broadcaster',
  },
  {
    pattern: /\b(where|how)\b.*\b(podcast|rss|episode|audio channel)\b/i,
    screen: 'stage',
    intent: 'find_podcasts',
    title: 'Real Podcast Channels Ready',
    message: 'Open the Podcasts tab to browse live RSS shows, add new podcast feeds, or save episodes to your studio library.',
    actionLabel: 'Open Podcasts',
    actionTarget: 'podcasts',
  },
  {
    pattern: /\b(where|how)\b.*\b(poll|q&a|question|vote)\b/i,
    screen: 'stage',
    intent: 'find_polls_qa',
    title: 'Polls & Q&A Panel',
    message: 'Switch the chat sidebar tab from Chat to Polls & Q&A to vote in live polls or submit and upvote questions.',
    actionLabel: 'Back to Stage',
    actionTarget: 'stage',
  },
  {
    pattern: /\b(where|how)\b.*\b(menu|help|guide|support|faq|feedback)\b/i,
    screen: 'stage',
    intent: 'open_help_widget',
    title: 'Optional Help Guide',
    message: 'Open the Help widget in the bottom-left corner or the ? button in the top bar for quick navigation, FAQs, and feedback logging.',
    actionLabel: 'Open Help Guide',
    actionTarget: 'help',
  },
];

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeStateAtomic() {
  ensureDirs();
  const tmpPath = `${BOT_STATE_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, BOT_STATE_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    console.warn('[BotOrchestrator] Could not persist state:', err);
  }
}

export function loadBotOrchestratorState() {
  ensureDirs();
  const mainAdminName = resolveMainAdminBotName();
  BOT_IDENTITIES.npc_admin.displayName = mainAdminName;

  try {
    if (fs.existsSync(BOT_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BOT_STATE_FILE, 'utf8')) as Partial<PersistedBotState>;
      if (parsed?.settings) {
        const mergedRooms: Record<string, RoomBotConfig> = {
          'main-stage': { npc_admin: true, npc_user: true, npc_mod: true, npc_ux: true },
        };
        for (const [roomId, rawCfg] of Object.entries(parsed.settings.rooms || {})) {
          const fallbackAdmin = roomId === 'main-stage';
          const cfg = rawCfg as Partial<RoomBotConfig> | undefined;
          mergedRooms[roomId] = {
            npc_admin: typeof cfg?.npc_admin === 'boolean' ? cfg.npc_admin : fallbackAdmin,
            npc_user: typeof cfg?.npc_user === 'boolean' ? cfg.npc_user : roomId === 'main-stage',
            npc_mod: typeof cfg?.npc_mod === 'boolean' ? cfg.npc_mod : roomId === 'main-stage',
            npc_ux: typeof cfg?.npc_ux === 'boolean' ? cfg.npc_ux : roomId === 'main-stage',
          };
        }
        state.settings = {
          ...structuredClone(DEFAULT_SETTINGS),
          ...parsed.settings,
          rooms: mergedRooms,
        };
      }
      if (parsed?.budget) {
        state.budget = {
          ...state.budget,
          ...parsed.budget,
          dailyAiLimit: state.settings.dailyAiLimit,
        };
      }
      const defaults = defaultPersonas();
      if (Array.isArray(parsed?.personas) && parsed.personas.length > 0) {
        // Backfill npc_admin (or any missing role) when migrating from older 3-persona state files
        state.personas = ALL_BOT_ROLES.map(role => {
          const found = parsed.personas!.find(p => p.role === role);
          return found ? found : defaults.find(d => d.role === role)!;
        });
      }
      if (Array.isArray(parsed?.mutes)) state.mutes = parsed.mutes;
      if (Array.isArray(parsed?.slowModes)) state.slowModes = parsed.slowModes;
      if (Array.isArray(parsed?.escalations)) state.escalations = parsed.escalations.slice(0, MAX_ESCALATIONS);
      if (Array.isArray(parsed?.uxEvents)) state.uxEvents = parsed.uxEvents.slice(0, MAX_UX_EVENTS);
      if (parsed?.latestUxSummary) state.latestUxSummary = parsed.latestUxSummary;
      if (parsed?.lastErrorCorrection) state.lastErrorCorrection = parsed.lastErrorCorrection;
    }
  } catch (err) {
    console.warn('[BotOrchestrator] Could not load persisted state, using defaults:', err);
  }

  // Keep Main Admin persona display name synced with MAIN_ADMIN_BOT_NAME env var
  const adminPersona = state.personas.find(p => p.role === 'npc_admin');
  if (adminPersona) {
    adminPersona.displayName = mainAdminName;
  }

  const envLimit = Number(process.env.BOT_DAILY_AI_LIMIT);
  if (Number.isFinite(envLimit) && envLimit >= 0) {
    state.settings.dailyAiLimit = Math.min(2000, Math.round(envLimit));
  }
  const envCooldown = Number(process.env.BOT_COOLDOWN_SEC);
  if (Number.isFinite(envCooldown) && envCooldown >= 5) {
    state.settings.perRoomCooldownSec = Math.min(600, Math.round(envCooldown));
  }
  const envBusy = Number(process.env.BOT_BUSY_MSGS_PER_MIN);
  if (Number.isFinite(envBusy) && envBusy >= 3) {
    state.settings.busyChatMsgsPerMin = Math.min(120, Math.round(envBusy));
  }
  rollBudgetIfNeeded();
  pruneExpiredModeration();
}

function rollBudgetIfNeeded() {
  const today = todayUtcKey();
  if (state.budget.dateUtc !== today) {
    state.budget = {
      dateUtc: today,
      dailyAiLimit: state.settings.dailyAiLimit,
      usedToday: 0,
      deterministicCountToday: 0,
      skippedBusyCount: 0,
      alertThresholdPct: 80,
    };
    writeStateAtomic();
  }
  state.budget.dailyAiLimit = state.settings.dailyAiLimit;
}

function pruneExpiredModeration() {
  const now = Date.now();
  const prevMutes = state.mutes.length;
  const prevSlow = state.slowModes.length;
  state.mutes = state.mutes.filter(m => new Date(m.expiresAt).getTime() > now);
  state.slowModes = state.slowModes.filter(s => new Date(s.expiresAt).getTime() > now);
  if (state.mutes.length !== prevMutes || state.slowModes.length !== prevSlow) {
    writeStateAtomic();
  }
}

export function getRoomBotConfig(channelId: string): RoomBotConfig {
  const existing = state.settings.rooms[channelId];
  if (existing) return existing;
  // Main Channel defaults ON; every other channel defaults OFF until toggled
  if (channelId === 'main-stage') {
    return { npc_admin: true, npc_user: true, npc_mod: true, npc_ux: true };
  }
  return { ...DEFAULT_ROOM_CONFIG };
}

export function isBotEnabledInRoom(channelId: string, role: BotRole): boolean {
  if (!state.settings.globalEnabled) return false;
  const cfg = getRoomBotConfig(channelId);
  return Boolean(cfg[role]);
}

export function getBotParticipantsForChannel(channelId: string): RoomParticipant[] {
  if (!state.settings.globalEnabled) return [];
  const cfg = getRoomBotConfig(channelId);
  const result: RoomParticipant[] = [];
  ALL_BOT_ROLES.forEach(role => {
    if (cfg[role]) {
      const id = BOT_IDENTITIES[role];
      result.push({
        id: id.id,
        profileId: id.id,
        username: id.displayName,
        isHost: false,
        role: id.role,
        avatarColor: id.avatarColor,
        tagline: id.tagline,
        isRegistered: true,
        isBot: true,
        botRole: id.role,
      });
    }
  });
  return result;
}

function getPersona(role: BotRole): BotPersonaConfig {
  return state.personas.find(p => p.role === role) || defaultPersonas().find(p => p.role === role)!;
}

function recordHumanMessageMemory(channelId: string, username: string, text: string) {
  const now = Date.now();
  roomLastHumanActivityAt.set(channelId, now);

  const mem = roomHumanMemory.get(channelId) || [];
  mem.push({ username, text: text.slice(0, 260), at: now });
  if (mem.length > MAX_MEMORY_MESSAGES) mem.splice(0, mem.length - MAX_MEMORY_MESSAGES);
  roomHumanMemory.set(channelId, mem);

  const ts = (roomHumanTimestamps.get(channelId) || []).filter(t => now - t < 60_000);
  ts.push(now);
  roomHumanTimestamps.set(channelId, ts);
}

function getHumanChatVelocity(channelId: string): number {
  const now = Date.now();
  const ts = (roomHumanTimestamps.get(channelId) || []).filter(t => now - t < 60_000);
  roomHumanTimestamps.set(channelId, ts);
  return ts.length;
}

function canCallGemini(): boolean {
  rollBudgetIfNeeded();
  if (!state.settings.globalEnabled) return false;
  if (!process.env.GEMINI_API_KEY?.trim()) return false;
  if (state.budget.usedToday >= state.settings.dailyAiLimit) return false;
  if (Date.now() < healthState.backoffUntilMs) return false;
  return true;
}

function extractInteractionText(interaction: any): string {
  const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    const out = outputs[i];
    if (out?.type === 'text' && typeof out.text === 'string' && out.text.trim()) {
      return out.text.trim();
    }
  }
  if (typeof interaction?.output_text === 'string') return interaction.output_text.trim();
  return '';
}

function handleGeminiError(err: any) {
  healthState.consecutiveErrors += 1;
  healthState.lastError = String(err?.message || 'Gemini call failed').slice(0, 200);
  healthState.lastErrorAt = new Date().toISOString();
  const steps = [30_000, 60_000, 120_000, 300_000];
  const delayMs = steps[Math.min(healthState.consecutiveErrors - 1, steps.length - 1)];
  healthState.backoffUntilMs = Date.now() + delayMs;
  console.warn(`[BotOrchestrator] Gemini backoff ${delayMs / 1000}s:`, healthState.lastError);
}

async function callGeminiText(params: {
  systemInstruction: string;
  input: string;
  jsonSchema?: Record<string, unknown>;
}): Promise<string | null> {
  if (!canCallGemini()) return null;
  try {
    const ai = getGeminiClient();
    const request: Record<string, unknown> = {
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: params.systemInstruction,
      input: params.input,
    };
    if (params.jsonSchema) {
      request.response_format = params.jsonSchema;
    }
    const interaction = await ai.interactions.create(request as any);
    state.budget.usedToday += 1;
    healthState.lastAiCallAt = new Date().toISOString();
    healthState.consecutiveErrors = 0;
    healthState.lastError = null;
    healthState.backoffUntilMs = 0;
    writeStateAtomic();
    return extractInteractionText(interaction) || null;
  } catch (err) {
    handleGeminiError(err);
    return null;
  }
}

function postBotMessage(
  io: Server,
  channelId: string,
  role: BotRole,
  text: string,
  replyTo?: { username: string; text: string } | null
) {
  if (!state.settings.globalEnabled) return;
  if (!isBotEnabledInRoom(channelId, role)) return;
  const ch = channels.get(channelId);
  if (!ch) return;
  const identity = BOT_IDENTITIES[role];
  const cleanText = text.replace(/\s+/g, ' ').trim().slice(0, 360);
  if (!cleanText) return;

  const msg: ChatMessage = {
    id: `bot-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    channelId: ch.id,
    senderId: identity.id,
    senderProfileId: identity.id,
    senderAvatarColor: identity.avatarColor,
    username: identity.displayName,
    text: cleanText,
    type: 'viewer',
    timestamp: new Date().toISOString(),
    replyTo: replyTo || null,
    isBot: true,
    botRole: role,
  };

  ch.chatHistory.push(msg);
  if (ch.chatHistory.length > 50) ch.chatHistory.shift();
  roomLastBotAt.set(channelId, Date.now());
  // IMPORTANT: intentionally do NOT call recordChatMessageTimestamp() so bots never inflate chatVelocity analytics.
  io.to(`channel:${ch.id}`).emit('newMessage', msg);
}

function schedulePacedTask(minDelayMs: number, maxDelayMs: number, fn: () => Promise<void> | void) {
  const delay = Math.round(minDelayMs + Math.random() * Math.max(0, maxDelayMs - minDelayMs));
  const timer = setTimeout(async () => {
    pendingTimers.delete(timer);
    try {
      await fn();
    } catch (err) {
      console.warn('[BotOrchestrator] Queue task error:', err);
    }
  }, delay);
  pendingTimers.add(timer);
}

export function notifyBotsUpdated(io?: Server) {
  const target = io || boundIo;
  if (!target) return;
  for (const sock of target.sockets.sockets.values()) {
    if (sock.data?.authenticated && sock.data?.profileCompleted) {
      sock.emit('bots:updated', getBotDashboardSnapshot(target));
    }
  }
}

export function getUserModerationState(actorKey: string, channelId: string): UserModerationState {
  pruneExpiredModeration();
  const activeMute = state.mutes.find(m => m.targetKey === actorKey && m.channelId === channelId);
  const slow = state.slowModes.find(s => s.channelId === channelId);
  const lastSent = userLastSentAt.get(`${actorKey}:${channelId}`) || null;
  return {
    channelId,
    mutedUntil: activeMute ? new Date(activeMute.expiresAt).getTime() : null,
    muteReason: activeMute ? activeMute.reason : null,
    slowModeSec: slow ? slow.seconds : 0,
    slowModeUntil: slow ? new Date(slow.expiresAt).getTime() : null,
    lastSentAt: lastSent,
  };
}

function emitModerationState(sock: Socket, actorKey: string, channelId: string) {
  sock.emit('chat:moderation-state', getUserModerationState(actorKey, channelId));
}

function createEscalation(params: {
  channelId: string;
  targetKey: string;
  targetSocketId: string | null;
  username: string;
  messageText: string;
  reason: string;
  severity: 'low' | 'medium' | 'high';
  recommendedAction: 'warn' | 'temp_mute' | 'human_ban_review';
  source: 'deterministic' | 'gemini-4-hydrogen' | 'user_ping';
}): ModerationEscalationTicket {
  const ch = channels.get(params.channelId);
  const ticket: ModerationEscalationTicket = {
    id: `esc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    channelId: params.channelId,
    channelName: ch?.name || params.channelId,
    targetKey: params.targetKey,
    targetSocketId: params.targetSocketId,
    username: params.username,
    messageText: params.messageText.slice(0, 300),
    reason: params.reason.slice(0, 180),
    severity: params.severity,
    recommendedAction: params.recommendedAction,
    source: params.source,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  state.escalations.unshift(ticket);
  if (state.escalations.length > MAX_ESCALATIONS) {
    state.escalations = state.escalations.slice(0, MAX_ESCALATIONS);
  }
  writeStateAtomic();
  notifyBotsUpdated();
  return ticket;
}

function issueTempMute(params: {
  io: Server;
  socket: Socket;
  actorKey: string;
  username: string;
  channelId: string;
  durationSec: number;
  reason: string;
  issuedBy?: 'npc_mod' | 'admin';
}): ModerationMuteRecord {
  const ch = channels.get(params.channelId);
  const expiresAt = new Date(Date.now() + params.durationSec * 1000).toISOString();
  state.mutes = state.mutes.filter(m => !(m.targetKey === params.actorKey && m.channelId === params.channelId));
  const rec: ModerationMuteRecord = {
    id: `mute-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    targetKey: params.actorKey,
    targetSocketId: params.socket.id,
    username: params.username,
    channelId: params.channelId,
    channelName: ch?.name || params.channelId,
    reason: params.reason,
    expiresAt,
    createdAt: new Date().toISOString(),
    issuedBy: params.issuedBy || 'npc_mod',
  };
  state.mutes.unshift(rec);
  writeStateAtomic();
  emitModerationState(params.socket, params.actorKey, params.channelId);
  notifyBotsUpdated(params.io);
  return rec;
}

function enableSlowMode(io: Server, channelId: string, seconds: number, durationSec: number, reason: string) {
  const expiresAt = new Date(Date.now() + durationSec * 1000).toISOString();
  state.slowModes = state.slowModes.filter(s => s.channelId !== channelId);
  state.slowModes.unshift({ channelId, seconds, expiresAt, reason });
  writeStateAtomic();
  for (const sock of io.sockets.sockets.values()) {
    if (sock.data?.activeChannelId === channelId) {
      const actorKey = String(sock.data?.userId || sock.id);
      emitModerationState(sock, actorKey, channelId);
    }
  }
  notifyBotsUpdated(io);
}

/**
 * Deterministic-first moderation gate run BEFORE broadcasting any inbound human chat message.
 * Returns { allowed: false, reason } if blocked by mute, slow-mode, rate limit, duplicate spam, or severe rule hit.
 */
export function checkInboundChatModeration(params: {
  io: Server;
  socket: Socket;
  channelId: string;
  actorKey: string;
  username: string;
  text: string;
  isAdmin: boolean;
  isBot?: boolean;
}): { allowed: boolean; reason?: string } {
  // Hard guard: bot messages never loop through moderation triggers
  if (params.isBot) return { allowed: true };
  pruneExpiredModeration();

  const now = Date.now();
  const key = `${params.actorKey}:${params.channelId}`;

  // 1. Active mute check (applies even if mod bot is temporarily toggled off)
  const existingMute = state.mutes.find(m => m.targetKey === params.actorKey && m.channelId === params.channelId);
  if (existingMute && !params.isAdmin) {
    const remainingSec = Math.max(1, Math.ceil((new Date(existingMute.expiresAt).getTime() - now) / 1000));
    emitModerationState(params.socket, params.actorKey, params.channelId);
    return {
      allowed: false,
      reason: `You are temporarily muted for ${remainingSec}s (${existingMute.reason}).`,
    };
  }

  // 2. Active slow-mode check
  const slow = state.slowModes.find(s => s.channelId === params.channelId);
  if (slow && !params.isAdmin) {
    const lastSent = userLastSentAt.get(key) || 0;
    const waitMs = slow.seconds * 1000 - (now - lastSent);
    if (waitMs > 0) {
      const waitSec = Math.max(1, Math.ceil(waitMs / 1000));
      emitModerationState(params.socket, params.actorKey, params.channelId);
      return {
        allowed: false,
        reason: `Slow mode is active. Please wait ${waitSec}s before sending another message.`,
      };
    }
  }

  // Only run automated Room Moderator rules when npc_mod is enabled in this channel
  if (!isBotEnabledInRoom(params.channelId, 'npc_mod')) {
    userLastSentAt.set(key, now);
    return { allowed: true };
  }

  // Skip automated enforcement on platform admins
  if (params.isAdmin) {
    userLastSentAt.set(key, now);
    return { allowed: true };
  }

  // 3. Burst rate limit (4+ messages in 5s)
  const history = (userRecentMessages.get(key) || []).filter(h => now - h.at < 20_000);
  const last5sCount = history.filter(h => now - h.at < 5_000).length;
  const normalized = params.text.toLowerCase().replace(/\s+/g, ' ').trim();
  const duplicateCount = history.filter(h => h.text === normalized).length;

  history.push({ text: normalized, at: now });
  userRecentMessages.set(key, history.slice(-10));

  if (last5sCount >= 4) {
    state.budget.deterministicCountToday += 1;
    issueTempMute({
      io: params.io,
      socket: params.socket,
      actorKey: params.actorKey,
      username: params.username,
      channelId: params.channelId,
      durationSec: 60,
      reason: 'Rapid message flood detected',
    });
    enableSlowMode(params.io, params.channelId, state.settings.slowModeDefaultSec, 120, 'Chat burst protection');
    postBotMessage(
      params.io,
      params.channelId,
      'npc_mod',
      `${params.username}, please slow down—a 60s cooldown is active and room slow-mode (${state.settings.slowModeDefaultSec}s) is on briefly.`
    );
    return { allowed: false, reason: 'Muted briefly (60s) for rapid message flooding.' };
  }

  if (duplicateCount >= 2 && normalized.length >= 4) {
    state.budget.deterministicCountToday += 1;
    issueTempMute({
      io: params.io,
      socket: params.socket,
      actorKey: params.actorKey,
      username: params.username,
      channelId: params.channelId,
      durationSec: 45,
      reason: 'Repeated duplicate message',
    });
    postBotMessage(
      params.io,
      params.channelId,
      'npc_mod',
      `${params.username}, please avoid repeating the same message. Short 45s cooldown applied.`
    );
    return { allowed: false, reason: 'Muted briefly (45s) for duplicate spam.' };
  }

  // 4. Severe blocklist -> block, temp mute, and escalate for HUMAN admin ban review (never auto-ban!)
  for (const rule of HIGH_SEVERITY_PATTERNS) {
    if (rule.pattern.test(params.text)) {
      state.budget.deterministicCountToday += 1;
      issueTempMute({
        io: params.io,
        socket: params.socket,
        actorKey: params.actorKey,
        username: params.username,
        channelId: params.channelId,
        durationSec: 300,
        reason: rule.reason,
      });
      createEscalation({
        channelId: params.channelId,
        targetKey: params.actorKey,
        targetSocketId: params.socket.id,
        username: params.username,
        messageText: params.text,
        reason: rule.reason,
        severity: 'high',
        recommendedAction: 'human_ban_review',
        source: 'deterministic',
      });
      postBotMessage(
        params.io,
        params.channelId,
        'npc_mod',
        `Message held for safety review (${rule.reason}). A temporary 5-minute mute was applied pending admin review.`
      );
      return {
        allowed: false,
        reason: 'Message blocked for safety and escalated to a human moderator.',
      };
    }
  }

  // 5. Medium severity -> soft warning + escalation ticket
  for (const rule of MEDIUM_SEVERITY_PATTERNS) {
    if (rule.pattern.test(params.text)) {
      state.budget.deterministicCountToday += 1;
      createEscalation({
        channelId: params.channelId,
        targetKey: params.actorKey,
        targetSocketId: params.socket.id,
        username: params.username,
        messageText: params.text,
        reason: rule.reason,
        severity: 'medium',
        recommendedAction: 'temp_mute',
        source: 'deterministic',
      });
      schedulePacedTask(1500, 3000, () => {
        postBotMessage(
          params.io,
          params.channelId,
          'npc_mod',
          `Friendly reminder ${params.username}: please keep links and language respectful in chat.`
        );
      });
      userLastSentAt.set(key, now);
      return { allowed: true };
    }
  }

  userLastSentAt.set(key, now);
  return { allowed: true };
}

/**
 * Triggered after a valid human message is posted to the room.
 * Never invoked for messages with isBot: true.
 */
export function onHumanChatMessage(params: {
  io: Server;
  socket: Socket;
  channelId: string;
  actorKey: string;
  username: string;
  text: string;
  isBot?: boolean;
}) {
  if (params.isBot) return;
  if (!state.settings.globalEnabled) return;

  recordHumanMessageMemory(params.channelId, params.username, params.text);

  // 1. Check UX Guide help query trigger -> private inline tip card (does not spam public chat)
  if (isBotEnabledInRoom(params.channelId, 'npc_ux')) {
    for (const matcher of HELP_QUERY_PATTERNS) {
      if (matcher.pattern.test(params.text)) {
        triggerUxTipAndLog({
          socket: params.socket,
          channelId: params.channelId,
          screen: matcher.screen,
          intent: matcher.intent,
          dropOffStep: 'asked_in_chat',
          resolution: `Shown tip: ${matcher.title}`,
          triggerType: 'help_query',
          title: matcher.title,
          message: matcher.message,
          actionLabel: matcher.actionLabel,
          actionTarget: matcher.actionTarget,
        });
        break;
      }
    }
  }

  // 2. Check @mod ping -> Room Moderator responds (deterministic FAQ first, Gemini edge-case triage)
  if (/\B@mod\b/i.test(params.text) && isBotEnabledInRoom(params.channelId, 'npc_mod')) {
    schedulePacedTask(2000, 4500, async () => {
      const ticket = createEscalation({
        channelId: params.channelId,
        targetKey: params.actorKey,
        targetSocketId: params.socket.id,
        username: params.username,
        messageText: params.text,
        reason: 'Viewer pinged @mod for review',
        severity: 'low',
        recommendedAction: 'warn',
        source: 'user_ping',
      });

      const persona = getPersona('npc_mod');
      const aiRaw = await callGeminiText({
        systemInstruction: persona.systemPrompt,
        input: `A viewer named ${params.username} pinged @mod in room "${channels.get(params.channelId)?.name || params.channelId}". Message: "${params.text}". Reply briefly (1-2 sentences) acknowledging their ping and reminding them severe issues are reviewed by human admins.`,
      });
      if (aiRaw) {
        postBotMessage(params.io, params.channelId, 'npc_mod', aiRaw, {
          username: params.username,
          text: params.text.slice(0, 80),
        });
      } else {
        state.budget.deterministicCountToday += 1;
        writeStateAtomic();
        postBotMessage(
          params.io,
          params.channelId,
          'npc_mod',
          `Got your @mod ping, ${params.username} (ticket #${ticket.id.slice(-4)}). I logged it for our admin team and am keeping an eye on chat.`,
          { username: params.username, text: params.text.slice(0, 80) }
        );
      }
    });
    return;
  }

  // 3. Engagement NPC contextual reply (respects cooldown + busy-chat skip rule)
  if (!isBotEnabledInRoom(params.channelId, 'npc_user')) return;
  const now = Date.now();
  const lastBot = roomLastBotAt.get(params.channelId) || 0;
  if (now - lastBot < state.settings.perRoomCooldownSec * 1000) return;

  const velocity = getHumanChatVelocity(params.channelId);
  if (velocity >= state.settings.busyChatMsgsPerMin) {
    state.budget.skippedBusyCount += 1;
    writeStateAtomic();
    return;
  }

  const isGreeting = /\b(hi|hello|hey|yo|good (morning|afternoon|evening)|welcome)\b/i.test(params.text);
  const isQuestion = params.text.trim().endsWith('?');
  if (!isGreeting && !isQuestion) return;

  schedulePacedTask(2000, 6000, async () => {
    const ch = channels.get(params.channelId);
    if (!ch || !isBotEnabledInRoom(params.channelId, 'npc_user')) return;
    if (getHumanChatVelocity(params.channelId) >= state.settings.busyChatMsgsPerMin) {
      state.budget.skippedBusyCount += 1;
      return;
    }

    const mem = (roomHumanMemory.get(params.channelId) || []).slice(-16);
    const contextLines = mem.map(m => `${m.username}: ${m.text}`).join('\n');
    const persona = getPersona('npc_user');

    const aiReply = await callGeminiText({
      systemInstruction: persona.systemPrompt,
      input: [
        `Channel: ${ch.name} (${ch.topic}) · Live: ${ch.isLive ? 'Yes' : 'Standby'}${ch.hostName ? ` · Host: ${ch.hostName}` : ''}`,
        ch.activePoll ? `Active poll: ${ch.activePoll.question}` : '',
        `Recent chat:\n${contextLines}`,
        `Respond naturally in 1 short sentence to ${params.username}'s message.`,
      ]
        .filter(Boolean)
        .join('\n'),
    });

    if (aiReply) {
      postBotMessage(params.io, params.channelId, 'npc_user', aiReply);
    } else {
      state.budget.deterministicCountToday += 1;
      writeStateAtomic();
      const fallback = isGreeting
        ? `Hey ${params.username}, glad you're tuned into ${ch.name}!`
        : ch.isLive
        ? `Good question, ${params.username}—you can drop it in Polls & Q&A too so the host catches it.`
        : `Great question, ${params.username}! Feel free to share what you'd like to hear once we're live.`;
      postBotMessage(params.io, params.channelId, 'npc_user', fallback);
    }
  });
}

export function onStreamStarted(io: Server, channelId: string) {
  if (!isBotEnabledInRoom(channelId, 'npc_user')) return;
  const ch = channels.get(channelId);
  if (!ch) return;
  schedulePacedTask(2500, 5500, async () => {
    if (!isBotEnabledInRoom(channelId, 'npc_user')) return;
    io.to(`channel:${channelId}`).emit('newEmoji', {
      emoji: '🔥',
      channelId,
      reactionCount: ch.reactionCount,
      id: `bot-react-${Date.now()}`,
    });
    const persona = getPersona('npc_user');
    const aiReply = await callGeminiText({
      systemInstruction: persona.systemPrompt,
      input: `The host ${ch.hostName || 'Host'} just went live on "${ch.name}" about ${ch.topic}. Write 1 upbeat welcome sentence encouraging viewers to drop questions in Polls & Q&A.`,
    });
    if (aiReply) {
      postBotMessage(io, channelId, 'npc_user', aiReply);
    } else {
      state.budget.deterministicCountToday += 1;
      writeStateAtomic();
      postBotMessage(
        io,
        channelId,
        'npc_user',
        `We're live on ${ch.name}${ch.hostName ? ` with ${ch.hostName}` : ''}! Say hello or drop a question in Polls & Q&A anytime.`
      );
    }
  });
}

export function onHumanUserJoined(io: Server, channelId: string, username: string, isRegistered: boolean) {
  if (!isBotEnabledInRoom(channelId, 'npc_user')) return;
  if (!username || username.startsWith('Guest_')) return;
  const now = Date.now();
  const lastBot = roomLastBotAt.get(channelId) || 0;
  if (now - lastBot < state.settings.perRoomCooldownSec * 1000) return;
  if (getHumanChatVelocity(channelId) >= state.settings.busyChatMsgsPerMin) return;

  schedulePacedTask(2500, 5500, () => {
    const ch = channels.get(channelId);
    if (!ch || !isBotEnabledInRoom(channelId, 'npc_user')) return;
    state.budget.deterministicCountToday += 1;
    writeStateAtomic();
    postBotMessage(
      io,
      channelId,
      'npc_user',
      isRegistered
        ? `Welcome to ${ch.name}, ${username}!`
        : `Welcome in, ${username}! Enjoy the stream.`
    );
  });
}

export function onPollCreated(io: Server, channelId: string) {
  if (!isBotEnabledInRoom(channelId, 'npc_user')) return;
  const ch = channels.get(channelId);
  if (!ch?.activePoll) return;
  schedulePacedTask(3000, 6000, () => {
    const liveCh = channels.get(channelId);
    if (!liveCh?.activePoll || !isBotEnabledInRoom(channelId, 'npc_user')) return;
    // Engagement bot casts one clearly isolated poll nudge message (does not skew poll vote counts!)
    state.budget.deterministicCountToday += 1;
    writeStateAtomic();
    postBotMessage(
      io,
      channelId,
      'npc_user',
      `New poll is open: "${liveCh.activePoll.question}" — cast your vote in the Polls & Q&A tab!`
    );
  });
}

export function triggerUxTipAndLog(params: {
  socket: Socket;
  channelId: string;
  screen: string;
  intent: string;
  dropOffStep: string;
  resolution: string;
  triggerType: UXFrictionEvent['triggerType'];
  title?: string;
  message?: string;
  actionLabel?: string;
  actionTarget?: UXTipCard['actionTarget'];
}) {
  if (!isBotEnabledInRoom(params.channelId, 'npc_ux')) return;

  const event: UXFrictionEvent = {
    id: `ux-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    channelId: params.channelId,
    screen: params.screen.slice(0, 60),
    intent: params.intent.slice(0, 80),
    dropOffStep: params.dropOffStep.slice(0, 80),
    resolution: params.resolution.slice(0, 140),
    triggerType: params.triggerType,
    createdAt: new Date().toISOString(),
  };
  state.uxEvents.unshift(event);
  if (state.uxEvents.length > MAX_UX_EVENTS) {
    state.uxEvents = state.uxEvents.slice(0, MAX_UX_EVENTS);
  }
  state.budget.deterministicCountToday += 1;
  writeStateAtomic();

  // Throttle private tip card per socket + screen so tips never feel nagging
  const tipKey = `${params.socket.id}:${params.screen}:${params.intent}`;
  const lastTip = userLastTipAt.get(tipKey) || 0;
  if (Date.now() - lastTip > 45_000) {
    userLastTipAt.set(tipKey, Date.now());
    const defaults = buildDeterministicUxTip(params.triggerType, params.screen);
    const tip: UXTipCard = {
      id: `tip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: params.title || defaults.title,
      message: params.message || defaults.message,
      screen: params.screen,
      actionLabel: params.actionLabel ?? defaults.actionLabel,
      actionTarget: params.actionTarget ?? defaults.actionTarget,
      createdAt: new Date().toISOString(),
      source: 'deterministic',
    };
    params.socket.emit('ux:tip', tip);
  }

  notifyBotsUpdated();
}

function buildDeterministicUxTip(
  triggerType: UXFrictionEvent['triggerType'],
  screen: string
): { title: string; message: string; actionLabel?: string; actionTarget?: UXTipCard['actionTarget'] } {
  if (triggerType === 'abandoned_setup') {
    return {
      title: 'Need help going live?',
      message: 'You stepped away before starting your stream. Use Preview Feed in Broadcaster Studio to test audio and video before clicking Go Live Now.',
      actionLabel: 'Return to Studio',
      actionTarget: 'broadcaster',
    };
  }
  if (triggerType === 'rage_click') {
    return {
      title: 'Control acting slow?',
      message: `We noticed rapid clicks on ${screen}. If a stream or podcast is still connecting, try Reconnect Feed or switch between Video and Audio channels.`,
      actionLabel: 'Open Help Guide',
      actionTarget: 'help',
    };
  }
  if (triggerType === 'stream_error') {
    return {
      title: 'Quick recovery tip',
      message: 'Stream connection hit a snag. Click Reconnect Feed or switch to Audio Channel while bandwidth stabilizes.',
      actionLabel: 'Back to Stage',
      actionTarget: 'stage',
    };
  }
  return {
    title: 'Quick studio guide',
    message: 'Having trouble finding a feature? Open the Help Guide for one-click access to Live Stage, Broadcaster Studio, and Podcast Channels.',
    actionLabel: 'Open Help Guide',
    actionTarget: 'help',
  };
}

/**
 * Scripted two-host banter helper strictly capped at MAX_BANTER_TURNS (2-3 turns)
 * to demonstrate the no-bot-to-bot-loop guarantee.
 */
export async function runCappedBanterExchange(io: Server, channelId: string): Promise<{ turns: number }> {
  if (!state.settings.globalEnabled || !isBotEnabledInRoom(channelId, 'npc_user')) {
    throw new Error('Enable Host Companion in this room before running a banter check.');
  }
  const ch = channels.get(channelId);
  if (!ch) throw new Error('Channel not found.');

  const lines = [
    `Quick check-in on ${ch.name}—anyone tuning in for ${ch.topic || 'today’s show'}?`,
    isBotEnabledInRoom(channelId, 'npc_mod')
      ? 'Room is clear and rules are posted. Remember to tag @mod if anything needs a human look.'
      : 'Room is open—drop a topic idea in chat anytime!',
  ].slice(0, MAX_BANTER_TURNS);

  postBotMessage(io, channelId, 'npc_user', lines[0]);
  healthState.banterTurnsUsed = 1;
  schedulePacedTask(2000, 3200, () => {
    const secondRole: BotRole = isBotEnabledInRoom(channelId, 'npc_mod') ? 'npc_mod' : 'npc_user';
    postBotMessage(io, channelId, secondRole, lines[1]);
    healthState.banterTurnsUsed = 2;
    notifyBotsUpdated(io);
  });
  return { turns: lines.length };
}

/**
 * Triggers a realistic, profile-backed engagement check-in from a chosen bot role
 * (posts a contextual chat message plus a subtle floating stage reaction).
 */
export async function triggerBotEngagement(
  io: Server,
  channelId: string,
  role: BotRole = 'npc_user'
): Promise<{ role: BotRole; text: string; emoji: string }> {
  const ch = channels.get(channelId);
  if (!ch) throw new Error('Channel not found.');
  if (!state.settings.globalEnabled) {
    throw new Error('Resume the Bot Orchestrator before triggering engagement.');
  }
  if (!isBotEnabledInRoom(channelId, role)) {
    throw new Error(`Enable ${BOT_IDENTITIES[role].displayName} in ${ch.name} first.`);
  }

  const persona = getPersona(role);
  const emojiByRole: Record<BotRole, string> = {
    npc_admin: '🎙️',
    npc_user: '🔥',
    npc_mod: '👏',
    npc_ux: '❤️',
  };
  const fallbackByRole: Record<BotRole, string> = {
    npc_admin: `${ch.name} systems look smooth—enjoy the ${ch.isLive ? 'live stream' : 'cued podcast channels'} and reach out if you spot any glitches.`,
    npc_user: ch.cuedAudio
      ? `Vibing to ${ch.cuedAudio.showName} on the Audio Channel right now—what's everyone's take so far?`
      : `Good energy in ${ch.name}! Drop what topic or podcast you want cued up next.`,
    npc_mod: `Quick check-in from moderation: keep chat respectful and tag @mod if anything needs a closer look.`,
    npc_ux: `Tip: click any name in chat to inspect their profile, or open the Help guide anytime for quick studio shortcuts.`,
  };

  const mem = (roomHumanMemory.get(channelId) || []).slice(-10);
  const contextLines = mem.map(m => `${m.username}: ${m.text}`).join('\n');
  const aiText = await callGeminiText({
    systemInstruction: persona.systemPrompt,
    input: [
      `Channel: ${ch.name} (${ch.topic}) · Live: ${ch.isLive ? 'Yes' : 'Standby'}`,
      ch.cuedAudio ? `Cued podcast: ${ch.cuedAudio.title} (${ch.cuedAudio.showName})` : '',
      contextLines ? `Recent chat:\n${contextLines}` : '',
      'Write 1 short, natural, engaging sentence fitting your role and profile.',
    ]
      .filter(Boolean)
      .join('\n'),
  });

  const text = aiText || fallbackByRole[role];
  if (!aiText) {
    state.budget.deterministicCountToday += 1;
    writeStateAtomic();
  }

  const emoji = emojiByRole[role];
  io.to(`channel:${ch.id}`).emit('newEmoji', {
    emoji,
    channelId: ch.id,
    reactionCount: ch.reactionCount,
    id: `bot-react-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  });
  postBotMessage(io, ch.id, role, text);
  notifyBotsUpdated(io);
  return { role, text, emoji };
}

export async function generateUxFrictionSummary(): Promise<UXFrictionSummary> {
  const recent = state.uxEvents.slice(0, 40);
  if (recent.length === 0) {
    const empty: UXFrictionSummary = {
      headline: 'No UX friction events recorded yet.',
      topFrictionPoints: ['Zero failed taps, rage-clicks, or abandoned setup events logged so far.'],
      recommendedFixes: ['Keep Studio Guide enabled in Main Channel to capture real user friction.'],
      eventCount: 0,
      generatedAt: new Date().toISOString(),
      source: 'deterministic',
    };
    state.latestUxSummary = empty;
    writeStateAtomic();
    return empty;
  }

  const countsByScreen = new Map<string, number>();
  const countsByTrigger = new Map<string, number>();
  recent.forEach(ev => {
    countsByScreen.set(ev.screen, (countsByScreen.get(ev.screen) || 0) + 1);
    countsByTrigger.set(ev.triggerType, (countsByTrigger.get(ev.triggerType) || 0) + 1);
  });

  const aiRaw = await callGeminiText({
    systemInstruction:
      'You are a product UX analyst. Summarize user friction events into concise, actionable bullets. Return valid JSON only.',
    input: JSON.stringify(
      recent.map(r => ({
        screen: r.screen,
        intent: r.intent,
        dropOffStep: r.dropOffStep,
        triggerType: r.triggerType,
      }))
    ),
    jsonSchema: {
      type: 'object',
      properties: {
        headline: { type: 'string' },
        topFrictionPoints: { type: 'array', items: { type: 'string' } },
        recommendedFixes: { type: 'array', items: { type: 'string' } },
      },
      required: ['headline', 'topFrictionPoints', 'recommendedFixes'],
    },
  });

  if (aiRaw) {
    try {
      const parsed = JSON.parse(aiRaw);
      const summary: UXFrictionSummary = {
        headline: String(parsed.headline || `${recent.length} friction events reviewed`).slice(0, 140),
        topFrictionPoints: Array.isArray(parsed.topFrictionPoints)
          ? parsed.topFrictionPoints.map(String).slice(0, 4)
          : [],
        recommendedFixes: Array.isArray(parsed.recommendedFixes)
          ? parsed.recommendedFixes.map(String).slice(0, 4)
          : [],
        eventCount: recent.length,
        generatedAt: new Date().toISOString(),
        source: 'gemini-4-hydrogen',
      };
      state.latestUxSummary = summary;
      writeStateAtomic();
      return summary;
    } catch {
      // Fall through to deterministic summary
    }
  }

  const topScreen = Array.from(countsByScreen.entries()).sort((a, b) => b[1] - a[1])[0];
  const topTrigger = Array.from(countsByTrigger.entries()).sort((a, b) => b[1] - a[1])[0];
  state.budget.deterministicCountToday += 1;
  const fallback: UXFrictionSummary = {
    headline: `${recent.length} recent UX events · Hotspot: ${topScreen?.[0] || 'stage'} (${topScreen?.[1] || 0})`,
    topFrictionPoints: [
      `Most frequent friction type: ${topTrigger?.[0] || 'unknown'} (${topTrigger?.[1] || 0} events).`,
      `Most affected screen: ${topScreen?.[0] || 'stage'}.`,
    ],
    recommendedFixes: [
      'Clarify primary call-to-action labels on the most affected screen.',
      'Surface inline troubleshooting hints before users leave setup flows.',
    ],
    eventCount: recent.length,
    generatedAt: new Date().toISOString(),
    source: 'deterministic',
  };
  state.latestUxSummary = fallback;
  writeStateAtomic();
  return fallback;
}

// --- Admin control mutations ---

export function updateOrchestratorSettings(patch: Partial<BotOrchestratorSettings>) {
  if (typeof patch.globalEnabled === 'boolean') {
    state.settings.globalEnabled = patch.globalEnabled;
    if (!patch.globalEnabled) {
      pendingTimers.forEach(t => clearTimeout(t));
      pendingTimers.clear();
    }
  }
  if (typeof patch.dailyAiLimit === 'number' && Number.isFinite(patch.dailyAiLimit)) {
    state.settings.dailyAiLimit = Math.max(0, Math.min(2000, Math.round(patch.dailyAiLimit)));
    state.budget.dailyAiLimit = state.settings.dailyAiLimit;
  }
  if (typeof patch.perRoomCooldownSec === 'number' && Number.isFinite(patch.perRoomCooldownSec)) {
    state.settings.perRoomCooldownSec = Math.max(5, Math.min(600, Math.round(patch.perRoomCooldownSec)));
  }
  if (typeof patch.busyChatMsgsPerMin === 'number' && Number.isFinite(patch.busyChatMsgsPerMin)) {
    state.settings.busyChatMsgsPerMin = Math.max(3, Math.min(120, Math.round(patch.busyChatMsgsPerMin)));
  }
  if (typeof patch.idleCheckInSec === 'number' && Number.isFinite(patch.idleCheckInSec)) {
    state.settings.idleCheckInSec = Math.max(60, Math.min(3600, Math.round(patch.idleCheckInSec)));
  }
  if (typeof patch.slowModeDefaultSec === 'number' && Number.isFinite(patch.slowModeDefaultSec)) {
    state.settings.slowModeDefaultSec = Math.max(3, Math.min(120, Math.round(patch.slowModeDefaultSec)));
  }
  if (patch.rooms && typeof patch.rooms === 'object') {
    for (const [roomId, cfg] of Object.entries(patch.rooms)) {
      if (!cfg || typeof cfg !== 'object') continue;
      const existing = getRoomBotConfig(roomId);
      state.settings.rooms[roomId] = {
        npc_admin: typeof cfg.npc_admin === 'boolean' ? cfg.npc_admin : existing.npc_admin,
        npc_user: typeof cfg.npc_user === 'boolean' ? cfg.npc_user : existing.npc_user,
        npc_mod: typeof cfg.npc_mod === 'boolean' ? cfg.npc_mod : existing.npc_mod,
        npc_ux: typeof cfg.npc_ux === 'boolean' ? cfg.npc_ux : existing.npc_ux,
      };
    }
  }
  writeStateAtomic();
}

export function updatePersonaConfig(
  role: BotRole,
  patch: {
    systemPrompt?: string;
    tone?: BotPersonaConfig['tone'];
    slangLevel?: BotPersonaConfig['slangLevel'];
  },
  updatedBy: string
): BotPersonaConfig {
  const persona = getPersona(role);
  persona.history.unshift({
    version: persona.version,
    systemPrompt: persona.systemPrompt,
    tone: persona.tone,
    slangLevel: persona.slangLevel,
    updatedAt: persona.updatedAt,
    updatedBy,
  });
  if (persona.history.length > 10) persona.history = persona.history.slice(0, 10);

  if (typeof patch.systemPrompt === 'string' && patch.systemPrompt.trim()) {
    persona.systemPrompt = patch.systemPrompt.trim().slice(0, 1000);
  }
  if (patch.tone && ['warm', 'neutral', 'concise', 'playful'].includes(patch.tone)) {
    persona.tone = patch.tone;
  }
  if (patch.slangLevel && ['none', 'light', 'casual'].includes(patch.slangLevel)) {
    persona.slangLevel = patch.slangLevel;
  }
  persona.version += 1;
  persona.updatedAt = new Date().toISOString();
  writeStateAtomic();
  return persona;
}

export function rollbackPersonaConfig(role: BotRole, targetVersion?: number): BotPersonaConfig | null {
  const persona = getPersona(role);
  const target =
    typeof targetVersion === 'number'
      ? persona.history.find(h => h.version === targetVersion)
      : persona.history[0];
  if (!target) return null;

  persona.systemPrompt = target.systemPrompt;
  persona.tone = target.tone;
  persona.slangLevel = target.slangLevel;
  persona.version += 1;
  persona.updatedAt = new Date().toISOString();
  persona.history = persona.history.filter(h => h.version !== target.version);
  writeStateAtomic();
  return persona;
}

export function resolveEscalationTicket(
  io: Server,
  ticketId: string,
  decision: 'approve' | 'dismiss',
  resolvedBy: string,
  note?: string
): ModerationEscalationTicket | null {
  const ticket = state.escalations.find(e => e.id === ticketId);
  if (!ticket) return null;
  ticket.status = decision === 'approve' ? 'approved' : 'dismissed';
  ticket.resolvedAt = new Date().toISOString();
  ticket.resolvedBy = resolvedBy;
  ticket.resolutionNote = note ? note.slice(0, 200) : null;

  // Human admin approving a high-severity ban review disconnects the offending socket
  if (decision === 'approve' && ticket.recommendedAction === 'human_ban_review' && ticket.targetSocketId) {
    const sock = io.sockets.sockets.get(ticket.targetSocketId);
    if (sock) {
      sock.emit('serverError', {
        message: 'Removed from broadcast following human moderator review.',
      });
      sock.disconnect(true);
    }
  }
  writeStateAtomic();
  notifyBotsUpdated(io);
  return ticket;
}

export function liftTempMute(io: Server, muteId: string): boolean {
  const target = state.mutes.find(m => m.id === muteId);
  if (!target) return false;
  state.mutes = state.mutes.filter(m => m.id !== muteId);
  writeStateAtomic();
  if (target.targetSocketId) {
    const sock = io.sockets.sockets.get(target.targetSocketId);
    if (sock) emitModerationState(sock, target.targetKey, target.channelId);
  }
  notifyBotsUpdated(io);
  return true;
}

export function clearRoomSlowMode(io: Server, channelId: string): boolean {
  const had = state.slowModes.some(s => s.channelId === channelId);
  state.slowModes = state.slowModes.filter(s => s.channelId !== channelId);
  writeStateAtomic();
  for (const sock of io.sockets.sockets.values()) {
    if (sock.data?.activeChannelId === channelId) {
      const actorKey = String(sock.data?.userId || sock.id);
      emitModerationState(sock, actorKey, channelId);
    }
  }
  notifyBotsUpdated(io);
  return had;
}

export function resetOrchestratorCircuit() {
  healthState.consecutiveErrors = 0;
  healthState.lastError = null;
  healthState.lastErrorAt = null;
  healthState.backoffUntilMs = 0;
}

/**
 * Main Admin Bot automated error-correction sweep:
 * prunes expired mutes/slow-modes, clears orphaned room configs, and resets tripped circuit breakers.
 */
export function runErrorCorrection(io: Server): BotErrorCorrectionReport {
  const now = Date.now();
  const prevMutes = state.mutes.length;
  const prevSlow = state.slowModes.length;
  state.mutes = state.mutes.filter(m => new Date(m.expiresAt).getTime() > now);
  state.slowModes = state.slowModes.filter(s => new Date(s.expiresAt).getTime() > now);
  const prunedMutes = Math.max(0, prevMutes - state.mutes.length);
  const prunedSlowModes = Math.max(0, prevSlow - state.slowModes.length);

  let clearedOrphanRooms = 0;
  for (const roomId of Object.keys(state.settings.rooms)) {
    if (roomId !== 'main-stage' && !channels.has(roomId)) {
      delete state.settings.rooms[roomId];
      clearedOrphanRooms += 1;
    }
  }

  const circuitReset =
    healthState.consecutiveErrors > 0 ||
    healthState.lastError !== null ||
    healthState.backoffUntilMs > now;
  if (circuitReset) {
    resetOrchestratorCircuit();
  }

  const parts: string[] = [];
  if (prunedMutes > 0) parts.push(`pruned ${prunedMutes} expired mute${prunedMutes === 1 ? '' : 's'}`);
  if (prunedSlowModes > 0)
    parts.push(`cleared ${prunedSlowModes} expired slow-mode${prunedSlowModes === 1 ? '' : 's'}`);
  if (clearedOrphanRooms > 0)
    parts.push(`removed ${clearedOrphanRooms} orphaned room config${clearedOrphanRooms === 1 ? '' : 's'}`);
  if (circuitReset) parts.push('reset circuit breaker');

  const recoveredAt = new Date().toISOString();
  const summary =
    parts.length > 0
      ? `${BOT_IDENTITIES.npc_admin.displayName}: ${parts.join(', ')}.`
      : `${BOT_IDENTITIES.npc_admin.displayName}: all bot states healthy—no corrections needed.`;

  const report: BotErrorCorrectionReport = {
    prunedMutes,
    prunedSlowModes,
    clearedOrphanRooms,
    circuitReset,
    recoveredAt,
    summary,
  };

  state.lastErrorCorrection = report;
  writeStateAtomic();

  if (prunedMutes > 0 || prunedSlowModes > 0) {
    for (const sock of io.sockets.sockets.values()) {
      const chId = sock.data?.activeChannelId;
      if (chId) {
        const actorKey = String(sock.data?.userId || sock.id);
        emitModerationState(sock, actorKey, chId);
      }
    }
  }
  notifyBotsUpdated(io);
  return report;
}

export function getBotDashboardSnapshot(_io?: Server): BotDashboardSnapshot {
  rollBudgetIfNeeded();
  pruneExpiredModeration();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const inBackoff = Date.now() < healthState.backoffUntilMs;
  const budgetExhausted = state.budget.usedToday >= state.settings.dailyAiLimit;
  const mode: BotHealthState['mode'] = !state.settings.globalEnabled
    ? 'paused'
    : geminiConfigured && !inBackoff && !budgetExhausted
    ? 'hybrid'
    : 'deterministic-fallback';

  return {
    identities: Object.values(BOT_IDENTITIES),
    settings: {
      ...state.settings,
      rooms: Object.fromEntries(
        Array.from(channels.values()).map(ch => [ch.id, getRoomBotConfig(ch.id)])
      ),
    },
    budget: { ...state.budget },
    health: {
      queueDepth: pendingTimers.size,
      consecutiveErrors: healthState.consecutiveErrors,
      lastError: healthState.lastError,
      lastErrorAt: healthState.lastErrorAt,
      backoffUntil: inBackoff ? new Date(healthState.backoffUntilMs).toISOString() : null,
      mode,
      geminiConfigured,
      lastAiCallAt: healthState.lastAiCallAt,
      banterTurnsUsed: healthState.banterTurnsUsed,
    },
    personas: state.personas.map(p => ({ ...p, history: [...p.history] })),
    mutes: [...state.mutes],
    slowModes: [...state.slowModes],
    escalations: [...state.escalations],
    uxEvents: [...state.uxEvents],
    latestUxSummary: state.latestUxSummary,
    lastErrorCorrection: state.lastErrorCorrection,
    channels: Array.from(channels.values()).map(ch => ({
      id: ch.id,
      name: ch.name,
      isLive: ch.isLive,
      humanViewerCount: ch.viewerIds.size,
    })),
  };
}

export function startBotOrchestratorLoop(io: Server) {
  boundIo = io;
  loadBotOrchestratorState();
  if (idleInterval) clearInterval(idleInterval);

  idleInterval = setInterval(() => {
    if (!state.settings.globalEnabled) return;
    const now = Date.now();
    for (const ch of channels.values()) {
      if (!isBotEnabledInRoom(ch.id, 'npc_user')) continue;
      if (ch.viewerIds.size === 0 && !ch.isLive) continue;
      const lastHuman = roomLastHumanActivityAt.get(ch.id) || 0;
      const lastBot = roomLastBotAt.get(ch.id) || 0;
      if (
        now - lastHuman >= state.settings.idleCheckInSec * 1000 &&
        now - lastBot >= state.settings.idleCheckInSec * 1000 &&
        getHumanChatVelocity(ch.id) === 0
      ) {
        state.budget.deterministicCountToday += 1;
        writeStateAtomic();
        postBotMessage(
          io,
          ch.id,
          'npc_user',
          ch.isLive
            ? `Quiet chat moment on ${ch.name}—drop a reaction or submit a question in Polls & Q&A!`
            : `Welcome listeners hanging out in ${ch.name}. Explore live Podcast Channels while we wait for the next stream.`
        );
      }
    }
  }, 30_000);
}

export function stopBotOrchestratorLoop() {
  if (idleInterval) {
    clearInterval(idleInterval);
    idleInterval = null;
  }
  pendingTimers.forEach(t => clearTimeout(t));
  pendingTimers.clear();
}
