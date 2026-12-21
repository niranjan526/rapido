import { getPrisma } from '../../db/prisma.js';
import { emitToDriver } from '../../realtime/socket.js';
import { generateFourDigitOtp, sha256 } from '../../utils/crypto.js';
import { moneyNumber } from '../../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors.js';

export type DerivedPassValidity =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'exhausted'
  | 'invalid'
  | 'unverified';

export function evaluateCustomerPassValidity(pass: {
  status: string;
  validUntil: Date;
  passType: { code: string };
  distancePassDetail?: { remainingKm: unknown } | null;
  routePassDetail?: { remainingRides: number } | null;
}): DerivedPassValidity {
  if (pass.status === 'cancelled') return 'invalid';
  const now = Date.now();
  if (pass.validUntil.getTime() < now || pass.status === 'expired') return 'expired';

  if (pass.passType.code === 'route') {
    if (!pass.routePassDetail) return 'unverified';
    if (pass.routePassDetail.remainingRides <= 0) return 'exhausted';
  } else if (pass.passType.code === 'distance') {
    if (!pass.distancePassDetail) return 'unverified';
    if (Number(pass.distancePassDetail.remainingKm) <= 0) return 'exhausted';
  }

  if (pass.validUntil.getTime() - now <= 48 * 60 * 60 * 1000) {
    return 'expiring_soon';
  }
  return 'active';
}

export const driverPassesService = {
  async listPasses(driverId: string, scope: 'all' | 'available' | 'accepted') {
    const prisma = getPrisma();
    const passes = await prisma.pass.findMany({
      include: {
        passType: true,
        customer: { select: { id: true, fullName: true, ratingAvg: true } },
        distancePassDetail: true,
        routePassDetail: true,
        driverPasses: { where: { driverId } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return passes
      .filter((p) => {
        const dp = p.driverPasses[0];
        if (scope === 'available') {
          return (!dp || dp.assignmentStatus === 'pending') && p.status === 'active';
        }
        if (scope === 'accepted') {
          return dp && (dp.assignmentStatus === 'accepted' || dp.assignmentStatus === 'active');
        }
        return true;
      })
      .map((p) => {
        const dp = p.driverPasses[0];
        const validity = evaluateCustomerPassValidity(p);
        return {
          id: p.id,
          passType: p.passType.code,
          tier: p.tier,
          vehicleCategory: p.vehicleCategory,
          title: p.title,
          status: p.status,
          validity,
          customer: p.customer,
          activatedAtIso: p.activatedAt.toISOString(),
          validUntilIso: p.validUntil.toISOString(),
          distanceDetails: p.distancePassDetail
            ? {
                entitledKm: moneyNumber(p.distancePassDetail.entitledKm),
                consumedKm: moneyNumber(p.distancePassDetail.consumedKm),
                remainingKm: moneyNumber(p.distancePassDetail.remainingKm),
              }
            : null,
          routeDetails: p.routePassDetail
            ? {
                originLabel: p.routePassDetail.originLabel,
                destinationLabel: p.routePassDetail.destinationLabel,
                totalRides: p.routePassDetail.totalRides,
                remainingRides: p.routePassDetail.remainingRides,
                dailyRideLimit: p.routePassDetail.dailyRideLimit,
                scheduledTimeLabel: p.routePassDetail.scheduledTimeLabel,
              }
            : null,
          driverAssignment: dp
            ? {
                id: dp.id,
                assignmentStatus: dp.assignmentStatus,
                acceptedAtIso: dp.acceptedAt?.toISOString() ?? null,
                rejectedAtIso: dp.rejectedAt?.toISOString() ?? null,
              }
            : null,
        };
      });
  },

  async getPassById(driverId: string, passId: string) {
    const pass = await getPrisma().pass.findUnique({
      where: { id: passId },
      include: {
        passType: true,
        customer: { select: { id: true, fullName: true, ratingAvg: true } },
        distancePassDetail: true,
        routePassDetail: true,
        driverPasses: { where: { driverId } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!pass) throw new NotFoundError('Pass not found.');

    return {
      ...pass,
      validity: evaluateCustomerPassValidity(pass),
      pricePaidInr: moneyNumber(pass.pricePaidInr),
    };
  },

  async acceptPass(driverId: string, passId: string) {
    const prisma = getPrisma();
    const driver = await prisma.driver.findUnique({
      where: { userId: driverId },
      select: { accountStatus: true },
    });
    if (!driver || driver.accountStatus !== 'active') {
      throw new ForbiddenError('Only active verified drivers can accept customer pass assignments.');
    }

    return prisma.$transaction(async (tx) => {
      const pass = await tx.pass.findUnique({
        where: { id: passId },
        include: { passType: true, distancePassDetail: true, routePassDetail: true },
      });
      if (!pass) throw new NotFoundError('Pass not found.');

      const validity = evaluateCustomerPassValidity(pass);
      if (validity !== 'active' && validity !== 'expiring_soon') {
        throw new ConflictError(`Cannot accept pass with validity status '${validity}'.`);
      }

      const existing = await tx.driverPass.findUnique({
        where: { passId_driverId: { passId, driverId } },
      });
      if (
        existing &&
        (existing.assignmentStatus === 'accepted' || existing.assignmentStatus === 'active')
      ) {
        throw new ConflictError('You have already accepted this pass assignment.');
      }

      const anotherActive = await tx.driverPass.findFirst({
        where: {
          passId,
          driverId: { not: driverId },
          assignmentStatus: { in: ['accepted', 'active'] },
        },
      });
      if (anotherActive) {
        throw new ConflictError('This customer pass is already assigned to another active driver.');
      }

      const now = new Date();
      const dp = await tx.driverPass.upsert({
        where: { passId_driverId: { passId, driverId } },
        update: {
          assignmentStatus: 'accepted',
          acceptedAt: now,
          activatedAt: now,
          expiresAt: pass.validUntil,
        },
        create: {
          passId,
          driverId,
          assignmentStatus: 'accepted',
          acceptedAt: now,
          activatedAt: now,
          expiresAt: pass.validUntil,
        },
      });

      await tx.passStatusHistory.create({
        data: {
          passId,
          driverPassId: dp.id,
          fromStatus: existing?.assignmentStatus ?? 'pending',
          toStatus: 'accepted',
          changedByUserId: driverId,
          reason: 'Driver accepted customer pass schedule',
        },
      });

      return dp;
    });
  },

  async rejectPass(driverId: string, passId: string, reason?: string) {
    const prisma = getPrisma();
    const pass = await prisma.pass.findUnique({ where: { id: passId } });
    if (!pass) throw new NotFoundError('Pass not found.');

    const existing = await prisma.driverPass.findUnique({
      where: { passId_driverId: { passId, driverId } },
    });
    if (existing?.assignmentStatus === 'accepted') {
      throw new ConflictError('Accepted pass must use reassignment instead of reject.');
    }

    const dp = await prisma.driverPass.upsert({
      where: { passId_driverId: { passId, driverId } },
      update: { assignmentStatus: 'rejected', rejectedAt: new Date(), notes: reason ?? null },
      create: {
        passId,
        driverId,
        assignmentStatus: 'rejected',
        rejectedAt: new Date(),
        notes: reason ?? null,
      },
    });

    await prisma.passStatusHistory.create({
      data: {
        passId,
        driverPassId: dp.id,
        fromStatus: existing?.assignmentStatus ?? 'pending',
        toStatus: 'rejected',
        changedByUserId: driverId,
        reason: reason ?? 'Driver declined pass offer',
      },
    });

    return dp;
  },

  async getPassUsage(driverId: string, passId: string) {
    const prisma = getPrisma();
    const usages = await prisma.passUsage.findMany({
      where: { passId, driverId },
      include: { ride: true },
      orderBy: { usedAt: 'desc' },
    });
    return usages.map((u) => ({
      ...u,
      distanceConsumedKm: moneyNumber(u.distanceConsumedKm),
      fareCoveredInr: moneyNumber(u.fareCoveredInr),
      driverPayoutInr: moneyNumber(u.driverPayoutInr),
      driverBonusInr: moneyNumber(u.driverBonusInr),
    }));
  },

  async getPassHistory(driverId: string) {
    const prisma = getPrisma();
    const driverPasses = await prisma.driverPass.findMany({
      where: { driverId },
      include: {
        pass: { include: { passType: true, statusHistory: { orderBy: { createdAt: 'desc' } } } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return driverPasses;
  },

  async listEligibleColleagues(currentDriverId: string) {
    const drivers = await getPrisma().driver.findMany({
      where: {
        userId: { not: currentDriverId },
        accountStatus: 'active',
      },
      include: {
        user: { select: { fullName: true } },
        driverVehicles: { where: { isActive: true }, include: { vehicle: true } },
      },
      orderBy: [{ availabilityStatus: 'asc' }, { ratingAvg: 'desc' }],
      take: 10,
    });

    return drivers.map((d, idx) => ({
      id: d.userId,
      name: d.user.fullName,
      rating: Number(d.ratingAvg),
      vehicle: d.driverVehicles[0]?.vehicle
        ? `${d.driverVehicles[0].vehicle.make} ${d.driverVehicles[0].vehicle.model} • ${d.driverVehicles[0].vehicle.plateNumber}`
        : 'Bike • Verified Captain',
      distanceKm: Number((1.2 + idx * 0.6).toFixed(1)),
      status:
        d.availabilityStatus === 'online' ? 'Online nearby' : 'Available for pass',
    }));
  },

  async reassignPassRide(
    driverId: string,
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
    return prisma.$transaction(async (tx) => {
      const ride = await tx.ride.findUnique({ where: { id: input.rideId } });
      if (!ride || (passId && ride.passId && ride.passId !== passId)) {
        throw new NotFoundError('Pass ride not found.');
      }
      if (ride.status === 'completed' || ride.status === 'cancelled') {
        throw new ConflictError('Completed or cancelled pass rides cannot be reassigned.');
      }

      let replacementDriverId: string | null = input.targetRiderId ?? null;
      if (input.mode === 'colleague' && !replacementDriverId) {
        throw new BadRequestError('targetRiderId is required for colleague handover.');
      }
      if (input.mode === 'dispatcher' && !replacementDriverId) {
        const candidate = await tx.driver.findFirst({
          where: { userId: { not: driverId }, accountStatus: 'active' },
          orderBy: { ratingAvg: 'desc' },
        });
        replacementDriverId = candidate?.userId ?? null;
      }

      // 1. Invalidate previous rider OTP
      await tx.otpVerification.updateMany({
        where: { rideId: ride.id, driverId, status: 'active' },
        data: { status: 'invalidated' },
      });

      // 2. Update ride + driverPass + fresh OTP for replacement driver
      if (replacementDriverId) {
        await tx.ride.update({
          where: { id: ride.id },
          data: { assignedDriverId: replacementDriverId },
        });

        await tx.driverPass.updateMany({
          where: { passId, driverId },
          data: { assignmentStatus: 'reassigned' },
        });

        await tx.driverPass.upsert({
          where: { passId_driverId: { passId, driverId: replacementDriverId } },
          update: { assignmentStatus: 'accepted', acceptedAt: new Date() },
          create: {
            passId,
            driverId: replacementDriverId,
            assignmentStatus: 'accepted',
            acceptedAt: new Date(),
          },
        });

        const freshCode = generateFourDigitOtp();
        await tx.otpVerification.create({
          data: {
            rideId: ride.id,
            driverId: replacementDriverId,
            target: ride.id,
            channel: 'ride_start',
            purpose: 'ride_start',
            scheduledDateIso: ride.scheduledDateIso ?? '',
            journeySlot: ride.journeySlot ?? '',
            codeHash: sha256(freshCode),
            status: 'active',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }

      const assignmentStatus = replacementDriverId ? 'reassigned' : 'reassignment_requested';
      await tx.rideAssignment.create({
        data: {
          rideId: ride.id,
          driverId: replacementDriverId ?? driverId,
          previousDriverId: driverId,
          mode: input.mode,
          status: assignmentStatus,
          reason: input.reason,
          note: input.note ?? null,
          unavailableWindow: input.unavailableWindow,
        },
      });

      await tx.passStatusHistory.create({
        data: {
          passId,
          fromStatus: 'accepted',
          toStatus: assignmentStatus,
          changedByUserId: driverId,
          reason: `${input.unavailableWindow} • ${input.reason}`,
        },
      });

      if (replacementDriverId) {
        await tx.notification.create({
          data: {
            driverId: replacementDriverId,
            rideId: ride.id,
            kind: 'pass_update',
            title: 'Pass Ride Assigned to You',
            detail: `${ride.pickupAddress} → ${ride.dropAddress} reassigned (${input.reason}).`,
          },
        });
        emitToDriver(replacementDriverId, 'pass:reassigned', {
          rideId: ride.id,
          passId,
          assignedDriverId: replacementDriverId,
        });
      }

      emitToDriver(driverId, 'otp:invalidated', { rideId: ride.id });

      return {
        rideId: ride.id,
        passId,
        assignmentStatus,
        previousDriverId: driverId,
        newAssignedDriverId: replacementDriverId,
        oldOtpInvalidated: true,
        customerPassPreserved: true,
      };
    });
  },
};
