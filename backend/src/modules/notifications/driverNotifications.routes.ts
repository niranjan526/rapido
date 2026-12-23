import { Router } from 'express';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';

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
