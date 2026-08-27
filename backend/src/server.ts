import http    from 'http';
import path    from 'path';
import fs      from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import jwt     from 'jsonwebtoken';
import { createApp }           from './app';
import { env }                 from './config/env';
import { connectDatabase, disconnectDatabase } from './config/prisma';
import { connectRedis, disconnectRedis }       from './config/redis';
import { logger }              from './utils/logger';
import { AuthUser }            from './types';

// ─── WebSocket client registry ────────────────────────────────────────────────
// Maps userId → Set of active WebSocket connections (user may have multiple tabs)
export const wsClients = new Map<string, Set<WebSocket>>();

// Broadcast a typed event to a specific user
export function broadcastToUser(userId: string, event: string, data: unknown): void {
  const connections = wsClients.get(userId);
  if (!connections) return;
  const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  for (const ws of connections) {
    if (ws.readyState === WebSocket.OPEN) {
      try { ws.send(payload); } catch { /* ignore */ }
    }
  }
}

import { registerBroadcast } from './utils/websocket';

// ─── Bootstrap ────────────────────────────────────────────────────────────────
async function bootstrap(): Promise<void> {
  const app    = createApp();
  const server = http.createServer(app);

  // ── Serve uploaded files ───────────────────────────────────────────────────
  const uploadDir = path.resolve(env.UPLOAD_DIR);
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

  // ── WebSocket Server ───────────────────────────────────────────────────────
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    let userId: string | null = null;

    // Authenticate via token in query string: /ws?token=<accessToken>
    const url    = new URL(req.url!, `http://localhost`);
    const token  = url.searchParams.get('token');

    if (token) {
      try {
        const payload = jwt.verify(token, env.JWT_SECRET) as AuthUser;
        userId = payload.id;

        if (!wsClients.has(userId)) wsClients.set(userId, new Set());
        wsClients.get(userId)!.add(ws);

        logger.debug('WebSocket connected', { userId, totalConnections: wsClients.size });
        // Register the broadcast function so controllers can use it
        registerBroadcast(broadcastToUser);

        ws.send(JSON.stringify({ event: 'connected', data: { userId }, timestamp: new Date().toISOString() }));
      } catch {
        ws.close(4001, 'Invalid token');
        return;
      }
    } else {
      ws.close(4000, 'Token required');
      return;
    }

    // Heartbeat
    ws.on('pong', () => { (ws as any).isAlive = true; });

    ws.on('close', () => {
      if (userId) {
        wsClients.get(userId)?.delete(ws);
        if (wsClients.get(userId)?.size === 0) wsClients.delete(userId);
        logger.debug('WebSocket disconnected', { userId });
      }
    });

    ws.on('error', (err) => {
      logger.warn('WebSocket error', { userId, error: err.message });
    });
  });

  // Heartbeat interval — detect dead connections
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if ((ws as any).isAlive === false) { ws.terminate(); return; }
      (ws as any).isAlive = false;
      ws.ping();
    });
  }, 30_000);

  wss.on('close', () => clearInterval(heartbeat));
  logger.info(`WebSocket server ready at ws://localhost:${env.PORT}/ws`);

  // ── Connect services ────────────────────────────────────────────────────────
  try {
    await connectDatabase();
  } catch (err) {
    logger.error('Database connection failed at startup', {
      error:  (err as Error).message,
      hint:   'Update DATABASE_URL in backend/.env',
    });
  }

  try {
    await connectRedis();
  } catch (err) {
    logger.warn('Redis not available', { error: (err as Error).message });
  }

  // ── Start listening ─────────────────────────────────────────────────────────
  server.listen(env.PORT, () => {
    logger.info('🚀 Recruitment API running', {
      url:    `http://localhost:${env.PORT}`,
      env:    env.NODE_ENV,
      health: `http://localhost:${env.PORT}/health`,
      ws:     `ws://localhost:${env.PORT}/ws`,
    });
  });

  // ── Graceful shutdown ───────────────────────────────────────────────────────
  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`${signal} — shutting down`);
    server.close(async () => {
      try {
        await disconnectDatabase();
        await disconnectRedis();
        process.exit(0);
      } catch (err) {
        logger.error('Shutdown error', { error: (err as Error).message });
        process.exit(1);
      }
    });
    setTimeout(() => { logger.error('Forced shutdown'); process.exit(1); }, 10_000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason: reason instanceof Error ? reason.message : String(reason) });
  });
}

bootstrap().catch((err) => { console.error('Fatal:', err); process.exit(1); });
