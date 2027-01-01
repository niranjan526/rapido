import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';
import * as pushNotificationsService from './pushNotifications.service.js';

const driverPushTokenSchema = z.object({
  expoPushToken: z.string().trim().min(10, 'Expo push token is required.'),
  devicePushToken: z.string().trim().optional().nullable(),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
  deviceName: z.string().trim().optional().nullable(),
  appVersion: z.string().trim().optional().nullable(),
});

const driverPushDeleteSchema = z
  .object({
    expoPushToken: z.string().trim().optional(),
  })
  .optional()
  .default({});

export const driverNotificationsRouter = Router();

driverNotificationsRouter.use(authenticate, requireRole('captain', 'admin'));

driverNotificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const pagination = parsePagination(req.query);
    const where = {
      userId: req.user!.userId,
      roleScope: 'captain',
      ...(req.query.unreadOnly === 'true' ? { isRead: false } : {}),
    };

    const [total, items, unreadCount] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      prisma.notification.count({
        where: { userId: req.user!.userId, roleScope: 'captain', isRead: false },
      }),
    ]);

    res.json({
      ...buildPaginatedResponse(items, total, pagination),
      unreadCount,
    });
  })
);

driverNotificationsRouter.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.userId },
      data: { isRead: true },
    });
    res.json({ read: true });
  })
);

driverNotificationsRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { userId: req.user!.userId, roleScope: 'captain', isRead: false },
      data: { isRead: true },
    });
    res.json({ readAll: true });
  })
);

driverNotificationsRouter.get(
  '/push-status',
  asyncHandler(async (req, res) => {
    const status = await pushNotificationsService.getUserPushTokenStatus(
      req.user!.userId,
      'captain'
    );
    res.json(status);
  })
);

driverNotificationsRouter.post(
  '/push-token',
  validateBody(driverPushTokenSchema),
  asyncHandler(async (req, res) => {
    const saved = await pushNotificationsService.registerPushDeviceToken(req.user!.userId, {
      ...req.body,
      roleScope: 'captain',
    });
    res.status(201).json({
      registered: true,
      id: saved.id,
      roleScope: saved.roleScope,
      platform: saved.platform,
    });
  })
);

driverNotificationsRouter.delete(
  '/push-token',
  validateBody(driverPushDeleteSchema),
  asyncHandler(async (req, res) => {
    const result = await pushNotificationsService.unregisterPushDeviceToken(
      req.user!.userId,
      req.body?.expoPushToken
    );
    res.json({ unregistered: true, ...result });
  })
);

driverNotificationsRouter.post(
  '/test',
  asyncHandler(async (req, res) => {
    const result = await pushNotificationsService.dispatchUserNotification({
      userId: req.user!.userId,
      roleScope: 'captain',
      kind: 'ride_request',
      title: 'Captain Alerts Active',
      body: 'Live ride request push notifications are connected for this device.',
      screen: 'RiderNotifications',
      bypassPrefs: true,
    });
    res.status(201).json({
      sent: result.pushResult.sentCount > 0,
      pushResult: result.pushResult,
      notification: result.notification,
    });
  })
);
