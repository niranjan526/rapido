import crypto from 'node:crypto';
import { Decimal as Dec } from 'decimal.js';
import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import { emitToDriver, emitToRide } from '../../realtime/socket.js';
import { generateFourDigitOtp, sha256 } from '../../utils/crypto.js';
import { d, moneyNumber, moneyString, roundMoney } from '../../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  TooManyRequestsError,
} from '../../utils/errors.js';
import { haversineDistanceKm, isValidLatitude, isValidLongitude } from '../../utils/geo.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';
import {
  calculateDriverEarningsFromFare,
  calculateFareFromConfig,
} from '../finance/fareEngine.service.js';
import { evaluateCustomerPassValidity } from '../passes/driverPasses.service.js';

const gpsHeartbeatCooldown = new Map<string, number>();

export const driverRidesService = {
  async getDashboard(driverId: string) {
    const prisma = getPrisma();
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      driver,
      wallet,
      activeRide,
      requests,
      todayEarnings,
      todayTrips,
      passToday,
      passMonth,
      passLifetime,
      unreadNotifications,
    ] = await Promise.all([
      prisma.driver.findUnique({
        where: { userId: driverId },
        include: {
          user: { select: { fullName: true, avatarUrl: true } },
          driverVehicles: { where: { isActive: true }, include: { vehicle: true } },
        },
      }),
      prisma.wallet.findUnique({ where: { driverId } }),
      prisma.ride.findFirst({
        where: {
          assignedDriverId: driverId,
          status: { in: ['accepted', 'arrived', 'in_progress'] },
        },
        include: { customer: { select: { fullName: true, phone: true, ratingAvg: true } } },
      }),
      this.getEligibleRideRequests(driverId),
      prisma.driverEarning.findMany({
        where: { driverId, earnedAt: { gte: startOfDay } },
      }),
      prisma.ride.findMany({
        where: { assignedDriverId: driverId, status: 'completed', completedAt: { gte: startOfDay } },
      }),
      prisma.passUsage.count({ where: { driverId, usedAt: { gte: startOfDay } } }),
      prisma.passUsage.count({ where: { driverId, usedAt: { gte: startOfMonth } } }),
      prisma.passUsage.count({ where: { driverId } }),
      prisma.notification.count({ where: { driverId, isRead: false } }),
    ]);

    if (!driver) throw new NotFoundError('Driver profile not found.');

    const todayNet = todayEarnings.reduce((acc, e) => acc.plus(d(e.netEarningInr)), d(0));
    const todayDist = todayTrips.reduce(
      (acc, t) => acc.plus(d(t.actualDistanceKm ?? t.estimatedDistanceKm)),
      d(0)
    );

    return {
      driver: {
        userId: driverId,
        fullName: driver.user.fullName,
        captainCode: driver.captainCode,
        avatarUrl: driver.user.avatarUrl,
        accountStatus: driver.accountStatus,
        availabilityStatus: driver.availabilityStatus,
        isOnline: driver.availabilityStatus !== 'offline',
        currentHubId: driver.currentHubId,
        operatingZone: driver.operatingZone,
        rating: Number(driver.ratingAvg),
      },
      summary: {
        todayEarningsInr: moneyNumber(todayNet),
        completedCountToday: todayTrips.length,
        totalDistanceTodayKm: moneyNumber(todayDist),
        avgTripInr:
          todayTrips.length > 0 ? Math.round(moneyNumber(todayNet) / todayTrips.length) : 0,
        walletBalanceInr: wallet ? moneyNumber(wallet.balanceInr) : 0,
        unreadNotificationsCount: unreadNotifications,
      },
      passStats: {
        acceptedToday: passToday,
        thisMonth: passMonth,
        allTime: passLifetime,
      },
      activeRide,
      incomingRequests: requests,
    };
  },

  async getEligibleRideRequests(driverId: string) {
    const prisma = getPrisma();
    const driver = await prisma.driver.findUnique({
      where: { userId: driverId },
      include: {
        driverVehicles: { where: { isActive: true }, include: { vehicle: true } },
        services: true,
      },
    });
    if (!driver) throw new NotFoundError('Driver not found.');
    if (driver.accountStatus !== 'active' || driver.availabilityStatus === 'offline') {
      return [];
    }

    const activeVehicleCategory = driver.driverVehicles[0]?.vehicle.vehicleCategory;
    const passServiceEnabled =
      driver.services.find((s) => s.serviceKey === 'svc-pass')?.enabled ?? true;

    const now = new Date();
    const rides = await prisma.ride.findMany({
      where: {
        status: 'requested',
        assignedDriverId: null,
        OR: [{ requestExpiresAt: null }, { requestExpiresAt: { gt: now } }],
      },
      include: {
        customer: { select: { fullName: true, phone: true, ratingAvg: true } },
        pass: { include: { passType: true, distancePassDetail: true, routePassDetail: true } },
        assignments: { where: { driverId, status: 'rejected' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const dLat = driver.lastLatitude ? Number(driver.lastLatitude) : null;
    const dLng = driver.lastLongitude ? Number(driver.lastLongitude) : null;

    return rides
      .filter((r) => {
        if (r.assignments.length > 0) return false;
        if (activeVehicleCategory && r.vehicleCategory !== activeVehicleCategory) return false;
        if (r.bookingType !== 'standard' && !passServiceEnabled) return false;
        if (r.pass) {
          const val = evaluateCustomerPassValidity(r.pass);
          if (val !== 'active' && val !== 'expiring_soon') return false;
        }
        return true;
      })
      .map((r) => {
        const pickupDistKm =
          dLat !== null && dLng !== null && r.pickupLat && r.pickupLng
            ? haversineDistanceKm(dLat, dLng, Number(r.pickupLat), Number(r.pickupLng))
            : null;
        return {
          id: r.id,
          orderCode: r.orderCode,
          customerName: r.customer.fullName,
          customerRating: Number(r.customer.ratingAvg),
          vehicleCategory: r.vehicleCategory,
          bookingType: r.bookingType,
          pickupAddress: r.pickupAddress,
          dropAddress: r.dropAddress,
          estimatedDistanceKm: Number(r.estimatedDistanceKm),
          estimatedDurationMins: r.estimatedDurationMins,
          pickupDistanceKm: pickupDistKm,
          estimatedFareInr: moneyNumber(r.estimatedFareInr),
          paymentMode: r.paymentMode,
          isPassRide: r.bookingType !== 'standard',
          passTitle: r.pass?.title ?? null,
          passValidity: r.pass ? evaluateCustomerPassValidity(r.pass) : null,
          requestExpiresAtIso: r.requestExpiresAt?.toISOString() ?? null,
          notes: r.notes,
        };
      });
  },

  async acceptRide(driverId: string, rideId: string) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const driver = await tx.driver.findUnique({
        where: { userId: driverId },
      });
      if (!driver) throw new NotFoundError('Driver profile not found.');
      if (driver.accountStatus !== 'active') {
        throw new ForbiddenError('Account must be active/verified to accept rides.');
      }

      // Prevent multiple active assignments
      const existingActive = await tx.ride.findFirst({
        where: {
          assignedDriverId: driverId,
          status: { in: ['accepted', 'arrived', 'in_progress'] },
        },
        select: { id: true, orderCode: true },
      });
      if (existingActive) {
        throw new ConflictError(
          `Finish or cancel active ride ${existingActive.orderCode} before accepting another.`
        );
      }

      const ride = await tx.ride.findUnique({
        where: { id: rideId },
        include: { pass: { include: { passType: true, distancePassDetail: true, routePassDetail: true } } },
      });
      if (!ride) throw new NotFoundError('Ride request not found.');
      if (ride.status !== 'requested' || ride.assignedDriverId) {
        throw new ConflictError('Ride request is no longer available.');
      }
      if (ride.requestExpiresAt && ride.requestExpiresAt.getTime() < Date.now()) {
        throw new GoneError('Ride request timed out.');
      }
      if (ride.pass) {
        const validity = evaluateCustomerPassValidity(ride.pass);
        if (validity !== 'active' && validity !== 'expiring_soon') {
          throw new ConflictError(`Cannot accept ride: customer pass is ${validity}.`);
        }
      }

      const updatedRide = await tx.ride.update({
        where: { id: rideId },
        data: { assignedDriverId: driverId, status: 'accepted' },
      });

      await tx.driver.update({
        where: { userId: driverId },
        data: { availabilityStatus: 'busy', lastActiveAt: new Date() },
      });

      await tx.rideAssignment.create({
        data: {
          rideId,
          driverId,
          mode: 'dispatch',
          status: 'assigned',
          respondedAt: new Date(),
        },
      });

      await tx.rideStatusHistory.create({
        data: {
          rideId,
          fromStatus: 'requested',
          toStatus: 'accepted',
          changedByUserId: driverId,
          reason: 'Driver accepted ride request',
        },
      });

      // Generate hashed 4-digit ride start OTP scoped to this ride & driver
      const otpCode = generateFourDigitOtp();
      await tx.otpVerification.updateMany({
        where: { rideId, status: 'active', purpose: 'ride_start' },
        data: { status: 'invalidated' },
      });
      await tx.otpVerification.create({
        data: {
          rideId,
          driverId,
          target: rideId,
          channel: 'ride_start',
          purpose: 'ride_start',
          scheduledDateIso: ride.scheduledDateIso ?? '',
          journeySlot: ride.journeySlot ?? '',
          codeHash: sha256(otpCode),
          maxAttempts: env.OTP_MAX_ATTEMPTS,
          status: 'active',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });

      await tx.notification.create({
        data: {
          driverId,
          rideId,
          kind: 'ride_accepted',
          title: `Ride ${ride.orderCode} Accepted`,
          detail: `Head to ${ride.pickupAddress} and verify customer OTP.`,
        },
      });

      return {
        ride: updatedRide,
        // Returned in non-prod only so integration tests can verify end-to-end OTP flow without reading DB hashes
        ...(env.NODE_ENV !== 'production' ? { devRideStartOtp: otpCode } : {}),
      };
    });
  },

  async rejectRide(driverId: string, rideId: string, reason?: string) {
    const prisma = getPrisma();
    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundError('Ride request not found.');
    if (ride.status !== 'requested') {
      throw new ConflictError('Only open requested rides can be rejected.');
    }

    await prisma.rideAssignment.create({
      data: {
        rideId,
        driverId,
        mode: 'dispatch',
        status: 'rejected',
        reason: reason ?? 'Driver declined',
        respondedAt: new Date(),
      },
    });
    return { rejected: true, rideId };
  },

  async markArrived(driverId: string, rideId: string) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const ride = await tx.ride.findUnique({ where: { id: rideId } });
      if (!ride) throw new NotFoundError('Ride not found.');
      if (ride.assignedDriverId !== driverId) {
        throw new ForbiddenError('You are not assigned to this ride.');
      }
      if (ride.status !== 'accepted') {
        throw new ConflictError(`Cannot mark arrival from status '${ride.status}'.`);
      }

      const now = new Date();
      const updated = await tx.ride.update({
        where: { id: rideId },
        data: { status: 'arrived', arrivedAt: now },
      });

      await tx.rideStatusHistory.create({
        data: {
          rideId,
          fromStatus: 'accepted',
          toStatus: 'arrived',
          changedByUserId: driverId,
          reason: 'Driver arrived at pickup location',
        },
      });

      emitToRide(rideId, 'ride:arrived', { rideId, arrivedAtIso: now.toISOString() });
      return updated;
    });
  },

  async verifyOtpAndStartRide(
    driverId: string,
    rideId: string,
    otp: string
  ) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const ride = await tx.ride.findUnique({ where: { id: rideId } });
      if (!ride) throw new NotFoundError('Ride not found.');
      if (ride.status === 'cancelled') {
        throw new ConflictError('Ride has been cancelled.');
      }
      if (ride.status === 'in_progress' || ride.status === 'completed') {
        throw new ConflictError('Ride has already started or completed.');
      }
      if (ride.assignedDriverId !== driverId) {
        throw new ForbiddenError('This ride is not assigned to your driver account.');
      }

      const otpRecord = await tx.otpVerification.findFirst({
        where: { rideId, purpose: 'ride_start', status: { in: ['active', 'locked', 'expired'] } },
        orderBy: { createdAt: 'desc' },
      });

      if (!otpRecord || otpRecord.driverId !== driverId) {
        throw new ForbiddenError('OTP authorization missing or revoked for this driver.');
      }
      if (otpRecord.status === 'expired' || otpRecord.expiresAt.getTime() < Date.now()) {
        throw new GoneError('Ride start OTP has expired.');
      }
      if (otpRecord.status === 'locked' || otpRecord.attempts >= otpRecord.maxAttempts) {
        throw new TooManyRequestsError('Maximum OTP attempts exceeded. OTP is locked.', {
          attemptsRemaining: 0,
        });
      }

      if (sha256(otp.trim()) !== otpRecord.codeHash) {
        const nextAttempts = otpRecord.attempts + 1;
        const locked = nextAttempts >= otpRecord.maxAttempts;
        await tx.otpVerification.update({
          where: { id: otpRecord.id },
          data: { attempts: nextAttempts, status: locked ? 'locked' : 'active' },
        });
        const remaining = Math.max(0, otpRecord.maxAttempts - nextAttempts);
        if (locked) {
          throw new TooManyRequestsError('OTP locked after maximum invalid attempts.', {
            attemptsRemaining: 0,
          });
        }
        return {
          httpStatus: 422,
          body: {
            verified: false,
            status: 'incorrect',
            attemptsRemaining: remaining,
            message: `Incorrect OTP. ${remaining} attempt(s) left.`,
          },
        };
      }

      const now = new Date();
      await tx.otpVerification.update({
        where: { id: otpRecord.id },
        data: { status: 'verified', verifiedAt: now },
      });

      await tx.ride.update({
        where: { id: rideId },
        data: { status: 'in_progress', startedAt: now },
      });

      await tx.rideStatusHistory.create({
        data: {
          rideId,
          fromStatus: ride.status,
          toStatus: 'in_progress',
          changedByUserId: driverId,
          reason: 'Customer OTP verified and trip started',
        },
      });

      emitToRide(rideId, 'ride:started', { rideId, startedAtIso: now.toISOString() });

      return {
        httpStatus: 200,
        body: {
          verified: true,
          status: 'verified',
          verifiedAtIso: now.toISOString(),
          rideStatus: 'in_progress',
          message: 'OTP verified. Trip started.',
        },
      };
    });
  },

  async completeTrip(
    driverId: string,
    rideId: string,
    input: {
      actualDistanceKm?: number;
      actualDurationMins?: number;
      waitingMinutes?: number;
      tollsInr?: number;
      idempotencyKey: string;
    }
  ) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const existingWtx = await tx.walletTransaction.findUnique({
        where: { idempotencyKey: `ride-earn-${input.idempotencyKey}` },
      });
      if (existingWtx) {
        const completedRide = await tx.ride.findUnique({
          where: { id: rideId },
          include: { fareBreakdown: true, earnings: true },
        });
        return { duplicatePrevented: true, ride: completedRide };
      }

      const ride = await tx.ride.findUnique({
        where: { id: rideId },
        include: { pass: { include: { passType: true, distancePassDetail: true, routePassDetail: true } } },
      });
      if (!ride) throw new NotFoundError('Ride not found.');
      if (ride.assignedDriverId !== driverId) {
        throw new ForbiddenError('You are not assigned to complete this ride.');
      }
      if (ride.status !== 'in_progress') {
        throw new ConflictError(`Ride must be 'in_progress' to complete (current: '${ride.status}').`);
      }

      const driver = await tx.driver.findUnique({ where: { userId: driverId } });
      const cfg = await tx.pricingConfig.findUnique({
        where: { vehicleCategory: ride.vehicleCategory },
      });
      if (!driver || !cfg) throw new NotFoundError('Driver or pricing config missing.');

      const actualDistKm = input.actualDistanceKm ?? Number(ride.estimatedDistanceKm);
      const now = new Date();
      const elapsedMins = ride.startedAt
        ? Math.max(1, Math.round((now.getTime() - ride.startedAt.getTime()) / 60000))
        : ride.estimatedDurationMins;
      const actualDurationMins = input.actualDurationMins ?? elapsedMins;

      const fareResult = calculateFareFromConfig(cfg, {
        vehicleCategory: ride.vehicleCategory,
        distanceKm: actualDistKm,
        durationMins: actualDurationMins,
        waitingMinutes: input.waitingMinutes ?? ride.waitingMinutes,
        surgeMultiplier: Number(ride.surgeMultiplier),
        tollsInr: input.tollsInr ?? Number(ride.tollsInr),
        discountInr: Number(ride.discountInr),
        tripTimestamp: ride.startedAt ?? now,
      });

      const accessPassActive = Boolean(
        driver.activeAccessPassExpiresAt && driver.activeAccessPassExpiresAt.getTime() > now.getTime()
      );
      const earningsResult = calculateDriverEarningsFromFare({
        cfg,
        grossFareInr: fareResult.grossFareInr,
        gstTaxInr: fareResult.gstTaxInr,
        bookingType: ride.bookingType,
        accessPassActive,
      });

      const updatedRide = await tx.ride.update({
        where: { id: rideId },
        data: {
          status: 'completed',
          actualDistanceKm: String(actualDistKm),
          actualDurationMins,
          finalFareInr: fareResult.grossFareInr,
          completedAt: now,
        },
      });

      await tx.fareBreakdown.create({
        data: {
          rideId,
          pricingConfigId: fareResult.pricingConfigId,
          baseFareInr: fareResult.baseFareInr,
          distanceFareInr: fareResult.distanceFareInr,
          timeFareInr: fareResult.timeFareInr,
          waitingFareInr: fareResult.waitingFareInr,
          surgeExtraInr: fareResult.surgeExtraInr,
          nightChargeInr: fareResult.nightChargeInr,
          tollsInr: fareResult.tollsInr,
          discountInr: fareResult.discountInr,
          gstTaxInr: fareResult.gstTaxInr,
          grossFareInr: fareResult.grossFareInr,
        },
      });

      await tx.platformCommission.create({
        data: {
          rideId,
          driverId,
          commissionPercent: earningsResult.commissionPercent,
          grossFareInr: earningsResult.grossFareInr,
          commissionInr: earningsResult.platformCommissionInr,
          waivedByAccessPass: earningsResult.waivedByAccessPass,
        },
      });

      let passUsageId: string | null = null;
      if (ride.pass) {
        const dp = await tx.driverPass.findUnique({
          where: { passId_driverId: { passId: ride.pass.id, driverId } },
        });
        const usage = await tx.passUsage.create({
          data: {
            passId: ride.pass.id,
            driverPassId: dp?.id ?? null,
            rideId,
            driverId,
            distanceConsumedKm:
              ride.pass.passType.code === 'distance' ? String(actualDistKm) : '0.00',
            ridesConsumed: 1,
            fareCoveredInr: fareResult.grossFareInr,
            driverPayoutInr: earningsResult.netEarningInr,
            driverBonusInr: earningsResult.incentiveInr,
          },
        });
        passUsageId = usage.id;

        if (ride.pass.passType.code === 'distance' && ride.pass.distancePassDetail) {
          const det = ride.pass.distancePassDetail;
          const deducted = Dec.min(d(det.remainingKm), d(actualDistKm));
          const nextConsumed = roundMoney(d(det.consumedKm).plus(deducted));
          const nextRemaining = Dec.max(0, roundMoney(d(det.entitledKm).minus(nextConsumed)));
          await tx.distancePassDetail.update({
            where: { id: det.id },
            data: {
              consumedKm: moneyString(nextConsumed),
              remainingKm: moneyString(nextRemaining),
            },
          });
          if (nextRemaining.lte(0)) {
            await tx.pass.update({ where: { id: ride.pass.id }, data: { status: 'exhausted' } });
          }
        } else if (ride.pass.passType.code === 'route' && ride.pass.routePassDetail) {
          const nextRemRides = Math.max(0, ride.pass.routePassDetail.remainingRides - 1);
          await tx.routePassDetail.update({
            where: { id: ride.pass.routePassDetail.id },
            data: { remainingRides: nextRemRides },
          });
          if (nextRemRides <= 0) {
            await tx.pass.update({ where: { id: ride.pass.id }, data: { status: 'exhausted' } });
          }
        }
      }

      const earning = await tx.driverEarning.create({
        data: {
          driverId,
          rideId,
          passUsageId,
          earningType: ride.bookingType === 'standard' ? 'ride' : 'pass_ride',
          grossFareInr: earningsResult.grossFareInr,
          platformCommissionInr: earningsResult.platformCommissionInr,
          bonusInr: earningsResult.bonusInr,
          incentiveInr: earningsResult.incentiveInr,
          netEarningInr: earningsResult.netEarningInr,
          accessPassApplied: earningsResult.waivedByAccessPass,
        },
      });

      const wallet = await tx.wallet.findUnique({ where: { driverId } });
      if (wallet) {
        const before = d(wallet.balanceInr);
        const net = d(earningsResult.netEarningInr);
        const after = roundMoney(before.plus(net));

        await tx.wallet.update({
          where: { id: wallet.id },
          data: { balanceInr: moneyString(after) },
        });

        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            driverId,
            txType: 'credit',
            category: ride.bookingType === 'standard' ? 'ride_earning' : 'pass_earning',
            title: `Ride Fare Settlement (${ride.orderCode})`,
            subtitle: `${ride.paymentMode} • Net ₹${earningsResult.netEarningInr}`,
            amountInr: earningsResult.netEarningInr,
            balanceBeforeInr: moneyString(before),
            balanceAfterInr: moneyString(after),
            status: 'completed',
            referenceId: rideId,
            idempotencyKey: `ride-earn-${input.idempotencyKey}`,
          },
        });
      }

      const groupId = crypto.randomUUID();
      await tx.financialLedger.createMany({
        data: [
          {
            entryGroupId: groupId,
            accountSide: 'customer_payable',
            direction: 'debit',
            amountInr: fareResult.grossFareInr,
            referenceType: 'ride',
            referenceId: rideId,
            description: `Customer fare for ${ride.orderCode}`,
          },
          {
            entryGroupId: groupId,
            accountSide: 'platform_revenue',
            direction: 'credit',
            amountInr: earningsResult.platformCommissionInr,
            referenceType: 'ride',
            referenceId: rideId,
            description: `Platform commission for ${ride.orderCode}`,
          },
          {
            entryGroupId: groupId,
            accountSide: 'driver_wallet',
            direction: 'credit',
            amountInr: earningsResult.netEarningInr,
            referenceType: 'ride',
            referenceId: rideId,
            description: `Driver net credit for ${ride.orderCode}`,
          },
        ],
      });

      await tx.rideStatusHistory.create({
        data: {
          rideId,
          fromStatus: 'in_progress',
          toStatus: 'completed',
          changedByUserId: driverId,
          reason: 'Trip completed and settled',
        },
      });

      await tx.driver.update({
        where: { userId: driverId },
        data: {
          availabilityStatus: 'online',
          totalTrips: { increment: 1 },
          totalDistanceKm: { increment: actualDistKm },
          lastActiveAt: now,
        },
      });

      emitToRide(rideId, 'ride:completed', { rideId, finalFareInr: fareResult.grossFareInr });
      emitToDriver(driverId, 'earning:credited', {
        rideId,
        netEarningInr: moneyNumber(earningsResult.netEarningInr),
      });

      return {
        duplicatePrevented: false,
        ride: updatedRide,
        fareBreakdown: fareResult,
        earning,
      };
    });
  },

  async cancelRide(
    driverId: string,
    rideId: string,
    input: { reason: string; cancelledBy: 'customer' | 'driver' }
  ) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const ride = await tx.ride.findUnique({ where: { id: rideId } });
      if (!ride) throw new NotFoundError('Ride not found.');
      if (ride.assignedDriverId !== driverId) {
        throw new ForbiddenError('You are not assigned to this ride.');
      }
      if (ride.status === 'completed' || ride.status === 'cancelled') {
        throw new ConflictError(`Cannot cancel ride in status '${ride.status}'.`);
      }

      const now = new Date();
      let cancellationCreditInr = '0.00';

      if (input.cancelledBy === 'customer' && ride.arrivedAt) {
        const cfg = await tx.pricingConfig.findUnique({
          where: { vehicleCategory: ride.vehicleCategory },
        });
        const waitMins = (now.getTime() - ride.arrivedAt.getTime()) / 60000;
        const threshold = cfg?.cancellationFreeWaitMins ?? 3;
        if (cfg && waitMins >= threshold) {
          cancellationCreditInr = moneyString(cfg.cancellationFeeInr);
          const wallet = await tx.wallet.findUnique({ where: { driverId } });
          if (wallet) {
            const before = d(wallet.balanceInr);
            const fee = d(cancellationCreditInr);
            const after = roundMoney(before.plus(fee));
            await tx.wallet.update({
              where: { id: wallet.id },
              data: { balanceInr: moneyString(after) },
            });
            await tx.walletTransaction.create({
              data: {
                walletId: wallet.id,
                driverId,
                txType: 'credit',
                category: 'cancellation_fee',
                title: `Cancellation Protection (${ride.orderCode})`,
                subtitle: `Credited after ${threshold}-min pickup wait`,
                amountInr: cancellationCreditInr,
                balanceBeforeInr: moneyString(before),
                balanceAfterInr: moneyString(after),
                status: 'completed',
                referenceId: rideId,
                idempotencyKey: `cancel-fee-${rideId}`,
              },
            });
          }

          await tx.driverEarning.create({
            data: {
              driverId,
              rideId,
              earningType: 'cancellation_fee',
              grossFareInr: cancellationCreditInr,
              platformCommissionInr: '0.00',
              netEarningInr: cancellationCreditInr,
            },
          });
        }
      }

      const updated = await tx.ride.update({
        where: { id: rideId },
        data: {
          status: 'cancelled',
          cancelReason: input.reason,
          cancelledBy: input.cancelledBy,
          cancelledAt: now,
        },
      });

      await tx.otpVerification.updateMany({
        where: { rideId, status: 'active' },
        data: { status: 'invalidated' },
      });

      await tx.rideStatusHistory.create({
        data: {
          rideId,
          fromStatus: ride.status,
          toStatus: 'cancelled',
          changedByUserId: driverId,
          reason: `${input.cancelledBy}: ${input.reason}`,
        },
      });

      await tx.driver.update({
        where: { userId: driverId },
        data: { availabilityStatus: 'online', lastActiveAt: now },
      });

      emitToRide(rideId, 'ride:cancelled', { rideId, reason: input.reason });

      return {
        ride: updated,
        cancellationProtectionCreditedInr: Number(cancellationCreditInr),
      };
    });
  },

  async listRides(
    driverId: string,
    query: { status?: string; from?: string; to?: string; q?: string; page?: unknown; limit?: unknown }
  ) {
    const params = parsePagination(query);
    const prisma = getPrisma();
    const dateFilter: Record<string, Date> = {};
    if (query.from) dateFilter.gte = new Date(query.from);
    if (query.to) dateFilter.lte = new Date(query.to);

    const where: Record<string, unknown> = {
      assignedDriverId: driverId,
      ...(query.status ? { status: query.status } : {}),
      ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}),
      ...(query.q
        ? {
            OR: [
              { orderCode: { contains: query.q, mode: 'insensitive' } },
              { pickupAddress: { contains: query.q, mode: 'insensitive' } },
              { dropAddress: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.ride.findMany({
        where,
        include: {
          customer: { select: { fullName: true, phone: true, ratingAvg: true } },
          pass: { include: { passType: true, distancePassDetail: true, routePassDetail: true } },
          fareBreakdown: true,
          earnings: { where: { driverId } },
        },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.limit,
      }),
      prisma.ride.count({ where }),
    ]);

    return buildPaginatedResponse(items, total, params);
  },

  async getRideDetail(driverId: string, rideId: string) {
    const ride = await getPrisma().ride.findUnique({
      where: { id: rideId },
      include: {
        customer: { select: { fullName: true, phone: true, ratingAvg: true } },
        pass: { include: { passType: true, distancePassDetail: true, routePassDetail: true } },
        assignments: { orderBy: { assignedAt: 'asc' } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        fareBreakdown: true,
        earnings: { where: { driverId } },
        rating: true,
      },
    });
    if (!ride) throw new NotFoundError('Ride not found.');
    if (ride.assignedDriverId && ride.assignedDriverId !== driverId && ride.status !== 'requested') {
      throw new ForbiddenError('You do not have access to another driver\'s ride.');
    }

    return {
      ...ride,
      passValidity: ride.pass ? evaluateCustomerPassValidity(ride.pass) : null,
    };
  },

  async updateDriverLocation(
    driverId: string,
    input: {
      latitude: number;
      longitude: number;
      heading?: number;
      speedKmh?: number;
      accuracyMeters?: number;
      rideId?: string;
    }
  ) {
    if (!isValidLatitude(input.latitude) || !isValidLongitude(input.longitude)) {
      throw new BadRequestError('Invalid latitude or longitude coordinates.');
    }

    const nowMs = Date.now();
    const lastMs = gpsHeartbeatCooldown.get(driverId) ?? 0;
    if (nowMs - lastMs < env.GPS_MIN_UPDATE_INTERVAL_MS) {
      return { throttled: true, recorded: false };
    }
    gpsHeartbeatCooldown.set(driverId, nowMs);

    const prisma = getPrisma();
    const now = new Date();
    await prisma.driver.update({
      where: { userId: driverId },
      data: {
        lastLatitude: input.latitude,
        lastLongitude: input.longitude,
        lastLocationAt: now,
        lastActiveAt: now,
      },
    });

    const loc = await prisma.driverLocation.create({
      data: {
        driverId,
        latitude: input.latitude,
        longitude: input.longitude,
        heading: input.heading ?? null,
        speedKmh: input.speedKmh ?? null,
        accuracyMeters: input.accuracyMeters ?? null,
      },
    });

    if (input.rideId) {
      const ride = await prisma.ride.findFirst({
        where: { id: input.rideId, assignedDriverId: driverId },
        select: { id: true },
      });
      if (!ride) throw new ForbiddenError('Cannot update tracking for an unassigned ride.');

      await prisma.tripLocation.create({
        data: {
          rideId: ride.id,
          driverId,
          latitude: input.latitude,
          longitude: input.longitude,
          speedKmh: input.speedKmh ?? null,
        },
      });
      emitToRide(ride.id, 'trip:driver_location', {
        rideId: ride.id,
        driverId,
        latitude: input.latitude,
        longitude: input.longitude,
        recordedAtIso: now.toISOString(),
      });
    }

    return { throttled: false, recorded: true, locationId: loc.id, recordedAtIso: now.toISOString() };
  },

  async listLocationHistory(driverId: string, rideId?: string) {
    if (rideId) {
      const ride = await getPrisma().ride.findUnique({ where: { id: rideId } });
      if (!ride || ride.assignedDriverId !== driverId) {
        throw new ForbiddenError('Access restricted to assigned driver.');
      }
      return getPrisma().tripLocation.findMany({
        where: { rideId },
        orderBy: { recordedAt: 'asc' },
      });
    }
    return getPrisma().driverLocation.findMany({
      where: { driverId },
      orderBy: { recordedAt: 'desc' },
      take: 100,
    });
  },

  async getRatingsSummary(driverId: string) {
    const prisma = getPrisma();
    const [driver, ratings] = await Promise.all([
      prisma.driver.findUnique({
        where: { userId: driverId },
        select: { ratingAvg: true, totalTrips: true },
      }),
      prisma.rating.findMany({
        where: { driverId },
        include: {
          customer: { select: { fullName: true } },
          ride: { select: { orderCode: true, createdAt: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      averageRating: driver ? Number(driver.ratingAvg) : 0,
      totalReviews: ratings.length,
      totalTrips: driver?.totalTrips ?? 0,
      reviews: ratings,
    };
  },
};
