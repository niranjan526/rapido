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
import { riderRouter } from './modules/rider/rider.routes.js';
import { ridesDriverRouter } from './modules/rides/rides.driver.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(compression());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()),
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
      res.json({ status: 'ok', service: 'ultra-rapido-driver-backend', db: 'connected' });
    } catch {
      res.status(503).json({ status: 'degraded', service: 'ultra-rapido-driver-backend', db: 'disconnected' });
    }
  });

  const apiRouter = express.Router();
  apiRouter.use('/auth', authRouter);
  apiRouter.use('/rider', riderRouter);
  apiRouter.use('/rides', ridesDriverRouter);

  app.use(env.API_PREFIX, apiRouter);

  // Compatibility alias for RiderContext -> src/services/backendContract.ts (/rides/:rideId/verify-otp)
  if (env.API_PREFIX !== '/') {
    app.use('/rides', ridesDriverRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
