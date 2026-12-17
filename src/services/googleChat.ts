import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth } from '../firebase';

const CHAT_API_BASE = 'https://chat.googleapis.com/v1';

const SPACE_NAME_RE = /^spaces\/[a-zA-Z0-9_-]{1,128}$/;
const MESSAGE_NAME_RE = /^spaces\/[a-zA-Z0-9_-]{1,128}\/messages\/[a-zA-Z0-9._-]{1,256}$/;
const REACTION_NAME_RE =
  /^spaces\/[a-zA-Z0-9_-]{1,128}\/messages\/[a-zA-Z0-9._-]{1,256}\/reactions\/[a-zA-Z0-9._:%-]{1,256}$/;

export interface GoogleChatSpace {
  name: string;
  displayName?: string;
  type?: string;
  spaceType?: 'SPACE' | 'GROUP_CHAT' | 'DIRECT_MESSAGE' | string;
  singleUserBotDm?: boolean;
  threaded?: boolean;
  memberCount?: number;
  spaceDetails?: {
    description?: string;
    guidelines?: string;
  };
}

export interface GoogleChatSender {
  name?: string;
  displayName?: string;
  domainId?: string;
  type?: 'HUMAN' | 'BOT' | string;
  isAnonymous?: boolean;
}

export interface GoogleChatEmoji {
  unicode?: string;
}

export interface GoogleChatReactionSummary {
  emoji?: GoogleChatEmoji;
  reactionCount?: number;
}

export interface GoogleChatReaction {
  name: string;
  user?: GoogleChatSender;
  emoji?: GoogleChatEmoji;
}

export interface GoogleChatMessage {
  name: string;
  sender?: GoogleChatSender;
  createTime?: string;
  lastUpdateTime?: string;
  text?: string;
  thread?: {
    name?: string;
  };
  threadReply?: boolean;
  space?: {
    name?: string;
  };
  emojiReactionSummaries?: GoogleChatReactionSummary[];
  attachment?: Array<{
    name?: string;
    contentName?: string;
    contentType?: string;
  }>;
}

interface GoogleChatMembership {
  name?: string;
  member?: GoogleChatSender;
}

export class GoogleChatApiError extends Error {
  status: number;
  rawMessage: string;
  isUnauthorized: boolean;
  isForbidden: boolean;
  isAppNotConfigured: boolean;
  isWorkspaceRequired: boolean;

  constructor(status: number, rawMessage: string) {
    super(rawMessage);
    this.name = 'GoogleChatApiError';
    this.status = status;
    this.rawMessage = rawMessage;
    const lower = rawMessage.toLowerCase();
    this.isUnauthorized = status === 401;
    this.isForbidden = status === 403;
    this.isAppNotConfigured =
      status === 404 && (lower.includes('google chat app not found') || lower.includes('chat app'));
    this.isWorkspaceRequired =
      status === 403 &&
      (lower.includes('workspace') ||
        lower.includes('consumer') ||
        lower.includes('not eligible') ||
        lower.includes('access not configured') ||
        lower.includes('insufficient') ||
        lower.includes('permission') ||
        lower.includes('domain') ||
        lower.includes('disabled'));
  }
}

// Strictly in-memory OAuth access token cache (never stored in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let cachedTokenUid: string | null = null;
let isSigningIn = false;

export function setGoogleChatSigningIn(signingIn: boolean): void {
  isSigningIn = signingIn;
}

export function getCachedGoogleChatToken(): string | null {
  return cachedAccessToken;
}

export function setCachedGoogleChatToken(token: string | null, uid?: string | null): void {
  cachedAccessToken = token || null;
  cachedTokenUid = token ? uid || auth.currentUser?.uid || null : null;
}

export function clearCachedGoogleChatToken(): void {
  cachedAccessToken = null;
  cachedTokenUid = null;
}

/**
 * Subscribes to Firebase auth state changes so the in-memory Google Chat access token
 * is always cleared when the user signs out or switches to a different account.
 */
export function initGoogleChatAuthListener(
  onUpdate: (user: FirebaseUser | null, token: string | null) => void
): () => void {
  return onAuthStateChanged(auth, user => {
    if (!user) {
      clearCachedGoogleChatToken();
      onUpdate(null, null);
      return;
    }
    if (cachedAccessToken) {
      if (cachedTokenUid && cachedTokenUid !== user.uid && !isSigningIn) {
        clearCachedGoogleChatToken();
        onUpdate(user, null);
        return;
      }
      onUpdate(user, cachedAccessToken);
    } else if (!isSigningIn) {
      clearCachedGoogleChatToken();
      onUpdate(user, null);
    }
  });
}

function assertValidSpaceName(spaceName: string): void {
  if (!SPACE_NAME_RE.test(spaceName)) {
    throw new GoogleChatApiError(400, 'Invalid Google Chat space identifier.');
  }
}

function assertValidMessageName(messageName: string): void {
  if (!MESSAGE_NAME_RE.test(messageName)) {
    throw new GoogleChatApiError(400, 'Invalid Google Chat message identifier.');
  }
}

function assertValidReactionName(reactionName: string): void {
  if (!REACTION_NAME_RE.test(reactionName)) {
    throw new GoogleChatApiError(400, 'Invalid Google Chat reaction identifier.');
  }
}

async function chatFetch<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  if (!accessToken) {
    throw new GoogleChatApiError(401, 'Google Chat access token is missing. Please sign in again.');
  }

  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${CHAT_API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return {} as T;
  }

  let data: any = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const apiMessage =
      (typeof data?.error?.message === 'string' && data.error.message.trim()) ||
      `Google Chat request failed (HTTP ${response.status}).`;
    if (response.status === 401) {
      clearCachedGoogleChatToken();
    }
    throw new GoogleChatApiError(response.status, apiMessage);
  }

  return (data ?? {}) as T;
}

export function formatSpaceLabel(space: Pick<GoogleChatSpace, 'name' | 'displayName' | 'spaceType'>): string {
  if (space.displayName && space.displayName.trim()) {
    return space.displayName.trim();
  }
  const suffix = space.name.replace(/^spaces\//, '');
  if (space.spaceType === 'DIRECT_MESSAGE') return `Direct Message (${suffix.slice(0, 6)})`;
  if (space.spaceType === 'GROUP_CHAT') return `Group Chat (${suffix.slice(0, 6)})`;
  return space.name;
}

export async function listSpaces(accessToken: string, signal?: AbortSignal): Promise<GoogleChatSpace[]> {
  const data = await chatFetch<{ spaces?: GoogleChatSpace[] }>('/spaces?pageSize=50', accessToken, {
    method: 'GET',
    signal,
  });
  return Array.isArray(data.spaces) ? data.spaces : [];
}

export async function createSpace(accessToken: string, displayName: string): Promise<GoogleChatSpace> {
  const cleanName = displayName.trim().slice(0, 128);
  if (!cleanName) {
    throw new GoogleChatApiError(400, 'Space name is required.');
  }
  return chatFetch<GoogleChatSpace>('/spaces', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      spaceType: 'SPACE',
      displayName: cleanName,
    }),
  });
}

export async function listMessages(
  accessToken: string,
  spaceName: string,
  pageSize = 50,
  signal?: AbortSignal
): Promise<GoogleChatMessage[]> {
  assertValidSpaceName(spaceName);
  const clamped = Math.min(100, Math.max(1, pageSize));
  const data = await chatFetch<{ messages?: GoogleChatMessage[] }>(
    `/${spaceName}/messages?pageSize=${clamped}&orderBy=createTime%20desc`,
    accessToken,
    {
      method: 'GET',
      signal,
    }
  );
  const list = Array.isArray(data.messages) ? data.messages : [];
  return [...list].reverse();
}

export async function sendMessage(
  accessToken: string,
  spaceName: string,
  text: string,
  threadName?: string
): Promise<GoogleChatMessage> {
  assertValidSpaceName(spaceName);
  const cleanText = text.trim();
  if (!cleanText) {
    throw new GoogleChatApiError(400, 'Message text cannot be empty.');
  }
  const hasThread = Boolean(threadName && threadName.startsWith(`${spaceName}/threads/`));
  const query = hasThread ? '?messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD' : '';
  const body = hasThread
    ? { text: cleanText, thread: { name: threadName } }
    : { text: cleanText };

  return chatFetch<GoogleChatMessage>(`/${spaceName}/messages${query}`, accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function deleteMessage(accessToken: string, messageName: string): Promise<void> {
  assertValidMessageName(messageName);
  await chatFetch<Record<string, unknown>>(`/${messageName}`, accessToken, {
    method: 'DELETE',
  });
}

export async function listReactions(
  accessToken: string,
  messageName: string,
  signal?: AbortSignal
): Promise<GoogleChatReaction[]> {
  assertValidMessageName(messageName);
  const data = await chatFetch<{ reactions?: GoogleChatReaction[] }>(
    `/${messageName}/reactions?pageSize=50`,
    accessToken,
    {
      method: 'GET',
      signal,
    }
  );
  return Array.isArray(data.reactions) ? data.reactions : [];
}

export async function addReaction(
  accessToken: string,
  messageName: string,
  unicodeEmoji: string
): Promise<GoogleChatReaction> {
  assertValidMessageName(messageName);
  return chatFetch<GoogleChatReaction>(`/${messageName}/reactions`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ emoji: { unicode: unicodeEmoji } }),
  });
}

export async function deleteReaction(accessToken: string, reactionName: string): Promise<void> {
  assertValidReactionName(reactionName);
  await chatFetch<Record<string, unknown>>(`/${reactionName}`, accessToken, {
    method: 'DELETE',
  });
}

export async function listSpaceMembers(
  accessToken: string,
  spaceName: string,
  signal?: AbortSignal
): Promise<Record<string, string>> {
  assertValidSpaceName(spaceName);
  try {
    const data = await chatFetch<{ memberships?: GoogleChatMembership[] }>(
      `/${spaceName}/members?pageSize=100`,
      accessToken,
      {
        method: 'GET',
        signal,
      }
    );
    const map: Record<string, string> = {};
    if (Array.isArray(data.memberships)) {
      data.memberships.forEach(item => {
        const memberName = item.member?.name;
        const displayName = item.member?.displayName?.trim();
        if (memberName && displayName) {
          map[memberName] = displayName;
        }
      });
    }
    return map;
  } catch (err) {
    if (err instanceof GoogleChatApiError && (err.isUnauthorized || err.isAppNotConfigured)) {
      throw err;
    }
    return {};
  }
}
