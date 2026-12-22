export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortMinutes(seconds: number): string {
  const mins = Math.max(1, Math.round((seconds || 0) / 60));
  return `${mins} min`;
}

export function formatClockTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Now';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatJoinDate(iso?: string): string {
  if (!iso) return 'Today';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function getInitials(name?: string): string {
  const clean = (name || 'User').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export const FALLBACK_COVER_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E293B"/><stop offset="100%" stop-color="#312E81"/></linearGradient></defs><rect width="320" height="320" fill="url(#g)"/><circle cx="160" cy="145" r="46" fill="none" stroke="#818CF8" stroke-width="4"/><circle cx="160" cy="145" r="14" fill="#A5B4FC"/><path d="M108 232h104" stroke="#64748B" stroke-width="5" stroke-linecap="round"/></svg>'
  );

export async function readJsonSafe<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  const text = await res.text().catch(() => '');
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function formatUserError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;

  let extracted = raw.trim();
  if (extracted.startsWith('{') && extracted.endsWith('}')) {
    try {
      const parsed = JSON.parse(extracted) as { error?: unknown; message?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        extracted = parsed.error.trim();
      } else if (typeof parsed.message === 'string' && parsed.message.trim()) {
        extracted = parsed.message.trim();
      }
    } catch {
      // Keep original text
    }
  }

  const lower = extracted.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Daily database usage quota was reached. Quota resets tomorrow at midnight Pacific.';
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'You do not have permission for that database action. Please sign in with a verified account and try again.';
  }
  if (lower.includes('the client is offline') || lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'Network connection looks offline. Check your connection and try again.';
  }
  if (lower.includes('auth/network-request-failed')) {
    return 'Sign-in could not reach the server. Check your internet connection and retry.';
  }
  if (lower.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (lower.includes('unexpected token') && lower.includes('<')) {
    return fallback;
  }
  return extracted.length > 200 ? `${extracted.slice(0, 197)}...` : extracted;
}

export function buildInviteUrl(channelId: string, refCode?: string | null, inviterName?: string | null): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams();
  if (channelId) params.set('channel', channelId);
  if (refCode && /^[a-zA-Z0-9_-]{3,32}$/.test(refCode)) {
    params.set('ref', refCode.toLowerCase());
  }
  if (inviterName && inviterName.trim()) {
    params.set('from', inviterName.trim().slice(0, 40));
  }
  const qs = params.toString();
  return qs ? `${origin}/?${qs}` : `${origin}/`;
}

