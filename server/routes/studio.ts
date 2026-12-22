import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import type { Server } from 'socket.io';
import {
  broadcastSessions,
  channels,
  createOrUpdateInvite,
  getAllSerializedChannels,
  getAuthenticatedUserFromToken,
  getInviteSummary,
  requireAuth,
  requireCreatorProfile,
  resolveActorIdentity,
  trackInviteVisit,
} from '../store';
import { extractSessionToken } from '../security';
import { buildPlatformAnalyticsPayload, serverStartedAt } from '../realtime';

function getConfiguredTurnUrls(): string[] {
  if (process.env.TURN_URLS) {
    return process.env.TURN_URLS.split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }
  if (process.env.TURN_HOST) {
    const host = process.env.TURN_HOST.trim();
    return [
      `turn:${host}:3478?transport=udp`,
      `turn:${host}:3478?transport=tcp`,
      `turns:${host}:5349?transport=tcp`,
    ];
  }
  if (process.env.TURN_URL) {
    return [process.env.TURN_URL.trim()];
  }
  return [];
}

function generateTurnCredentials(userId: string, ttlSeconds = 3600) {
  const secret = process.env.TURN_SECRET;
  if (!secret) return null;
  const username = `${Math.floor(Date.now() / 1000) + ttlSeconds}:${userId}`;
  const credential = crypto.createHmac('sha1', secret).update(username).digest('base64');
  return { username, credential, ttl: ttlSeconds };
}

function buildIceConfiguration(userId: string): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrls = getConfiguredTurnUrls();
  if (turnUrls.length > 0) {
    const dynamicCreds = generateTurnCredentials(userId);
    if (dynamicCreds) {
      iceServers.push({
        urls: turnUrls,
        username: dynamicCreds.username,
        credential: dynamicCreds.credential,
      });
    } else if (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      iceServers.push({
        urls: turnUrls,
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
      });
    }
  }
  return {
    iceServers,
    iceTransportPolicy: 'all',
  };
}

export function createStudioRouter(io: Server): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    const liveCount = Array.from(channels.values()).filter(c => c.isLive).length;
    res.json({
      status: 'ok',
      uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
      activeStreams: liveCount,
      channels: channels.size,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/runtime-config', (_req: Request, res: Response) => {
    res.json({
      socketUrl: process.env.PUBLIC_SOCKET_URL || process.env.VITE_SOCKET_URL || '',
    });
  });

  router.get('/channels', (_req: Request, res: Response) => {
    res.json(getAllSerializedChannels());
  });

  router.get('/ice', requireAuth, (req: Request, res: Response) => {
    const user = (req as any).user;
    const creds = generateTurnCredentials(user.id, 3600);
    const turnUrls = getConfiguredTurnUrls();
    if (creds) {
      res.json({
        username: creds.username,
        credential: creds.credential,
        ttl: creds.ttl,
        urls: turnUrls,
        ...buildIceConfiguration(user.id),
      });
      return;
    }
    if (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL && turnUrls.length > 0) {
      res.json({
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
        urls: turnUrls,
        ...buildIceConfiguration(user.id),
      });
      return;
    }
    res.status(503).json({
      error: 'TURN_SECRET is not configured on the server.',
      ...buildIceConfiguration(user.id),
    });
  });

  router.get('/rtc-config', (req: Request, res: Response) => {
    const authUser =
      (req as any).verifiedUser || getAuthenticatedUserFromToken(extractSessionToken(req));
    const actorId = authUser?.id || 'viewer';
    res.json(buildIceConfiguration(actorId));
  });

  router.post('/multistream/verify', requireCreatorProfile, (req: Request, res: Response) => {
    const { destinations } = req.body;
    if (!destinations || !Array.isArray(destinations)) {
      res.status(400).json({ error: 'Invalid destinations format' });
      return;
    }

    const results = destinations.map((dest: any) => {
      let isUrlValid = false;
      try {
        const parsed = new URL(String(dest?.url || '').trim());
        isUrlValid =
          (parsed.protocol === 'rtmp:' || parsed.protocol === 'rtmps:') &&
          Boolean(parsed.hostname);
      } catch {
        isUrlValid = false;
      }
      const key = String(dest?.key || '').trim();
      const isKeyValid = key.length >= 6 && !/\s/.test(key);

      return {
        platform: String(dest?.platform || 'Custom RTMP'),
        verified: isUrlValid && isKeyValid,
      };
    });

    res.json({
      success: results.every(r => r.verified),
      results,
    });
  });

  router.get('/broadcast/sessions', requireCreatorProfile, (_req: Request, res: Response) => {
    try {
      res.json(broadcastSessions);
    } catch (e) {
      console.error('API error:', e);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  router.get('/analytics/platform-stats', requireCreatorProfile, (_req: Request, res: Response) => {
    try {
      res.json(buildPlatformAnalyticsPayload(io));
    } catch (e) {
      console.error('API error:', e);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // Shareable user invite link creation & real referral tracking
  router.post('/invites/create', (req: Request, res: Response) => {
    try {
      const actor = resolveActorIdentity(req);
      const channelId = String(req.body?.channelId || 'main-stage').trim().slice(0, 64);
      if (!channels.has(channelId)) {
        res.status(404).json({ error: 'Channel not found.' });
        return;
      }
      const inviterName = String(req.body?.inviterName || actor.name || 'Host').trim().slice(0, 40);
      const customTagline = String(req.body?.customTagline || '').trim().slice(0, 120);
      const invite = createOrUpdateInvite({
        channelId,
        actorId: actor.id,
        inviterName,
        customTagline,
      });
      res.json({
        invite,
        summary: getInviteSummary(channelId),
      });
    } catch (err) {
      console.error('Invite create error:', err);
      res.status(500).json({ error: 'Unable to create invite link right now.' });
    }
  });

  router.post('/invites/track', (req: Request, res: Response) => {
    try {
      const actor = resolveActorIdentity(req);
      const code = String(req.body?.code || '').trim().toLowerCase().slice(0, 32);
      if (!/^[a-z0-9_-]{3,32}$/.test(code)) {
        res.status(400).json({ error: 'Invalid invite code.' });
        return;
      }
      const channelId = req.body?.channelId
        ? String(req.body.channelId).trim().slice(0, 64)
        : undefined;
      const event = req.body?.event === 'join' ? 'join' : 'click';
      const invite = trackInviteVisit({
        code,
        channelId,
        actorKey: actor.id,
        event,
      });
      if (!invite) {
        res.status(404).json({ error: 'Invite or target channel not found.' });
        return;
      }
      res.json({ invite });
    } catch (err) {
      console.error('Invite track error:', err);
      res.status(500).json({ error: 'Unable to track invite.' });
    }
  });

  router.get('/invites/summary', (req: Request, res: Response) => {
    try {
      const channelId = req.query?.channelId
        ? String(req.query.channelId).trim().slice(0, 64)
        : undefined;
      res.json({ summary: getInviteSummary(channelId) });
    } catch (err) {
      console.error('Invite summary error:', err);
      res.status(500).json({ error: 'Unable to load invite stats.' });
    }
  });

  return router;
}
