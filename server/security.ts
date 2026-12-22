import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import type { Request, Response } from 'express';
import type { ProfileLinks, UserAccount } from './types';

export const SESSION_COOKIE_NAME = 'sbh_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

import type { IncomingMessage } from 'http';

export function getRequestHost(req?: IncomingMessage | Request): string {
  if (!req?.headers) return '';
  const raw = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return raw;
}

function getConfiguredOrigins(): URL[] {
  const candidates = [
    process.env.PUBLIC_APP_URL,
    process.env.PUBLIC_SOCKET_URL,
    process.env.VITE_SOCKET_URL,
    ...(process.env.ALLOWED_ORIGINS || '').split(','),
  ]
    .map(v => String(v || '').trim())
    .filter(Boolean);

  const parsed: URL[] = [];
  for (const item of candidates) {
    try {
      parsed.push(new URL(item));
    } catch {
      // Ignore malformed origin entries
    }
  }
  return parsed;
}

export function isAllowedOrigin(
  origin: string | undefined,
  req?: IncomingMessage | Request
): boolean {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    const hostname = url.hostname.toLowerCase();
    const hostHeader = getRequestHost(req);
    if (hostHeader && url.host.toLowerCase() === hostHeader) {
      return true;
    }
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return true;
    }
    const configured = getConfiguredOrigins();
    if (configured.some(cfg => cfg.origin === url.origin || cfg.host.toLowerCase() === url.host.toLowerCase())) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function sanitizeHttpUrl(raw: unknown, handlePlatform?: 'twitter'): string | undefined {
  const val = String(raw || '').trim();
  if (!val) return undefined;
  if (handlePlatform === 'twitter' && /^@[a-zA-Z0-9_]{1,20}$/.test(val)) {
    return `https://x.com/${val.slice(1)}`;
  }
  try {
    const parsed = new URL(
      val.startsWith('http://') || val.startsWith('https://') ? val : `https://${val}`
    );
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 320);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function sanitizeProfileLinks(input: unknown): ProfileLinks {
  if (!input || typeof input !== 'object') return {};
  const obj = input as Record<string, unknown>;
  const links: ProfileLinks = {};
  const website = sanitizeHttpUrl(obj.website);
  const twitter = sanitizeHttpUrl(obj.twitter, 'twitter');
  const youtube = sanitizeHttpUrl(obj.youtube);
  if (website) links.website = website;
  if (twitter) links.twitter = twitter;
  if (youtube) links.youtube = youtube;
  return links;
}

export function hashPassword(password: string, existingSalt?: string) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, user: UserAccount): boolean {
  const { hash } = hashPassword(password, user.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(user.passwordHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseCookieHeader(cookieHeader?: string | string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader;
  if (!raw) return out;
  raw.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx <= 0) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  });
  return out;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function extractSessionToken(req: Request): string | null {
  const bearer = extractBearerToken(req);
  if (bearer) return bearer;
  const cookies = parseCookieHeader(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

export function isRequestHttps(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || req.protocol === 'https' || xfProto === 'https';
}

export function setAuthSessionCookie(req: Request, res: Response, token: string, remember = true) {
  const parts = [`${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly'];
  if (remember) {
    parts.push(`Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`);
  }
  if (isRequestHttps(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAuthSessionCookie(req: Request, res: Response) {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isRequestHttps(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function verifyCookieMutationOrigin(req: Request, res: Response): boolean {
  if (extractBearerToken(req)) return true;
  const cookies = parseCookieHeader(req.headers.cookie);
  if (!cookies[SESSION_COOKIE_NAME]) return true;

  const originHeader = String(req.headers.origin || '').trim();
  if (originHeader) {
    if (isAllowedOrigin(originHeader, req)) return true;
    res.status(403).json({ error: 'Cross-site cookie mutation rejected.' });
    return false;
  }

  const refererHeader = String(req.headers.referer || '').trim();
  if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (isAllowedOrigin(refOrigin, req)) return true;
    } catch {
      // Invalid referer falls through to 403
    }
    res.status(403).json({ error: 'Cross-site cookie mutation rejected.' });
    return false;
  }

  res.status(403).json({ error: 'Cross-site cookie mutation rejected.' });
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd')
    ) {
      return true;
    }
  }
  return false;
}

export async function validatePublicFetchUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS feed URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in feed URLs are not permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or private hostnames are not allowed.');
  }
  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new Error('Private or loopback IP addresses are not allowed.');
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records.length || records.some(r => isPrivateOrReservedIp(r.address))) {
    throw new Error('Resolved address points to a restricted network.');
  }
  return parsed;
}

export function resolveConfinedMediaPath(mediaDir: string, filename: string): string | null {
  const raw = String(filename || '').trim();
  if (!raw || raw.includes('/') || raw.includes('\\') || raw.includes('..')) {
    return null;
  }
  const cleanName = path.basename(raw);
  if (!/^[a-zA-Z0-9._-]+$/.test(cleanName)) {
    return null;
  }
  const baseResolved = path.resolve(mediaDir);
  const fullResolved = path.resolve(baseResolved, cleanName);
  if (!fullResolved.startsWith(baseResolved + path.sep)) {
    return null;
  }
  return fullResolved;
}
