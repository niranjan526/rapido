import { Router } from 'express';
import { z } from 'zod';
import { RIDER_ZONE_HUBS } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { emitToDriver } from '../../realtime/socket.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';

const updateAvailabilitySchema = z.object({
  isOnline: z.boolean().optional(),
  availabilityStatus: z.enum(['online', 'offline', 'busy']).optional(),
  activeZoneId: z.string().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const availabilityRouter = Router();

availabilityRouter.use(authenticate, requireRole('captain', 'admin'));

availabilityRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const driver = await prisma.driver.findUnique({ where: { userId: req.user!.userId } });
    if (!driver) {
      throw new NotFoundError('Driver profile not found.');
    }

    const activeElapsed =
      driver.isOnline && driver.onlineStartedAt
        ? Math.floor((Date.now() - driver.onlineStartedAt.getTime()) / 1000)
        : 0;

    res.json({
      driverId: driver.id,
      accountStatus: driver.accountStatus,
      availabilityStatus: driver.availabilityStatus,
      isOnline: driver.isOnline,
      activeZoneId: driver.activeZoneId,
      activeZoneName: driver.activeZoneName,
      currentLat: driver.currentLat,
      currentLng: driver.currentLng,
      onlineSecondsToday: driver.onlineSecondsToday + activeElapsed,
      onlineStartedAtIso: driver.onlineStartedAt?.toISOString() ?? null,
      lastActiveAtIso: driver.lastActiveAt?.toISOString() ?? null,
      zones: RIDER_ZONE_HUBS,
    });
  })
);

availabilityRouter.patch(
  '/',
  validateBody(updateAvailabilitySchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const driver = await prisma.driver.findUnique({ where: { userId: req.user!.userId } });
    if (!driver) {
      throw new NotFoundError('Driver profile not found.');
    }

    const wantsOnline =
      req.body.isOnline === true || req.body.availabilityStatus === 'online';
    if (wantsOnline && driver.accountStatus !== 'verified') {
      throw new ForbiddenError(
        `Complete KYC & admin verification before going online (current status: ${driver.accountStatus}).`,
        'DRIVER_NOT_VERIFIED'
      );
    }

    const now = new Date();
    let nextZoneId = driver.activeZoneId;
    let nextZoneName = driver.activeZoneName;
    if (req.body.activeZoneId) {
      const zone = RIDER_ZONE_HUBS.find((zHub) => zHub.id === req.body.activeZoneId);
      if (!zone) {
        throw new BadRequestError('Unknown dispatch hub zone ID.');
      }
      nextZoneId = zone.id;
      nextZoneName = zone.name;
    }

    const nextIsOnline =
      req.body.isOnline !== undefined
        ? req.body.isOnline
        : req.body.availabilityStatus !== undefined
          ? req.body.availabilityStatus !== 'offline'
          : driver.isOnline;

    const nextStatus =
      req.body.availabilityStatus ?? (nextIsOnline ? 'online' : 'offline');

    let addedSeconds = 0;
    if (driver.isOnline && !nextIsOnline && driver.onlineStartedAt) {
      addedSeconds = Math.max(
        0,
        Math.floor((now.getTime() - driver.onlineStartedAt.getTime()) / 1000)
      );
    }

    const updated = await prisma.driver.update({
      where: { id: driver.id },
      data: {
        isOnline: nextIsOnline,
        availabilityStatus: nextStatus,
        activeZoneId: nextZoneId,
        activeZoneName: nextZoneName,
        onlineSecondsToday: driver.onlineSecondsToday + addedSeconds,
        onlineStartedAt:
          nextIsOnline && !driver.onlineStartedAt
            ? now
            : !nextIsOnline
              ? null
              : driver.onlineStartedAt,
        lastActiveAt: now,
        ...(req.body.latitude !== undefined ? { currentLat: req.body.latitude } : {}),
        ...(req.body.longitude !== undefined ? { currentLng: req.body.longitude } : {}),
        ...(req.body.latitude !== undefined && req.body.longitude !== undefined
          ? { lastLocationAt: now }
          : {}),
      },
    });

    emitToDriver(driver.id, 'driver:availability', {
      isOnline: updated.isOnline,
      availabilityStatus: updated.availabilityStatus,
      activeZoneId: updated.activeZoneId,
      activeZoneName: updated.activeZoneName,
    });

    res.json({
      driverId: updated.id,
      accountStatus: updated.accountStatus,
      availabilityStatus: updated.availabilityStatus,
      isOnline: updated.isOnline,
      activeZoneId: updated.activeZoneId,
      activeZoneName: updated.activeZoneName,
      onlineSecondsToday: updated.onlineSecondsToday,
      lastActiveAtIso: updated.lastActiveAt?.toISOString() ?? null,
    });
  })
);
