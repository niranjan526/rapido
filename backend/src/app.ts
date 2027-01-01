import compression from 'compression';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { getStorageHealthLabel } from './config/storage.js';
import { getPrisma } from './db/prisma.js';
import { openApiSpec } from './docs/openapi.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { authenticate, requireRole } from './middlewares/auth.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { adminPassRouter } from './modules/admin/adminPass.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { driverAuthRouter } from './modules/auth/driverAuth.routes.js';
import { portalAdminAuthRouter } from './modules/auth/portalAdminAuth.routes.js';
import { availabilityRouter } from './modules/availability/availability.routes.js';
import { documentsRouter } from './modules/documents/documents.routes.js';
import { financeRouter } from './modules/finance/finance.routes.js';
import { driverNotificationsRouter } from './modules/notifications/driverNotifications.routes.js';
import { driverPassesRouter } from './modules/passes/driverPasses.routes.js';
import { passesRouter } from './modules/passes/passes.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { placesRouter } from './modules/places/places.routes.js';
import { profileRouter } from './modules/profile/profile.routes.js';
import { driverRidesRouter } from './modules/rides/driverRides.routes.js';
import { ridesRouter } from './modules/rides/rides.routes.js';
import { safetyRouter } from './modules/safety/safety.routes.js';
import { driverSupportRouter } from './modules/support/driverSupport.routes.js';
import { supportRouter } from './modules/support/support.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { vehiclesRouter } from './modules/vehicles/vehicles.routes.js';
import { walletRouter } from './modules/wallet/wallet.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression());
  app.use(
    cors({
      origin: env.CORS_ORIGIN_LIST.length > 0 ? env.CORS_ORIGIN_LIST : true,
      credentials: true,
    })
  );
  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  app.use('/uploads', express.static(env.UPLOAD_ABSOLUTE_DIR));

  app.get('/health', async (_req, res) => {
    try {
      const prisma = getPrisma();
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        status: 'ok',
        service: 'ultra-rapido-unified-backend',
        db: 'connected',
        database: 'connected',
        databaseName: 'ultra_rapido',
        storage: getStorageHealthLabel(),
        timestampIso: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'ultra-rapido-unified-backend',
        db: 'disconnected',
        database: 'disconnected',
        timestampIso: new Date().toISOString(),
      });
    }
  });

  app.get('/api-docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  const apiLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.NODE_ENV === 'test' ? 5000 : env.RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // 1. Customer Backend APIs (/api/v1/*)
  const customerRouter = express.Router();
  customerRouter.use('/auth', authRouter);
  customerRouter.use('/users', usersRouter);
  customerRouter.use('/places', placesRouter);
  customerRouter.use('/rides', ridesRouter);
  customerRouter.use('/passes', passesRouter);
  customerRouter.use('/payments', paymentsRouter);
  customerRouter.use('/wallet', walletRouter);
  customerRouter.use('/safety', safetyRouter);
  customerRouter.use('/support', supportRouter);
  app.use(env.API_PREFIX, apiLimiter, customerRouter);

  // Compatibility shortcuts
  app.use('/rides', ridesRouter);
  app.use('/passes', passesRouter);
  app.use('/places', placesRouter);

  // 2. Driver / Captain Backend APIs (/api/driver/*)
  const driverRouter = express.Router();
  driverRouter.use('/auth', driverAuthRouter);
  driverRouter.use('/', profileRouter);
  driverRouter.use('/', vehiclesRouter);
  driverRouter.use('/', driverRidesRouter);
  driverRouter.use('/', financeRouter);
  driverRouter.use('/documents', documentsRouter);
  driverRouter.use('/availability', availabilityRouter);
  driverRouter.use('/passes', driverPassesRouter);
  driverRouter.use('/notifications', driverNotificationsRouter);
  driverRouter.use('/support', driverSupportRouter);
  app.use(env.DRIVER_API_PREFIX, apiLimiter, driverRouter);

  // 3. Admin Portal Auth (/api/auth/*) & Operations APIs (/api/admin/*)
  app.use('/api/auth', apiLimiter, portalAdminAuthRouter);
  app.use(env.ADMIN_API_PREFIX, apiLimiter, adminRouter);
  app.use('/admin', apiLimiter, authenticate, requireRole('admin'), adminPassRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
