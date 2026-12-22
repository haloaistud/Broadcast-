import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { extractBearerToken, isAllowedOrigin } from './server/security';
import { loadAllStoredData, resolveAuthenticatedUserAsync } from './server/store';
import { broadcastAnalyticsUpdate } from './server/realtime';
import { createAuthRouter } from './server/routes/auth';
import { createBotsRouter } from './server/routes/bots';
import { createPodcastsRouter } from './server/routes/podcasts';
import { createStudioRouter } from './server/routes/studio';
import { startBotOrchestratorLoop, stopBotOrchestratorLoop } from './server/botOrchestrator';
import { loadPodcastChannelRefs } from './server/podcastChannels';
import { registerSocketHandlers } from './server/sockets/registerHandlers';

dotenv.config();
loadAllStoredData();
loadPodcastChannelRefs();

const app = express();
app.set('trust proxy', 1);

const server = http.createServer(app);
const io = new Server(server, {
  allowRequest: (req, callback) => {
    const allowed = isAllowedOrigin(req.headers.origin, req);
    callback(allowed ? null : 'Origin not allowed', allowed);
  },
});

io.engine.use((req: Request, res: Response, next: NextFunction) => {
  cors({
    origin: (origin, callback) => {
      callback(null, isAllowedOrigin(origin, req));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  })(req, res, next);
});

app.use((req: Request, res: Response, next: NextFunction) => {
  cors({
    origin: (origin, callback) => {
      callback(null, isAllowedOrigin(origin, req));
    },
    credentials: true,
  })(req, res, next);
});
app.use((_req: Request, res: Response, next: NextFunction) => {
  // Keep iframe embedding compatible while adding standard hardening headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self)');
  next();
});
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api', async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const bearer = extractBearerToken(req);
    if (bearer && bearer.includes('.')) {
      const verified = await resolveAuthenticatedUserAsync(bearer);
      if (verified) {
        (req as any).verifiedUser = verified;
      }
    }
  } catch {
    // Non-fatal fallback to standard session check
  }
  next();
});

app.use('/api', createStudioRouter(io));
app.use('/api', createAuthRouter(io));
app.use('/api', createBotsRouter(io));
app.use('/api', createPodcastsRouter(io));

registerSocketHandlers(io);
startBotOrchestratorLoop(io);

let analyticsInterval: NodeJS.Timeout | null = null;
if (!process.env.VERCEL) {
  analyticsInterval = setInterval(() => {
    broadcastAnalyticsUpdate(io);
  }, 5000);
}

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (err && err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  if (err && err.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload is too large.' });
    return;
  }
  if (err) {
    console.error('[Express error]:', err);
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api')) {
      const status = typeof err.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: status < 500 && typeof err.message === 'string' ? err.message : 'Internal server error.',
      });
      return;
    }
  }
  next(err);
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  if (!isProd) {
    console.log('Starting server in development mode with Vite middleware...');
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    console.log('Starting server in production mode serving static assets...');
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`========================================`);
    console.log(`Full-Stack Server running on port ${PORT}`);
    console.log(`Signaling & Chat ready at: http://localhost:${PORT}`);
    console.log(`========================================`);
  });
}

if (!process.env.VERCEL) {
  process.on('unhandledRejection', reason => {
    console.error('[Unhandled Rejection]:', reason);
  });
  process.on('uncaughtException', err => {
    console.error('[Uncaught Exception]:', err);
  });
  const shutdown = (signal: string) => {
    console.log(`[Server] Received ${signal}, shutting down cleanly...`);
    if (analyticsInterval) {
      clearInterval(analyticsInterval);
      analyticsInterval = null;
    }
    stopBotOrchestratorLoop();
    io.close();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  start().catch(err => {
    console.error('Failed to start full-stack server:', err);
  });
}

export { app, server, io };
export default app;
