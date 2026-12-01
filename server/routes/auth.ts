import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import type { Server } from 'socket.io';
import type { PublicUserProfile, UserAccount } from '../types';
import {
  channels,
  createAuthSession,
  getAuthenticatedUserFromToken,
  persistChannels,
  persistSessions,
  persistUsers,
  serializeChannel,
  serializePublicProfile,
  serializeUserProfile,
  sessionsByToken,
  usersByEmail,
  usersById,
} from '../store';
import {
  clearAuthSessionCookie,
  extractSessionToken,
  hashPassword,
  sanitizeProfileLinks,
  setAuthSessionCookie,
  verifyCookieMutationOrigin,
  verifyPassword,
} from '../security';
import {
  broadcastChannelsSync,
  broadcastPlatformUsers,
  buildSocketPublicProfile,
} from '../realtime';

export function createAuthRouter(io: Server): Router {
  const router = Router();

  router.post('/auth/register', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const displayName = String(req.body?.displayName || '').trim().slice(0, 40);
    const tagline = String(req.body?.tagline || '').trim().slice(0, 90);
    const bio = String(req.body?.bio || '').trim().slice(0, 160);
    const favoriteTopic = String(req.body?.favoriteTopic || '#LiveMusic').trim() || '#LiveMusic';
    const avatarColor = String(req.body?.avatarColor || '#6366f1').trim();
    const links = sanitizeProfileLinks(req.body?.links);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (usersByEmail.has(email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const user: UserAccount = {
      id: `usr_${crypto.randomUUID()}`,
      email,
      passwordHash: hash,
      salt,
      displayName,
      tagline: tagline || 'Creator on Superstar Hub',
      bio: bio || 'Creator and live audio host on Superstar Broadcast Hub.',
      favoriteTopic,
      avatarColor: /^#[0-9a-fA-F]{6}$/.test(avatarColor) ? avatarColor : '#6366f1',
      links,
      profileCompleted: displayName.length >= 2,
      createdAt: new Date().toISOString(),
    };
    usersByEmail.set(email, user);
    usersById.set(user.id, user);
    persistUsers();

    const token = createAuthSession(user.id);
    const remember = req.body?.rememberMe !== false;
    setAuthSessionCookie(req, res, token, remember);
    res.status(201).json({ token, user: serializeUserProfile(user) });
  });

  router.post('/auth/login', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = usersByEmail.get(email);
    if (!user || !verifyPassword(password, user)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = createAuthSession(user.id);
    const remember = req.body?.rememberMe !== false;
    setAuthSessionCookie(req, res, token, remember);
    res.json({ token, user: serializeUserProfile(user) });
  });

  router.get('/auth/me', (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const user = getAuthenticatedUserFromToken(token);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ token, user: serializeUserProfile(user) });
  });

  router.post('/auth/profile', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const user = getAuthenticatedUserFromToken(extractSessionToken(req));
    if (!user) {
      res.status(401).json({ error: 'Please log in before updating your profile.' });
      return;
    }
    const displayName = String(req.body?.displayName || '').trim().slice(0, 40);
    if (displayName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }
    const tagline = String(req.body?.tagline ?? user.tagline ?? '').trim().slice(0, 90);
    const bio = String(req.body?.bio ?? user.bio).trim().slice(0, 160);
    const favoriteTopic = String(req.body?.favoriteTopic ?? user.favoriteTopic).trim() || '#LiveMusic';
    const avatarColor = String(req.body?.avatarColor ?? user.avatarColor).trim();

    user.displayName = displayName;
    user.tagline = tagline || 'Creator on Superstar Hub';
    user.bio = bio || 'Creator on Superstar Hub';
    user.favoriteTopic = favoriteTopic;
    if (/^#[0-9a-fA-F]{6}$/.test(avatarColor)) {
      user.avatarColor = avatarColor;
    }
    if (req.body?.links && typeof req.body.links === 'object') {
      user.links = sanitizeProfileLinks(req.body.links);
    }
    user.profileCompleted = true;
    persistUsers();

    for (const sock of io.sockets.sockets.values()) {
      if (sock.data?.userId === user.id) {
        sock.data.profileCompleted = true;
        sock.data.username = user.displayName;
        sock.data.avatarColor = user.avatarColor;
      }
    }
    let channelsChanged = false;
    for (const ch of channels.values()) {
      if (ch.hostProfileId === user.id) {
        ch.hostName = user.displayName;
        channelsChanged = true;
        io.emit('channel:updated', serializeChannel(ch));
      }
    }
    if (channelsChanged) {
      persistChannels();
      broadcastChannelsSync(io);
    }
    broadcastPlatformUsers(io);

    res.json({ user: serializeUserProfile(user) });
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const token = extractSessionToken(req);
    if (token) {
      sessionsByToken.delete(token);
      persistSessions();
    }
    clearAuthSessionCookie(req, res);
    res.json({ success: true });
  });

  // Public profile directory & lookup (never exposes email, passwordHash, salt, or tokens)
  router.get('/users/public', (_req: Request, res: Response) => {
    const seen = new Set<string>();
    const profiles: PublicUserProfile[] = [];

    for (const sock of io.sockets.sockets.values()) {
      const profile = buildSocketPublicProfile(sock);
      if (!seen.has(profile.id)) {
        seen.add(profile.id);
        profiles.push(profile);
      }
    }

    for (const user of usersById.values()) {
      if (user.profileCompleted && !seen.has(user.id)) {
        seen.add(user.id);
        profiles.push(serializePublicProfile(user, 'creator'));
      }
    }

    res.json({ profiles });
  });

  router.get('/users/:id/profile', (req: Request, res: Response) => {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'Profile ID is required.' });
      return;
    }

    const registered = usersById.get(targetId);
    if (registered) {
      let activeRole = 'creator';
      let activeChannelId: string | undefined;
      let activeChannelName: string | undefined;
      for (const sock of io.sockets.sockets.values()) {
        if (sock.data?.userId === registered.id) {
          activeRole = sock.data.role || 'viewer';
          activeChannelId = sock.data.activeChannelId;
          activeChannelName = channels.get(activeChannelId || '')?.name;
          break;
        }
      }
      res.json({
        profile: serializePublicProfile(registered, activeRole, activeChannelId, activeChannelName),
      });
      return;
    }

    const sock = io.sockets.sockets.get(targetId);
    if (sock) {
      res.json({ profile: buildSocketPublicProfile(sock) });
      return;
    }

    res.status(404).json({ error: 'User profile not found or user is offline.' });
  });

  return router;
}
