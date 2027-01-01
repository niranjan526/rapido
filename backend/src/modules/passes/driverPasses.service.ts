import { getPrisma } from '../../db/prisma.js';
import { emitToDriver } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { moneyNumber } from '../../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';
import * as rideOtpService from '../rideOtp/rideOtp.service.js';

async function getDriverOrThrow(userId: string) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }
  return driver;
}

function serializeDriverPassView(p: {
  id: string;
  passKind: string;
  customerName: string | null;
  customerPhone: string | null;
  title: string;
  vehicleCategory: string;
  priceInr: { toString(): string };
  status: string;
  assignedDriverId: string | null;
  driverAcceptanceStatus: string;
  startsAt: Date;
  expiresAt: Date;
  distanceDetails: {
    totalKm: { toString(): string };
    usedKm: { toString(): string };
    remainingKm: { toString(): string };
  } | null;
  routeDetails: {
    originAddress: string;
    destinationAddress: string;
    originLat: number;
    originLng: number;
    destinationLat: number;
    destinationLng: number;
    permittedRadiusKm: { toString(): string };
    totalPermittedRides: number;
    ridesUsed: number;
    morningSlotLabel: string;
    eveningSlotLabel: string;
  } | null;
  driverPasses: Array<{ assignmentStatus: string; acceptedAt: Date | null }>;
}) {
  return {
    id: p.id,
    passKind: p.passKind,
    title: p.title,
    vehicleCategory: p.vehicleCategory,
    customerName: p.customerName,
    customerPhone: p.customerPhone,
    priceInr: moneyNumber(p.priceInr),
    status: p.status,
    assignedDriverId: p.assignedDriverId,
    driverAcceptanceStatus: p.driverAcceptanceStatus,
    myAssignmentStatus: p.driverPasses[0]?.assignmentStatus ?? 'pending',
    startsAtIso: p.startsAt.toISOString(),
    expiresAtIso: p.expiresAt.toISOString(),
    distanceDetails: p.distanceDetails
      ? {
          totalKm: Number(p.distanceDetails.totalKm),
          usedKm: Number(p.distanceDetails.usedKm),
          remainingKm: Number(p.distanceDetails.remainingKm),
        }
      : null,
    routeDetails: p.routeDetails
      ? {
          originAddress: p.routeDetails.originAddress,
          destinationAddress: p.routeDetails.destinationAddress,
          originLat: p.routeDetails.originLat,
          originLng: p.routeDetails.originLng,
          destinationLat: p.routeDetails.destinationLat,
          destinationLng: p.routeDetails.destinationLng,
          permittedRadiusKm: Number(p.routeDetails.permittedRadiusKm),
          totalPermittedRides: p.routeDetails.totalPermittedRides,
          ridesUsed: p.routeDetails.ridesUsed,
          morningSlotLabel: p.routeDetails.morningSlotLabel,
          eveningSlotLabel: p.routeDetails.eveningSlotLabel,
        }
      : null,
  };
}

export const driverPassesService = {
  async listPasses(userId: string, filter: 'all' | 'available' | 'accepted') {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const now = new Date();

    const passes = await prisma.pass.findMany({
      where: {
        passKind: { in: ['route_pass', 'distance_pass'] },
        ...(filter === 'available'
          ? {
              status: 'active',
              expiresAt: { gt: now },
              assignedDriverId: null,
              driverAcceptanceStatus: 'pending',
            }
          : filter === 'accepted'
            ? {
                assignedDriverId: driver.id,
              }
            : {}),
      },
      include: {
        distanceDetails: true,
        routeDetails: true,
        driverPasses: { where: { driverId: driver.id } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return passes.map(serializeDriverPassView);
  },

  async getPassById(userId: string, passId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const pass = await prisma.pass.findUnique({
      where: { id: passId },
      include: {
        distanceDetails: true,
        routeDetails: true,
        driverPasses: { where: { driverId: driver.id } },
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 20 },
        usages: { orderBy: { usedAt: 'desc' }, take: 20 },
      },
    });
    if (!pass) {
      throw new NotFoundError('Pass not found.');
    }

    return {
      ...serializeDriverPassView(pass),
      statusHistory: pass.statusHistory,
      usages: pass.usages.map((u) => ({
        ...u,
        kmConsumed: Number(u.kmConsumed),
        remainingKmSnapshot: u.remainingKmSnapshot ? Number(u.remainingKmSnapshot) : null,
        fareCoveredInr: moneyNumber(u.fareCoveredInr),
        driverIncentiveInr: moneyNumber(u.driverIncentiveInr),
      })),
    };
  },

  async acceptPass(userId: string, passId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    if (driver.accountStatus !== 'verified') {
      throw new ForbiddenError('Driver must be KYC verified to accept pass offers.');
    }

    const pass = await prisma.pass.findUnique({ where: { id: passId } });
    if (!pass) {
      throw new NotFoundError('Pass not found.');
    }
    if (pass.status !== 'active' || pass.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestError('Cannot accept an expired or inactive pass.', undefined, 'PASS_EXPIRED');
    }
    if (pass.assignedDriverId === driver.id) {
      throw new ConflictError('You have already accepted this pass.', undefined, 'DUPLICATE_PASS_ACCEPTANCE');
    }
    if (pass.assignedDriverId && pass.assignedDriverId !== driver.id) {
      throw new ConflictError('Pass is already assigned to another Captain.', undefined, 'PASS_ALREADY_ASSIGNED');
    }

    const now = new Date();
    const assignment = await prisma.$transaction(async (tx) => {
      const claim = await tx.pass.updateMany({
        where: {
          id: pass.id,
          status: 'active',
          assignedDriverId: null,
        },
        data: {
          assignedDriverId: driver.id,
          driverAcceptanceStatus: 'accepted',
        },
      });
      if (claim.count === 0) {
        throw new ConflictError('Pass could not be accepted (already claimed).');
      }

      const dp = await tx.driverPass.upsert({
        where: { driverId_passId: { driverId: driver.id, passId: pass.id } },
        update: {
          assignmentStatus: 'accepted',
          acceptedAt: now,
          rejectionReason: null,
        },
        create: {
          id: generatePrefixedId('DPA'),
          driverId: driver.id,
          passId: pass.id,
          passCategory: pass.passKind,
          assignmentStatus: 'accepted',
          acceptedAt: now,
        },
      });

      await tx.passStatusHistory.create({
        data: {
          id: generatePrefixedId('PSH'),
          passId: pass.id,
          fromStatus: pass.driverAcceptanceStatus,
          toStatus: 'accepted',
          changedById: driver.id,
          reason: `Accepted by Captain ${driver.captainCode}`,
        },
      });

      return dp;
    });

    return { accepted: true, passId: pass.id, assignment };
  },

  async rejectPass(userId: string, passId: string, reason?: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const pass = await prisma.pass.findUnique({ where: { id: passId } });
    if (!pass) {
      throw new NotFoundError('Pass not found.');
    }

    await prisma.$transaction(async (tx) => {
      await tx.driverPass.upsert({
        where: { driverId_passId: { driverId: driver.id, passId: pass.id } },
        update: {
          assignmentStatus: 'rejected',
          rejectionReason: reason ?? 'Unavailable for route timing',
        },
        create: {
          id: generatePrefixedId('DPA'),
          driverId: driver.id,
          passId: pass.id,
          passCategory: pass.passKind,
          assignmentStatus: 'rejected',
          rejectionReason: reason ?? 'Unavailable for route timing',
        },
      });

      await tx.passStatusHistory.create({
        data: {
          id: generatePrefixedId('PSH'),
          passId: pass.id,
          fromStatus: pass.driverAcceptanceStatus,
          toStatus: 'rejected',
          changedById: driver.id,
          reason: reason ?? 'Rejected by Captain',
        },
      });
    });

    return { rejected: true, passId: pass.id };
  },

  async getPassUsage(userId: string, passId: string) {
    const prisma = getPrisma();
    await getDriverOrThrow(userId);
    const usages = await prisma.passUsage.findMany({
      where: { passId },
      orderBy: { usedAt: 'desc' },
      take: 50,
    });
    return usages.map((u) => ({
      ...u,
      kmConsumed: Number(u.kmConsumed),
      remainingKmSnapshot: u.remainingKmSnapshot ? Number(u.remainingKmSnapshot) : null,
      fareCoveredInr: moneyNumber(u.fareCoveredInr),
      driverIncentiveInr: moneyNumber(u.driverIncentiveInr),
      usedAtIso: u.usedAt.toISOString(),
    }));
  },

  async getPassHistory(userId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const entries = await prisma.driverPass.findMany({
      where: { driverId: driver.id },
      include: {
        pass: { include: { routeDetails: true, distanceDetails: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return entries;
  },

  async listEligibleColleagues(userId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const colleagues = await prisma.driver.findMany({
      where: {
        id: { not: driver.id },
        accountStatus: 'verified',
        availabilityStatus: { not: 'busy' },
      },
      include: {
        user: { select: { fullName: true, phone: true } },
        vehicles: { where: { isPrimary: true }, include: { vehicle: true } },
      },
      take: 20,
    });

    return colleagues.map((c) => ({
      driverId: c.id,
      captainCode: c.captainCode,
      fullName: c.user.fullName,
      phone: c.user.phone,
      activeZoneName: c.activeZoneName,
      isOnline: c.isOnline,
      rating: Number(c.ratingAvg),
      vehicle: c.vehicles[0]?.vehicle ?? null,
    }));
  },

  async reassignPassRide(
    userId: string,
    passId: string,
    input: {
      rideId: string;
      mode: 'colleague' | 'dispatcher';
      targetRiderId?: string;
      unavailableWindow: string;
      reason: string;
      note?: string;
    }
  ) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);

    const pass = await prisma.pass.findUnique({ where: { id: passId } });
    if (!pass) {
      throw new NotFoundError('Pass not found.');
    }

    const ride = await prisma.ride.findUnique({ where: { id: input.rideId } });
    if (!ride) {
      throw new NotFoundError('Pass ride not found.');
    }

    let targetDriver = null;
    if (input.mode === 'colleague') {
      if (!input.targetRiderId) {
        throw new BadRequestError('targetRiderId is required for colleague reassignment.');
      }
      targetDriver = await prisma.driver.findUnique({
        where: { id: input.targetRiderId },
        include: { user: true },
      });
      if (!targetDriver || targetDriver.accountStatus !== 'verified') {
        throw new NotFoundError('Target colleague Captain not found or not verified.');
      }
    }

    const invalidatedOtpCount = await rideOtpService.invalidateRideOtpsForRide(ride.id);

    await prisma.$transaction(async (tx) => {
      await tx.pass.update({
        where: { id: pass.id },
        data: {
          assignedDriverId: targetDriver ? targetDriver.id : null,
          driverAcceptanceStatus: targetDriver ? 'accepted' : 'reassigned',
        },
      });

      await tx.ride.update({
        where: { id: ride.id },
        data: {
          driverId: targetDriver ? targetDriver.id : null,
          status: targetDriver ? 'accepted' : 'requested',
          captainName: targetDriver ? targetDriver.user.fullName : null,
          captainRating: targetDriver ? targetDriver.ratingAvg : null,
        },
      });

      await tx.driverPass.updateMany({
        where: { driverId: driver.id, passId: pass.id },
        data: {
          assignmentStatus: 'reassigned',
          rejectionReason: `${input.reason} (${input.unavailableWindow})`,
        },
      });

      if (targetDriver) {
        await tx.driverPass.upsert({
          where: { driverId_passId: { driverId: targetDriver.id, passId: pass.id } },
          update: { assignmentStatus: 'accepted', acceptedAt: new Date() },
          create: {
            id: generatePrefixedId('DPA'),
            driverId: targetDriver.id,
            passId: pass.id,
            passCategory: pass.passKind,
            assignmentStatus: 'accepted',
            acceptedAt: new Date(),
          },
        });

        await tx.notification.create({
          data: {
            id: generatePrefixedId('NTF'),
            userId: targetDriver.userId,
            roleScope: 'captain',
            kind: 'ride_request',
            rideId: ride.id,
            title: 'Colleague Pass Ride Reassigned to You',
            body: `${driver.captainCode} handed over pass ride ${ride.orderCode} (${input.unavailableWindow}).`,
          },
        });
      }

      await tx.passStatusHistory.create({
        data: {
          id: generatePrefixedId('PSH'),
          passId: pass.id,
          fromStatus: pass.driverAcceptanceStatus,
          toStatus: targetDriver ? 'reassigned_to_colleague' : 'returned_to_dispatcher',
          changedById: driver.id,
          reason: `${input.reason}${input.note ? ` - ${input.note}` : ''}`,
        },
      });
    });

    if (targetDriver) {
      emitToDriver(targetDriver.id, 'pass:reassigned', {
        passId: pass.id,
        rideId: ride.id,
        unavailableWindow: input.unavailableWindow,
      });
      void pushNotificationsService
        .sendPushToUser({
          userId: targetDriver.userId,
          roleScope: 'captain',
          kind: 'ride_request',
          title: 'Colleague Pass Ride Reassigned to You',
          body: `${driver.captainCode} handed over pass ride ${ride.orderCode} (${input.unavailableWindow}).`,
          data: { screen: 'RiderRideDetail', rideId: ride.id, passId: pass.id },
        })
        .catch(() => {});
    }

    return {
      reassigned: true,
      mode: input.mode,
      passId: pass.id,
      rideId: ride.id,
      targetRiderId: targetDriver?.id ?? null,
      newAssignedDriverId: targetDriver?.id ?? null,
      oldOtpInvalidated: invalidatedOtpCount > 0,
      customerPassPreserved: true,
      invalidatedOtpCount,
    };
  },
};
