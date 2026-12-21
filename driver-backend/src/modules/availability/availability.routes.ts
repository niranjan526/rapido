import { Router } from 'express';
import { z } from 'zod';
import { RIDER_ZONE_HUBS } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { isValidLatitude, isValidLongitude } from '../../utils/geo.js';

const availabilitySchema = z.object({
  status: z.enum(['online', 'offline', 'busy']).optional(),
  isOnline: z.boolean().optional(),
  hubId: z.string().optional(),
  cycleZone: z.boolean().optional(),
  latitude: z
    .number()
    .refine(isValidLatitude, 'Latitude must be between -90 and 90.')
    .optional(),
  longitude: z
    .number()
    .refine(isValidLongitude, 'Longitude must be between -180 and 180.')
    .optional(),
});

export const availabilityRouter = Router();

availabilityRouter.use(authenticate, requireRole('captain', 'admin'));

availabilityRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const driver = await getPrisma().driver.findUnique({
      where: { userId: req.user!.userId },
      select: {
        availabilityStatus: true,
        accountStatus: true,
        currentHubId: true,
        operatingZone: true,
        lastLatitude: true,
        lastLongitude: true,
        lastLocationAt: true,
        lastActiveAt: true,
        lastOnlineAt: true,
        onlineDurationSeconds: true,
      },
    });
    if (!driver) throw new NotFoundError('Driver profile not found.');

    res.json({
      ...driver,
      isOnline: driver.availabilityStatus === 'online' || driver.availabilityStatus === 'busy',
      lastLatitude: driver.lastLatitude ? Number(driver.lastLatitude) : null,
      lastLongitude: driver.lastLongitude ? Number(driver.lastLongitude) : null,
      availableHubs: RIDER_ZONE_HUBS,
    });
  })
);

availabilityRouter.patch(
  '/',
  validateBody(availabilitySchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof availabilitySchema>;
    const prisma = getPrisma();
    const driver = await prisma.driver.findUnique({
      where: { userId: req.user!.userId },
      include: { driverVehicles: { where: { isActive: true }, include: { vehicle: true } } },
    });
    if (!driver) throw new NotFoundError('Driver profile not found.');

    let nextStatus = body.status;
    if (!nextStatus && body.isOnline !== undefined) {
      nextStatus = body.isOnline ? 'online' : 'offline';
    }

    if (nextStatus === 'online') {
      if (driver.accountStatus !== 'active') {
        throw new ForbiddenError(
          `Cannot go online while account status is '${driver.accountStatus}'. KYC approval is required.`
        );
      }
      if (!driver.driverVehicles.some((dv) => dv.isActive && dv.vehicle.approvalStatus === 'approved')) {
        throw new ForbiddenError('An approved active vehicle is required before going online.');
      }
      if (driver.availabilityStatus === 'busy') {
        throw new ConflictError('Complete or finish the active trip before changing busy availability.');
      }
    }

    // Resolve hub switching
    let nextHubId = body.hubId ?? driver.currentHubId;
    let nextZone = driver.operatingZone;
    if (body.cycleZone) {
      const idx = RIDER_ZONE_HUBS.findIndex((h) => h.id === driver.currentHubId);
      const nextHub = RIDER_ZONE_HUBS[(idx + 1) % RIDER_ZONE_HUBS.length];
      nextHubId = nextHub.id;
      nextZone = nextHub.label;
    } else if (body.hubId) {
      const matched = RIDER_ZONE_HUBS.find((h) => h.id === body.hubId);
      if (matched) nextZone = matched.label;
    }

    // Track online duration delta when going offline
    let onlineDurationSeconds = driver.onlineDurationSeconds;
    let lastOnlineAt = driver.lastOnlineAt;
    const now = new Date();
    if (nextStatus === 'offline' && driver.lastOnlineAt && driver.availabilityStatus !== 'offline') {
      const deltaSec = Math.max(0, Math.floor((now.getTime() - driver.lastOnlineAt.getTime()) / 1000));
      onlineDurationSeconds += deltaSec;
      lastOnlineAt = null;
    } else if (nextStatus === 'online' && driver.availabilityStatus === 'offline') {
      lastOnlineAt = now;
    }

    const updated = await prisma.driver.update({
      where: { userId: req.user!.userId },
      data: {
        ...(nextStatus ? { availabilityStatus: nextStatus } : {}),
        currentHubId: nextHubId,
        operatingZone: nextZone,
        ...(body.latitude !== undefined ? { lastLatitude: body.latitude } : {}),
        ...(body.longitude !== undefined ? { lastLongitude: body.longitude } : {}),
        ...(body.latitude !== undefined && body.longitude !== undefined
          ? { lastLocationAt: now }
          : {}),
        lastActiveAt: now,
        lastOnlineAt,
        onlineDurationSeconds,
      },
    });

    res.json({
      availabilityStatus: updated.availabilityStatus,
      isOnline: updated.availabilityStatus === 'online' || updated.availabilityStatus === 'busy',
      currentHubId: updated.currentHubId,
      operatingZone: updated.operatingZone,
      onlineDurationSeconds: updated.onlineDurationSeconds,
      lastActiveAt: updated.lastActiveAt,
      availableHubs: RIDER_ZONE_HUBS,
    });
  })
);
