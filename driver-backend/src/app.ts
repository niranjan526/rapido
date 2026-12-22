import compression from 'compression';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { getPrisma } from './db/prisma.js';
import { openApiSpec } from './docs/openapi.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { availabilityRouter } from './modules/availability/availability.routes.js';
import { documentsRouter } from './modules/documents/documents.routes.js';
import { financeRouter } from './modules/finance/finance.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { driverPassesRouter } from './modules/passes/driverPasses.routes.js';
import { profileRouter } from './modules/profile/profile.routes.js';
import { driverRidesRouter } from './modules/rides/driverRides.routes.js';
import { supportRouter } from './modules/support/support.routes.js';
import { vehiclesRouter } from './modules/vehicles/vehicles.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      hsts: env.NODE_ENV === 'production',
    })
  );
  app.use(compression());
  const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        if (
          env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(
            origin
          )
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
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
      await getPrisma().$queryRaw`SELECT 1`;
      res.json({ status: 'ok', service: 'ultra-rapido-driver-backend', db: 'connected' });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'ultra-rapido-driver-backend',
        db: 'disconnected',
      });
    }
  });

  // Swagger / OpenAPI Documentation
  app.get('/api-docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Driver Backend APIs mounted at /api/driver
  const driverRouter = express.Router();
  driverRouter.use('/auth', authRouter);
  driverRouter.use('/', profileRouter);
  driverRouter.use('/documents', documentsRouter);
  driverRouter.use('/', vehiclesRouter);
  driverRouter.use('/availability', availabilityRouter);
  driverRouter.use('/', driverRidesRouter);
  driverRouter.use('/passes', driverPassesRouter);
  driverRouter.use('/', financeRouter);
  driverRouter.use('/notifications', notificationsRouter);
  driverRouter.use('/support', supportRouter);

  app.use('/api/driver', driverRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
