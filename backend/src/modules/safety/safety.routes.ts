import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generateOpaqueToken, generatePrefixedId } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import { notifyAllAdmins } from '../admin/adminShared.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';

const contactSchema = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().min(10).max(15),
  relation: z.string().trim().default('Emergency'),
  notifyOnSos: z.boolean().default(true),
});

const sosSchema = z.object({
  rideId: z.string().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  locationLabel: z.string().trim().default('Live Trip Location'),
});

const shareRideSchema = z.object({
  rideId: z.string().min(1),
});

export const safetyRouter = Router();

const listContactsHandler = asyncHandler(async (req, res) => {
  const prisma = getPrisma();
  const userId = req.user?.userId ?? 'usr-101';
  const contacts = await prisma.trustedContact.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ contacts });
});

const createContactHandler = asyncHandler(async (req, res) => {
  const prisma = getPrisma();
  const contact = await prisma.trustedContact.create({
    data: {
      id: generatePrefixedId('TC'),
      userId: req.user!.userId,
      name: req.body.name,
      phone: req.body.phone,
      relation: req.body.relation,
      notifyOnSos: req.body.notifyOnSos,
    },
  });
  res.status(201).json(contact);
});

const deleteContactHandler = asyncHandler(async (req, res) => {
  const prisma = getPrisma();
  const deleted = await prisma.trustedContact.deleteMany({
    where: { id: req.params.contactId, userId: req.user!.userId },
  });
  if (deleted.count === 0) {
    throw new NotFoundError('Trusted contact not found.');
  }
  res.json({ deleted: true });
});

safetyRouter.get('/contacts', optionalAuthenticate, listContactsHandler);
safetyRouter.post('/contacts', authenticate, validateBody(contactSchema), createContactHandler);
safetyRouter.delete('/contacts/:contactId', authenticate, deleteContactHandler);

safetyRouter.get('/trusted-contacts', optionalAuthenticate, listContactsHandler);
safetyRouter.post('/trusted-contacts', authenticate, validateBody(contactSchema), createContactHandler);
safetyRouter.delete('/trusted-contacts/:contactId', authenticate, deleteContactHandler);

safetyRouter.post(
  '/sos',
  optionalAuthenticate,
  validateBody(sosSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user?.userId ?? 'usr-101';
    const alert = await prisma.emergencySosAlert.create({
      data: {
        id: generatePrefixedId('SOS'),
        userId,
        rideId: req.body.rideId ?? null,
        latitude: req.body.latitude ?? null,
        longitude: req.body.longitude ?? null,
        locationLabel: req.body.locationLabel,
        status: 'active',
      },
    });

    const contacts = await prisma.trustedContact.findMany({
      where: { userId, notifyOnSos: true },
    });

    await prisma.notification.create({
      data: {
        id: generatePrefixedId('NTF'),
        userId,
        roleScope: 'customer',
        kind: 'sos',
        rideId: req.body.rideId ?? null,
        title: 'SOS Emergency Alert Triggered',
        body: `Safety team and ${contacts.length} trusted contacts have been alerted.`,
      },
    });

    await notifyAllAdmins({
      kind: 'sos',
      category: 'system_alert',
      title: 'SOS CRITICAL Alert Triggered',
      message: `Emergency SOS triggered at ${req.body.locationLabel}${req.body.rideId ? ` on ride ${req.body.rideId}` : ''}.`,
      targetRoute: '/safety',
      targetEntityId: alert.id,
      severity: 'critical',
      socketEvent: 'admin:sos_alert',
      socketPayload: { alertId: alert.id, rideId: req.body.rideId ?? null },
    });

    void pushNotificationsService
      .sendPushToUser({
        userId,
        roleScope: 'customer',
        kind: 'sos',
        title: 'SOS Emergency Alert Triggered',
        body: `Safety team and ${contacts.length} trusted contacts have been alerted.`,
        data: {
          screen: 'EmergencyAlert',
          alertId: alert.id,
          rideId: req.body.rideId ?? null,
        },
        bypassPrefs: true,
      })
      .catch(() => {});

    res.status(201).json({
      alert,
      emergencyDialNumber: '112',
      notifiedContacts: contacts,
    });
  })
);

safetyRouter.post(
  '/confirm-safe-place',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user?.userId ?? 'usr-101';
    const safePlaceId =
      typeof req.body?.safePlaceId === 'string' ? req.body.safePlaceId : null;
    await prisma.emergencySosAlert.updateMany({
      where: { userId, status: 'active' },
      data: { status: 'resolved', resolvedAt: new Date() },
    });
    res.json({ confirmed: true, safePlaceId, status: 'safe' });
  })
);

safetyRouter.post(
  '/sos/:alertId/resolve',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.emergencySosAlert.findFirst({
      where: { id: req.params.alertId, userId: req.user!.userId },
    });
    if (!existing) {
      throw new NotFoundError('SOS alert not found.');
    }
    const updated = await prisma.emergencySosAlert.update({
      where: { id: existing.id },
      data: { status: 'resolved', resolvedAt: new Date() },
    });
    res.json(updated);
  })
);

safetyRouter.post(
  '/share-ride',
  authenticate,
  validateBody(shareRideSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const shareToken = generateOpaqueToken(12);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const link = await prisma.rideShareLink.create({
      data: {
        id: generatePrefixedId('SHR'),
        rideId: req.body.rideId,
        userId: req.user!.userId,
        shareToken,
        expiresAt,
      },
    });

    res.status(201).json({
      id: link.id,
      rideId: link.rideId,
      shareToken: link.shareToken,
      shareUrl: `/api/v1/safety/share/${link.shareToken}`,
      expiresAtIso: link.expiresAt.toISOString(),
    });
  })
);

safetyRouter.get(
  '/share/:shareToken',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const link = await prisma.rideShareLink.findUnique({
      where: { shareToken: req.params.shareToken },
    });
    if (!link || link.expiresAt.getTime() < Date.now()) {
      throw new NotFoundError('Shared ride link is invalid or expired.');
    }
    const ride = await prisma.ride.findUnique({
      where: { id: link.rideId },
      include: { driver: true },
    });
    if (!ride) {
      throw new NotFoundError('Ride not found.');
    }
    res.json({
      rideId: ride.id,
      status: ride.status,
      pickupAddress: ride.pickupAddress,
      dropAddress: ride.dropAddress,
      captainName: ride.captainName,
      vehicleModelLabel: ride.vehicleModelLabel,
      vehiclePlateNumber: ride.vehiclePlateNumber,
      driverLocation: ride.driver
        ? {
            latitude: ride.driver.currentLat,
            longitude: ride.driver.currentLng,
            updatedAtIso: ride.driver.lastLocationAt?.toISOString() ?? null,
          }
        : null,
    });
  })
);
