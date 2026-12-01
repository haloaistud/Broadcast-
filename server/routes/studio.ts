import { Router, Request, Response } from 'express';
import type { Server } from 'socket.io';
import {
  broadcastSessions,
  channels,
  getAllSerializedChannels,
  requireCreatorProfile,
} from '../store';
import { buildPlatformAnalyticsPayload, serverStartedAt } from '../realtime';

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

  router.get('/rtc-config', (_req: Request, res: Response) => {
    const iceServers: RTCIceServer[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];
    if (process.env.TURN_URL) {
      iceServers.push({
        urls: process.env.TURN_URL,
        username: process.env.TURN_USERNAME || undefined,
        credential: process.env.TURN_CREDENTIAL || undefined,
      });
    }
    res.json({ iceServers });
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

  return router;
}
