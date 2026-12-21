import compression from 'compression';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'node:path';
import { query } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { passesRouter } from './modules/passes/passes.routes.js';
import { placesRouter } from './modules/places/places.routes.js';
import { ridesRouter } from './modules/rides/rides.routes.js';
import { safetyRouter } from './modules/safety/safety.routes.js';
import { supportRouter } from './modules/support/support.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { walletRouter } from './modules/wallet/wallet.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(compression());
  const allowedOrigins = new Set(
    env.CORS_ORIGINS.split(',')
      .map((o) => o.trim())
      .filter(Boolean)
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        if (
          env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(
            origin
          )
        ) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== 'test') {
    app.use(
      rateLimit({
        windowMs: env.RATE_LIMIT_WINDOW_MS,
        max: env.RATE_LIMIT_MAX_REQUESTS,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );
  }

  app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR)));

  app.get('/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', service: 'ultra-rapido-customer-backend', db: 'connected' });
    } catch {
      res.status(503).json({ status: 'degraded', service: 'ultra-rapido-customer-backend', db: 'disconnected' });
    }
  });

  const apiRouter = express.Router();
  apiRouter.use('/auth', authRouter);
  apiRouter.use('/users', usersRouter);
  apiRouter.use('/places', placesRouter);
  apiRouter.use('/rides', ridesRouter);
  apiRouter.use('/passes', passesRouter);
  apiRouter.use('/wallet', walletRouter);
  apiRouter.use('/safety', safetyRouter);
  apiRouter.use('/support', supportRouter);

  app.use(env.API_PREFIX, apiRouter);

  // Root compatibility paths for src/services/backendContract.ts
  if (env.API_PREFIX !== '/') {
    app.use('/rides', ridesRouter);
    app.use('/passes', passesRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
