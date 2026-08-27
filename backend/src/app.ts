import 'express-async-errors';
import express, { Application, Request, Response } from 'express';
import cors        from 'cors';
import helmet      from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path        from 'path';
import fs          from 'fs';
import { env }               from './config/env';
import { requestLogger }     from './middleware/requestLogger';
import { globalErrorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalLimiter }    from './middleware/rateLimiter';
import apiRouter             from './routes/index';
import healthRouter          from './routes/health';
import { logger }            from './utils/logger';

export function createApp(): Application {
  const app = express();

  // ── Security headers ────────────────────────────────────────────────────────
  app.use(helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: false, // React app loads inline scripts
  }));

  // ── CORS ────────────────────────────────────────────────────────────────────
  // When frontend and backend are on the same port (5000), same-origin requests
  // don't need CORS at all. We still configure CORS for:
  //   - Postman / API clients
  //   - External CDN origins
  //   - Future separate deployments
  const allowedOrigins = env.CORS_ORIGINS.split(',').map(o => o.trim());

  app.use(cors({
    origin: (origin, callback) => {
      // No origin = same-origin browser request or server-to-server
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        logger.warn('CORS blocked request', { origin });
        callback(new Error(`CORS policy violation: origin ${origin} not allowed`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
    exposedHeaders: ['X-Request-ID'],
  }));

  // ── Compression ─────────────────────────────────────────────────────────────
  app.use(compression());

  // ── Body parsers ─────────────────────────────────────────────────────────────
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());

  // ── Request logging ──────────────────────────────────────────────────────────
  app.use(requestLogger);

  // ── Rate limiting (API only) ──────────────────────────────────────────────────
  app.use('/api/', generalLimiter);

  // ── Health check ──────────────────────────────────────────────────────────────
  app.use('/health', healthRouter);

  // ── API routes ───────────────────────────────────────────────────────────────
  app.use('/api/v1', apiRouter);

  // ── Serve built React frontend (same port = no CORS, no proxy needed) ────────
  // The frontend is built with: cd frontend && npm run build
  // Output goes to: frontend/dist/
  // Express serves index.html for all non-API routes (React Router handles navigation)
  const distPath = path.resolve(__dirname, '../../frontend/dist');

  if (fs.existsSync(distPath)) {
    // Serve static assets (JS, CSS, images) with long cache
    app.use(express.static(distPath, {
      maxAge: '1y',           // hashed filenames → safe to cache 1 year
      index: false,           // don't auto-serve index.html here (we do it below)
      setHeaders: (res, filePath) => {
        // index.html must never be cached — always fetch fresh
        if (filePath.endsWith('index.html')) {
          res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    }));

    // All non-API, non-file routes → serve index.html (React Router takes over)
    app.get('*', (req: Request, res: Response) => {
      // Don't catch API or health routes
      if (req.path.startsWith('/api/') || req.path.startsWith('/health')) {
        return;
      }
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });

    logger.info('Serving React frontend from dist/', { path: distPath });
  } else {
    logger.warn('Frontend dist/ not found — run: cd frontend && npm run build', {
      expected: distPath,
    });

    // In development without a build, keep the 404 handler working for non-API routes
    app.use(notFoundHandler);
  }

  // ── Global error handler (must be LAST) ──────────────────────────────────────
  app.use(globalErrorHandler);

  return app;
}
