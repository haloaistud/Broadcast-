import { Router, Request, Response } from 'express';
import type { Server } from 'socket.io';
import type { PublicUserProfile } from '../types';
import {
  channels,
  createAuthSession,
  getAuthenticatedUserFromToken,
  persistChannels,
  resolveAuthenticatedUserAsync,
  serializeChannel,
  serializePublicProfile,
  serializeUserProfile,
  sessionsByToken,
  upsertFirebaseRuntimeUser,
  usersById,
} from '../store';
import {
  clearAuthSessionCookie,
  extractBearerToken,
  extractSessionToken,
  isAllowedOrigin,
  sanitizeProfileLinks,
  setAuthSessionCookie,
  verifyCookieMutationOrigin,
} from '../security';
import { verifyFirebaseIdToken } from '../firebaseAdmin';
import {
  broadcastChannelsSync,
  broadcastPlatformUsers,
  buildSocketPublicProfile,
} from '../realtime';
import { getAllBotPublicProfiles, getBotPublicProfile } from '../botOrchestrator';

export function createAuthRouter(io: Server): Router {
  const router = Router();

  // Verify Firebase Auth ID token and sync Firestore-managed user profile into active rooms
  router.post('/auth/firebase-session', async (req: Request, res: Response) => {
    try {
      if (req.headers.origin && !isAllowedOrigin(req.headers.origin, req)) {
        res.status(403).json({ error: 'Cross-site session sync rejected.' });
        return;
      }
      const idToken = extractBearerToken(req) || String(req.body?.idToken || '').trim();
      const decoded = await verifyFirebaseIdToken(idToken);
      if (!decoded || !decoded.uid) {
        res.status(401).json({ error: 'Valid Firebase ID token is required.' });
        return;
      }

      const user = upsertFirebaseRuntimeUser({
        uid: decoded.uid,
        email: String(decoded.email || ''),
        emailVerified: Boolean(decoded.email_verified),
        displayName:
          req.body?.displayName ?? (typeof decoded.name === 'string' ? decoded.name : undefined),
        tagline: req.body?.tagline,
        bio: req.body?.bio,
        favoriteTopic: req.body?.favoriteTopic,
        avatarColor: req.body?.avatarColor,
        links: req.body?.links,
        profileCompleted: req.body?.profileCompleted,
      });

      const token = createAuthSession(user.id);
      const remember = req.body?.rememberMe !== false;
      setAuthSessionCookie(req, res, token, remember);

      for (const sock of io.sockets.sockets.values()) {
        if (sock.data?.userId === user.id) {
          sock.data.profileCompleted = user.profileCompleted;
          sock.data.username = user.displayName;
          sock.data.avatarColor = user.avatarColor;
          sock.data.isAdmin = Boolean(user.isAdmin);
        }
      }

      let channelsChanged = false;
      for (const ch of channels.values()) {
        if (ch.hostProfileId === user.id && ch.hostName !== user.displayName) {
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

      res.json({ token, user: serializeUserProfile(user) });
    } catch (err) {
      console.error('Firebase session sync error:', err);
      res.status(500).json({ error: 'Unable to synchronize session right now.' });
    }
  });

  router.get('/auth/me', async (req: Request, res: Response) => {
    try {
      const token = extractSessionToken(req);
      const user = (req as any).verifiedUser || (await resolveAuthenticatedUserAsync(token));
      if (!user) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }
      res.json({ token, user: serializeUserProfile(user) });
    } catch (err) {
      console.error('Auth me error:', err);
      res.status(500).json({ error: 'Unable to verify authentication status.' });
    }
  });

  router.post('/auth/profile', async (req: Request, res: Response) => {
    try {
      if (!verifyCookieMutationOrigin(req, res)) return;
      const token = extractSessionToken(req);
      const user = (req as any).verifiedUser || (await resolveAuthenticatedUserAsync(token));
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
    } catch (err) {
      console.error('Auth profile update error:', err);
      res.status(500).json({ error: 'Unable to update profile right now.' });
    }
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const token = extractSessionToken(req);
    if (token) {
      sessionsByToken.delete(token);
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

    for (const botProfile of getAllBotPublicProfiles()) {
      if (!seen.has(botProfile.id)) {
        seen.add(botProfile.id);
        profiles.push(botProfile);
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

    if (targetId.startsWith('bot:')) {
      const botProfile = getBotPublicProfile(targetId);
      if (botProfile) {
        res.json({ profile: botProfile });
        return;
      }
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
