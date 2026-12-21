import { Router } from 'express';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { NotFoundError } from '../../utils/errors.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate, requireRole('captain', 'admin'));

notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const params = parsePagination(req.query);
    const unreadOnly = req.query.unreadOnly === 'true';
    const where = {
      driverId: req.user!.userId,
      ...(unreadOnly ? { isRead: false } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      getPrisma().notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.limit,
      }),
      getPrisma().notification.count({ where }),
      getPrisma().notification.count({
        where: { driverId: req.user!.userId, isRead: false },
      }),
    ]);

    res.json({
      ...buildPaginatedResponse(items, total, params),
      unreadCount,
    });
  })
);

notificationsRouter.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const existing = await getPrisma().notification.findFirst({
      where: { id: req.params.id, driverId: req.user!.userId },
    });
    if (!existing) throw new NotFoundError('Notification not found.');

    const updated = await getPrisma().notification.update({
      where: { id: req.params.id },
      data: { isRead: true },
    });
    res.json(updated);
  })
);

notificationsRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const result = await getPrisma().notification.updateMany({
      where: { driverId: req.user!.userId, isRead: false },
      data: { isRead: true },
    });
    res.json({ markedReadCount: result.count });
  })
);
