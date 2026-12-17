import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import type {
  AuthSession,
  BroadcastChannelRecord,
  BroadcastChannelState,
  BroadcastSession,
  ChannelGuest,
  LinkedGoogleChatSpace,
  PodcastEpisode,
  PodcastPlaylist,
  PublicUserProfile,
  UserAccount,
} from './types';
import {
  extractSessionToken,
  sanitizeHttpUrl,
  sanitizeProfileLinks,
  SESSION_TTL_MS,
  verifyCookieMutationOrigin,
} from './security';
import { verifyFirebaseIdToken } from './firebaseAdmin';

export const DATA_DIR =
  process.env.DATA_DIR ||
  (process.env.VERCEL ? '/tmp/superstar-hub-data' : path.join(process.cwd(), '.data'));

export const MEDIA_DIR = path.join(DATA_DIR, 'media');
const PODCASTS_FILE = path.join(DATA_DIR, 'podcasts.json');
const PLAYLISTS_FILE = path.join(DATA_DIR, 'playlists.json');
const CHANNELS_FILE = path.join(DATA_DIR, 'channels.json');
const BROADCAST_SESSIONS_FILE = path.join(DATA_DIR, 'broadcast-sessions.json');

export const usersByEmail = new Map<string, UserAccount>();
export const usersById = new Map<string, UserAccount>();
export const sessionsByToken = new Map<string, AuthSession>();
export const channels = new Map<string, BroadcastChannelRecord>();

export let podcastEpisodes: PodcastEpisode[] = [];
export let podcastPlaylists: PodcastPlaylist[] = [];
export let broadcastSessions: BroadcastSession[] = [];

const BOOTSTRAPPED_ADMIN_EMAIL = 'apollolenior@gmail.com';

function ensureDataDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

function writeJsonAtomic(filePath: string, payload: unknown) {
  ensureDataDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore temp cleanup failure
    }
    throw err;
  }
}

const GOOGLE_CHAT_SPACE_NAME_RE = /^spaces\/[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeGoogleChatSpace(raw: unknown): LinkedGoogleChatSpace | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { name?: unknown; displayName?: unknown };
  const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
  if (!GOOGLE_CHAT_SPACE_NAME_RE.test(name)) return null;
  const rawDisplay = typeof candidate.displayName === 'string' ? candidate.displayName.trim() : '';
  const displayName = (rawDisplay || name).slice(0, 128);
  return { name, displayName };
}

export function createChannelRecord(
  id: string,
  name: string,
  topic: string,
  hostName = '',
  slotType: 'main' | 'custom' = 'custom',
  hostProfileId: string | null = null,
  themeColor = '#f59e0b',
  scene = 'Video Channel: Main Cam',
  lowerThird?: { enabled: boolean; text: string },
  googleChatSpace: LinkedGoogleChatSpace | null = null
): BroadcastChannelRecord {
  return {
    id,
    name,
    topic,
    hostName,
    hostProfileId,
    slotType,
    broadcasterId: null,
    isLive: false,
    startTime: null,
    scene,
    lowerThird: lowerThird || { enabled: false, text: `${name} — Live Broadcast` },
    audioChannels: { hostMic: 80, micMuted: false },
    themeColor,
    viewerIds: new Set<string>(),
    peakViewers: 0,
    guests: new Map<string, ChannelGuest>(),
    reactionCount: 0,
    chatHistory: [],
    pinnedMessage: null,
    activePoll: null,
    googleChatSpace: sanitizeGoogleChatSpace(googleChatSpace),
  };
}

export function normalizePodcastEpisode(ep: any): PodcastEpisode {
  const likedBy = Array.isArray(ep?.likedBy) ? ep.likedBy.map(String) : [];
  const comments = Array.isArray(ep?.comments)
    ? ep.comments.map((c: any) => ({
        id: String(c.id || `cmt-${Date.now()}`),
        episodeId: String(c.episodeId || ep.id),
        authorId: String(c.authorId || 'guest'),
        authorName: String(c.authorName || 'Listener'),
        authorAvatarColor: /^#[0-9a-fA-F]{6}$/.test(String(c.authorAvatarColor || ''))
          ? c.authorAvatarColor
          : '#6366f1',
        text: String(c.text || '').slice(0, 400),
        createdAt: String(c.createdAt || new Date().toISOString()),
      }))
    : [];

  const audioUrlRaw = ep?.audioUrl ? String(ep.audioUrl).trim() : '';
  const safeAudioUrl =
    audioUrlRaw.startsWith('/api/media/')
      ? audioUrlRaw
      : sanitizeHttpUrl(audioUrlRaw) || undefined;

  return {
    id: String(ep.id),
    episodeNumber: Number(ep.episodeNumber) || 1,
    showName: String(ep.showName || 'Broadcast Studio').slice(0, 60),
    title: String(ep.title || 'Untitled Episode').slice(0, 140),
    host: String(ep.host || 'Creator').slice(0, 60),
    guest: String(ep.guest || 'Live Guest').slice(0, 60),
    topic: ['#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'].includes(ep.topic)
      ? ep.topic
      : '#Podcasts',
    publishedAt: String(ep.publishedAt || new Date().toISOString().split('T')[0]),
    durationSeconds: Math.max(10, Number(ep.durationSeconds) || 300),
    plays: Math.max(0, Number(ep.plays) || 0),
    likes: Math.max(Number(ep?.likes || 0), likedBy.length),
    likedBy,
    comments,
    coverUrl: String(ep.coverUrl || '/images/podcast_founders_desk_1796120451161.jpg'),
    summary: String(ep.summary || '').slice(0, 400),
    chapters: Array.isArray(ep.chapters) ? ep.chapters : [],
    transcriptExcerpt: String(ep.transcriptExcerpt || '').slice(0, 500),
    audioUrl: safeAudioUrl,
    sourceFeedUrl: ep.sourceFeedUrl ? sanitizeHttpUrl(ep.sourceFeedUrl) : undefined,
  };
}

export function loadAllStoredData() {
  ensureDataDirs();

  // Channels (always include 1 neutral Main Channel + real saved dynamic channels, zero mock channels)
  channels.set('main-stage', createChannelRecord('main-stage', 'Main Channel', 'General', '', 'main', null));
  try {
    if (fs.existsSync(CHANNELS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CHANNELS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        parsed.forEach((ch: any) => {
          if (ch && ch.id === 'main-stage') {
            const main = channels.get('main-stage');
            if (main && ch.googleChatSpace) {
              main.googleChatSpace = sanitizeGoogleChatSpace(ch.googleChatSpace);
            }
            return;
          }
          if (ch && ch.id && ch.name) {
            channels.set(
              String(ch.id),
              createChannelRecord(
                String(ch.id),
                String(ch.name).slice(0, 60),
                String(ch.topic || '#Podcasts').slice(0, 40),
                String(ch.hostName || '').slice(0, 40),
                'custom',
                ch.hostProfileId ? String(ch.hostProfileId) : null,
                /^#[0-9a-fA-F]{6}$/.test(String(ch.themeColor || '')) ? ch.themeColor : '#f59e0b',
                String(ch.scene || 'Video Channel: Main Cam').slice(0, 80),
                ch.lowerThird && typeof ch.lowerThird === 'object'
                  ? {
                      enabled: Boolean(ch.lowerThird.enabled),
                      text: String(ch.lowerThird.text || '').slice(0, 120),
                    }
                  : undefined,
                sanitizeGoogleChatSpace(ch.googleChatSpace)
              )
            );
          }
        });
      }
    }
  } catch (err) {
    console.warn('Could not load stored channels:', err);
  }

  // Podcasts (starts empty unless real episodes were published, recorded, or imported)
  try {
    if (fs.existsSync(PODCASTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PODCASTS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        podcastEpisodes = parsed.map(normalizePodcastEpisode);
      }
    }
  } catch (err) {
    console.warn('Could not load stored podcasts:', err);
  }

  // Playlists
  try {
    if (fs.existsSync(PLAYLISTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PLAYLISTS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        podcastPlaylists = parsed.filter((pl: any) => pl && pl.id && pl.ownerId && pl.name);
      }
    }
  } catch (err) {
    console.warn('Could not load stored playlists:', err);
  }

  // Broadcast Session History
  try {
    if (fs.existsSync(BROADCAST_SESSIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BROADCAST_SESSIONS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        broadcastSessions = parsed.slice(0, 100);
      }
    }
  } catch (err) {
    console.warn('Could not load stored broadcast sessions:', err);
  }
}

export function persistUsers() {
  // User accounts and profiles are persisted in Firestore DB management (no PII written to local disk).
}

export function persistSessions() {
  // Sessions are backed by Firebase Auth persistence and short-lived server runtime mappings.
}

export function upsertFirebaseRuntimeUser(params: {
  uid: string;
  email: string;
  emailVerified?: boolean;
  displayName?: string;
  tagline?: string;
  bio?: string;
  favoriteTopic?: string;
  avatarColor?: string;
  links?: unknown;
  profileCompleted?: boolean;
}): UserAccount {
  const existing = usersById.get(params.uid);
  const email = String(params.email || existing?.email || '').trim().toLowerCase();
  const adminEmail = String(process.env.ADMIN_EMAIL || BOOTSTRAPPED_ADMIN_EMAIL)
    .trim()
    .toLowerCase();
  const isAdmin =
    Boolean(params.emailVerified) &&
    Boolean(email) &&
    (email === BOOTSTRAPPED_ADMIN_EMAIL || email === adminEmail);

  const fallbackName = String(
    params.displayName || existing?.displayName || email.split('@')[0] || 'Creator'
  )
    .trim()
    .slice(0, 40);

  const user: UserAccount = {
    id: params.uid,
    email,
    passwordHash: '',
    salt: '',
    displayName: fallbackName.length >= 2 ? fallbackName : 'Creator',
    tagline:
      String(params.tagline || existing?.tagline || 'Creator on Superstar Hub')
        .trim()
        .slice(0, 90) || 'Creator on Superstar Hub',
    bio:
      String(params.bio || existing?.bio || 'Creator and live audio host on Superstar Broadcast Hub.')
        .trim()
        .slice(0, 160) || 'Creator and live audio host on Superstar Broadcast Hub.',
    favoriteTopic:
      String(params.favoriteTopic || existing?.favoriteTopic || '#LiveMusic').trim() || '#LiveMusic',
    avatarColor: /^#[0-9a-fA-F]{6}$/.test(String(params.avatarColor || existing?.avatarColor || ''))
      ? String(params.avatarColor || existing?.avatarColor)
      : '#6366f1',
    links:
      params.links !== undefined
        ? sanitizeProfileLinks(params.links)
        : existing?.links || {},
    profileCompleted:
      params.profileCompleted !== undefined
        ? Boolean(params.profileCompleted)
        : Boolean(existing?.profileCompleted ?? fallbackName.length >= 2),
    isAdmin: existing?.isAdmin || isAdmin,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };

  usersById.set(user.id, user);
  if (user.email) {
    usersByEmail.set(user.email, user);
  }
  return user;
}

export async function resolveAuthenticatedUserAsync(token?: string | null): Promise<UserAccount | null> {
  if (!token || typeof token !== 'string') return null;
  const sessionUser = getAuthenticatedUserFromToken(token);
  if (sessionUser) return sessionUser;
  if (token.includes('.')) {
    const decoded = await verifyFirebaseIdToken(token);
    if (decoded?.uid) {
      return upsertFirebaseRuntimeUser({
        uid: decoded.uid,
        email: String(decoded.email || ''),
        emailVerified: Boolean(decoded.email_verified),
        displayName: typeof decoded.name === 'string' ? decoded.name : undefined,
      });
    }
  }
  return null;
}

export function persistChannels() {
  try {
    const serialized = Array.from(channels.values())
      .filter(ch => ch.slotType === 'custom' || (ch.id === 'main-stage' && Boolean(ch.googleChatSpace)))
      .map(ch => ({
        id: ch.id,
        name: ch.name,
        topic: ch.topic,
        hostName: ch.hostName,
        hostProfileId: ch.hostProfileId,
        themeColor: ch.themeColor,
        scene: ch.scene,
        lowerThird: ch.lowerThird,
        googleChatSpace: ch.googleChatSpace || null,
      }));
    writeJsonAtomic(CHANNELS_FILE, serialized);
  } catch (err) {
    console.warn('Could not persist channels:', err);
  }
}

export function persistPodcasts() {
  try {
    writeJsonAtomic(PODCASTS_FILE, podcastEpisodes);
  } catch (err) {
    console.warn('Could not persist podcasts:', err);
  }
}

export function persistPlaylists() {
  try {
    writeJsonAtomic(PLAYLISTS_FILE, podcastPlaylists);
  } catch (err) {
    console.warn('Could not persist playlists:', err);
  }
}

export function persistBroadcastSessions() {
  try {
    writeJsonAtomic(BROADCAST_SESSIONS_FILE, broadcastSessions.slice(0, 100));
  } catch (err) {
    console.warn('Could not persist broadcast sessions:', err);
  }
}

export function recordCompletedBroadcastSession(session: BroadcastSession) {
  broadcastSessions.unshift(session);
  if (broadcastSessions.length > 100) {
    broadcastSessions = broadcastSessions.slice(0, 100);
  }
  persistBroadcastSessions();
}

export function serializeChannel(ch: BroadcastChannelRecord): BroadcastChannelState {
  return {
    id: ch.id,
    name: ch.name,
    topic: ch.topic,
    hostName: ch.hostName,
    hostProfileId: ch.hostProfileId,
    slotType: ch.slotType,
    broadcasterId: ch.broadcasterId,
    isLive: ch.isLive,
    startTime: ch.startTime,
    scene: ch.scene,
    lowerThird: ch.lowerThird,
    audioChannels: ch.audioChannels,
    themeColor: ch.themeColor,
    viewerCount: ch.viewerIds.size,
    guests: Array.from(ch.guests.values()),
    reactionCount: ch.reactionCount,
    pinnedMessage: ch.pinnedMessage,
    activePoll: ch.activePoll,
    googleChatSpace: ch.googleChatSpace || null,
  };
}

export function getAllSerializedChannels(): BroadcastChannelState[] {
  return Array.from(channels.values()).map(serializeChannel);
}

export function serializeUserProfile(user: UserAccount) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    tagline: user.tagline || 'Creator on Superstar Hub',
    bio: user.bio,
    favoriteTopic: user.favoriteTopic,
    avatarColor: user.avatarColor,
    links: user.links || {},
    profileCompleted: user.profileCompleted,
    isAdmin: Boolean(user.isAdmin),
    createdAt: user.createdAt,
  };
}

export function serializePublicProfile(
  user: UserAccount,
  activeRole = 'creator',
  activeChannelId?: string,
  activeChannelName?: string
): PublicUserProfile {
  return {
    id: user.id,
    displayName: user.displayName || 'Creator',
    role: activeRole,
    isRegistered: true,
    tagline: user.tagline || 'Creator on Superstar Hub',
    bio: user.bio || 'Live creator and listener on Superstar Broadcast Hub.',
    favoriteTopic: user.favoriteTopic || '#Podcasts',
    avatarColor: user.avatarColor || '#6366f1',
    links: user.links || {},
    createdAt: user.createdAt,
    activeChannelId,
    activeChannelName,
  };
}

export function pruneExpiredSessions() {
  const now = Date.now();
  for (const [tok, sess] of sessionsByToken.entries()) {
    if (now > sess.expiresAt) {
      sessionsByToken.delete(tok);
    }
  }
}

export function createAuthSession(userId: string): string {
  if (sessionsByToken.size > 500) {
    pruneExpiredSessions();
  }
  const token = crypto.randomBytes(32).toString('hex');
  sessionsByToken.set(token, {
    token,
    userId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

export function getAuthenticatedUserFromToken(token?: string | null): UserAccount | null {
  if (!token || typeof token !== 'string') return null;
  const sess = sessionsByToken.get(token);
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    sessionsByToken.delete(token);
    return null;
  }
  return usersById.get(sess.userId) || null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const preVerified = (req as any).verifiedUser as UserAccount | undefined;
  const token = extractSessionToken(req);
  const user = preVerified || getAuthenticatedUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  (req as any).user = serializeUserProfile(user);
  (req as any).authUser = user;
  next();
}

export function requireCreatorProfile(req: Request, res: Response, next: NextFunction) {
  if (!verifyCookieMutationOrigin(req, res)) return;
  const preVerified = (req as any).verifiedUser as UserAccount | undefined;
  const token = extractSessionToken(req);
  const user = preVerified || getAuthenticatedUserFromToken(token);
  if (!user || !user.profileCompleted) {
    res.status(401).json({
      error: 'Authentication and a completed profile are required to access Broadcaster and Admin channels.',
    });
    return;
  }
  (req as any).user = serializeUserProfile(user);
  (req as any).authUser = user;
  next();
}

export function resolveActorIdentity(req: Request) {
  const preVerified = (req as any).verifiedUser as UserAccount | undefined;
  const authUser = preVerified || getAuthenticatedUserFromToken(extractSessionToken(req));
  if (authUser) {
    return {
      id: authUser.id,
      name: authUser.displayName || 'Creator',
      avatarColor: authUser.avatarColor || '#6366f1',
      isRegistered: true,
    };
  }
  const rawClientId = String(req.headers['x-client-id'] || '')
    .trim()
    .slice(0, 64)
    .replace(/^usr_/i, 'anon_');
  const safeClientId = /^[a-zA-Z0-9_-]{3,64}$/.test(rawClientId) ? rawClientId : 'anon_listener';
  const rawClientName =
    String(req.headers['x-client-name'] || 'Guest Listener').trim().slice(0, 32) || 'Guest Listener';
  return {
    id: `guest_${safeClientId}`,
    name: rawClientName,
    avatarColor: '#64748b',
    isRegistered: false,
  };
}
