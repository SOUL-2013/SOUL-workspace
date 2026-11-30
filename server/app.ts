import express from 'express';
import dotenv from 'dotenv';
import { initDatabaseSchema } from './db.ts';
import { createAuthRouter, csrfGuard } from './auth.ts';
import { createWorkspaceRouter } from './routes/workspace.ts';
import { createAppsRouter } from './routes/apps.ts';

dotenv.config();

let initialized = false;

export function createExpressApp() {
  if (!initialized) {
    initDatabaseSchema();
    initialized = true;
  }

  const app = express();
  app.set('trust proxy', 1);

  // Basic in-memory rate limiting per IP for auth endpoints
  const authHits = new Map<string, { count: number; resetAt: number }>();
  app.use('/api/auth', (req, res, next) => {
    if (req.method === 'GET') {
      next();
      return;
    }
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const record = authHits.get(ip);
    if (!record || now > record.resetAt) {
      authHits.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    record.count++;
    if (record.count > 60) {
      res.status(429).json({ error: 'Too many authentication requests. Please wait a minute.' });
      return;
    }
    next();
  });

  app.use(express.json({ limit: '15mb' }));
  app.use('/api', csrfGuard);

  app.use('/api/auth', createAuthRouter());
  app.use('/api', createWorkspaceRouter());
  app.use('/api', createAppsRouter());

  // Error handler for multer / JSON parsing
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(400).json({ error: err.message || 'Bad request.' });
  });

  return app;
}
