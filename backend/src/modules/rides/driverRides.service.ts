import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import {
  broadcastToOnlineCaptains,
  emitToDriver,
  emitToRide,
  emitToUser,
} from '../../realtime/socket.js';
import { decryptOtpCode, generatePrefixedId, sha256 } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors.js';
import { haversineDistanceKm } from '../../utils/geo.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';
import * as paymentsService from '../payments/payments.service.js';
import * as rideOtpService from '../rideOtp/rideOtp.service.js';
import * as ridesService from './rides.service.js';

async function getDriverOrThrow(userId: string) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({
    where: { userId },
    include: {
      user: true,
      vehicles: { where: { isPrimary: true }, include: { vehicle: true } },
    },
  });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }
  return driver;
}

export const driverRidesService = {
  async getDashboard(userId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [todayEarnings, wallet, activeRide, nearbyRequests, openPassOffers, unreadCount] =
      await Promise.all([
        prisma.driverEarning.findMany({
          where: { driverId: driver.id, earnedAt: { gte: todayStart } },
        }),
        prisma.wallet.findUnique({
          where: { userId_accountScope: { userId, accountScope: 'captain' } },
        }),
        prisma.ride.findFirst({
          where: {
            driverId: driver.id,
            status: { in: ['accepted', 'arrived', 'in_progress'] },
          },
          include: {
            fareBreakdown: true,
            customer: { select: { id: true, fullName: true, phone: true, ratingAvg: true } },
          },
        }),
        this.getEligibleRideRequests(userId),
        prisma.pass.count({
          where: {
            status: 'active',
            assignedDriverId: null,
            passKind: { in: ['route_pass', 'distance_pass'] },
          },
        }),
        prisma.notification.count({
          where: { userId, roleScope: 'captain', isRead: false },
        }),
      ]);

    const todayNet = todayEarnings.reduce(
      (acc, item) => acc.plus(d(item.netEarningInr)),
      d(0)
    );

    return {
      driver: {
        id: driver.id,
        captainCode: driver.captainCode,
        fullName: driver.user.fullName,
        accountStatus: driver.accountStatus,
        availabilityStatus: driver.availabilityStatus,
        isOnline: driver.isOnline,
        activeZoneId: driver.activeZoneId,
        activeZoneName: driver.activeZoneName,
        rating: Number(driver.ratingAvg),
        totalTrips: driver.totalTrips,
        acceptanceRate: Number(driver.acceptanceRate),
        completionRate: Number(driver.completionRate),
      },
      metrics: {
        todayEarningsInr: moneyNumber(todayNet),
        todayTripsCount: todayEarnings.length,
        walletBalanceInr: wallet ? moneyNumber(wallet.balanceInr) : 0,
        onlineSecondsToday: driver.onlineSecondsToday,
        openPassOffersCount: openPassOffers,
        unreadNotificationsCount: unreadCount,
      },
      activeRide,
      nearbyRequests,
    };
  },

  async getEligibleRideRequests(userId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const now = new Date();

    const rejected = await prisma.rideAssignment.findMany({
      where: { driverId: driver.id, status: 'rejected' },
      select: { rideId: true },
    });
    const rejectedIds = rejected.map((r) => r.rideId);

    const openRides = await prisma.ride.findMany({
      where: {
        status: { in: ['requested', 'searching'] },
        driverId: null,
        customerId: { not: userId },
        id: rejectedIds.length > 0 ? { notIn: rejectedIds } : undefined,
        OR: [{ requestExpiresAt: null }, { requestExpiresAt: { gt: now } }],
      },
      include: {
        customer: { select: { id: true, fullName: true, phone: true, ratingAvg: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const dLat = driver.currentLat ?? 17.4486;
    const dLng = driver.currentLng ?? 78.3908;

    return openRides.map((r) => ({
      ...r,
      estimatedDistanceKm: Number(r.estimatedDistanceKm),
      estimatedFareInr: moneyNumber(r.estimatedFareInr),
      pickupDistanceKm: haversineDistanceKm(dLat, dLng, r.pickupLat, r.pickupLng),
    }));
  },

  async listRides(
    userId: string,
    query: { page?: unknown; limit?: unknown; status?: string; search?: string; from?: string; to?: string }
  ) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const pagination = parsePagination(query);

    const where = {
      driverId: driver.id,
      ...(query.status && query.status !== 'all' ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { orderCode: { contains: query.search, mode: 'insensitive' as const } },
              { pickupAddress: { contains: query.search, mode: 'insensitive' as const } },
              { dropAddress: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.ride.count({ where }),
      prisma.ride.findMany({
        where,
        include: {
          fareBreakdown: true,
          earnings: true,
          customer: { select: { id: true, fullName: true, phone: true, ratingAvg: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
    ]);

    return buildPaginatedResponse(
      items.map((r) => ({
        ...r,
        estimatedDistanceKm: Number(r.estimatedDistanceKm),
        actualDistanceKm: r.actualDistanceKm ? Number(r.actualDistanceKm) : null,
        estimatedFareInr: moneyNumber(r.estimatedFareInr),
        finalFareInr: r.finalFareInr ? moneyNumber(r.finalFareInr) : null,
      })),
      total,
      pagination
    );
  },

  async getRideDetail(userId: string, rideId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const ride = await prisma.ride.findUnique({
      where: { id: rideId },
      include: {
        fareBreakdown: true,
        earnings: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        tripLocations: { orderBy: { recordedAt: 'asc' } },
        customer: { select: { id: true, fullName: true, phone: true, ratingAvg: true } },
      },
    });
    if (!ride) {
      throw new NotFoundError('Ride not found.');
    }
    if (ride.driverId && ride.driverId !== driver.id) {
      throw new ForbiddenError('This ride is assigned to another Captain.');
    }
    return ride;
  },

  async acceptRide(userId: string, rideId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    if (driver.accountStatus !== 'verified') {
      throw new ForbiddenError('Verify KYC account before accepting rides.', 'DRIVER_NOT_VERIFIED');
    }

    const activeOther = await prisma.ride.findFirst({
      where: {
        driverId: driver.id,
        status: { in: ['accepted', 'arrived', 'in_progress'] },
      },
    });
    if (activeOther) {
      throw new ConflictError(
        `Complete active ride (${activeOther.orderCode}) before accepting another ride.`,
        { activeRideId: activeOther.id },
        'MULTIPLE_ACTIVE_RIDES'
      );
    }

    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) {
      throw new NotFoundError('Ride request not found.');
    }
    if (ride.customerId === userId) {
      throw new ForbiddenError(
        'You cannot accept your own customer ride request.',
        'SELF_RIDE_FORBIDDEN'
      );
    }
    if (ride.requestExpiresAt && ride.requestExpiresAt.getTime() < Date.now()) {
      throw new ConflictError('Ride request has timed out.', undefined, 'REQUEST_TIMEOUT');
    }

    const primaryVehicle = driver.vehicles[0]?.vehicle ?? null;
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.ride.updateMany({
        where: {
          id: rideId,
          status: { in: ['requested', 'searching'] },
          driverId: null,
        },
        data: {
          driverId: driver.id,
          vehicleId: primaryVehicle?.id ?? null,
          captainName: driver.user.fullName,
          captainRating: driver.ratingAvg,
          vehicleModelLabel: primaryVehicle
            ? `${primaryVehicle.brand} ${primaryVehicle.model}`
            : null,
          vehiclePlateNumber: primaryVehicle?.registrationNumber ?? null,
          status: 'accepted',
          acceptedAt: now,
        },
      });
      if (claim.count === 0) {
        throw new ConflictError(
          'Ride request has already been accepted or cancelled.',
          undefined,
          'RIDE_UNAVAILABLE'
        );
      }

      await tx.driver.update({
        where: { id: driver.id },
        data: { availabilityStatus: 'busy', isOnline: true },
      });

      await tx.rideAssignment.create({
        data: {
          id: generatePrefixedId('RA'),
          rideId: ride.id,
          driverId: driver.id,
          status: 'accepted',
          respondedAt: now,
        },
      });

      await tx.rideStatusHistory.create({
        data: {
          id: generatePrefixedId('RSH'),
          rideId: ride.id,
          fromStatus: ride.status,
          toStatus: 'accepted',
          changedById: driver.id,
          actorRole: 'driver',
          reason: `Accepted by Captain ${driver.captainCode}`,
        },
      });

      return tx.ride.findUnique({ where: { id: ride.id } });
    });

    let devRideStartOtp: string | undefined;
    if (env.NODE_ENV !== 'production') {
      const activeOtp = await prisma.otpVerification.findFirst({
        where: { rideId: ride.id, channel: 'ride_start', status: 'pending' },
        orderBy: { createdAt: 'desc' },
      });
      if (activeOtp?.codeEncrypted) {
        devRideStartOtp = decryptOtpCode(activeOtp.codeEncrypted) ?? undefined;
      } else {
        const createdOtp = await rideOtpService.createOrRefreshRideOtp({
          rideId: ride.id,
          userId: ride.customerId,
          bookingType: ride.bookingType,
          passId: ride.passId,
          scheduledDateIso: ride.scheduledDateIso,
          journeySlot: ride.journeySlot,
        });
        devRideStartOtp = createdOtp.otpCode;
      }
    }

    const acceptedPayload = {
      rideId: ride.id,
      status: 'accepted',
      driverId: driver.id,
      captainCode: driver.captainCode,
      captainName: driver.user.fullName,
      captainRating: Number(driver.ratingAvg),
      driverTotalTrips: driver.totalTrips,
      driverLat: driver.currentLat ?? null,
      driverLng: driver.currentLng ?? null,
      vehicleModelLabel: primaryVehicle
        ? `${primaryVehicle.brand} ${primaryVehicle.model}`
        : null,
      vehiclePlateNumber: primaryVehicle?.registrationNumber ?? null,
    };
    emitToRide(ride.id, 'ride:status', acceptedPayload);
    if (ride.customerId) {
      emitToUser(ride.customerId, 'ride:status', acceptedPayload);
      emitToUser(ride.customerId, 'ride:accepted', acceptedPayload);
      void pushNotificationsService
        .dispatchUserNotification({
          userId: ride.customerId,
          roleScope: 'customer',
          kind: 'ride_accepted',
          rideId: ride.id,
          title: `Captain ${driver.user.fullName} Assigned`,
          body: `${driver.user.fullName}${primaryVehicle?.registrationNumber ? ` (${primaryVehicle.registrationNumber})` : ''} is on the way to pickup.`,
          screen: 'RideAccepted',
        })
        .catch(() => {});
    }
    broadcastToOnlineCaptains('ride:claimed', { rideId: ride.id, driverId: driver.id });

    return {
      ...updated,
      ...(devRideStartOtp ? { devRideStartOtp } : {}),
    };
  },

  async rejectRide(userId: string, rideId: string, reason?: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) {
      throw new NotFoundError('Ride request not found.');
    }

    await prisma.rideAssignment.create({
      data: {
        id: generatePrefixedId('RA'),
        rideId: ride.id,
        driverId: driver.id,
        status: 'rejected',
        reason: reason ?? 'Declined by Captain',
        respondedAt: new Date(),
      },
    });

    return { rejected: true, rideId: ride.id };
  },

  async markArrived(userId: string, rideId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundError('Ride not found.');
    if (ride.driverId !== driver.id) {
      throw new ForbiddenError('Unauthorized for this ride.');
    }
    if (ride.status !== 'accepted') {
      throw new ConflictError(`Cannot mark arrived when ride is in status '${ride.status}'.`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.ride.update({
        where: { id: ride.id },
        data: { status: 'arrived', arrivedAt: new Date() },
      });
      await tx.rideStatusHistory.create({
        data: {
          id: generatePrefixedId('RSH'),
          rideId: ride.id,
          fromStatus: 'accepted',
          toStatus: 'arrived',
          changedById: driver.id,
          actorRole: 'driver',
          reason: 'Captain arrived at pickup point',
        },
      });
      return u;
    });

    const arrivedPayload = {
      rideId: ride.id,
      status: 'arrived',
      arrivedAtIso: updated.arrivedAt?.toISOString() ?? new Date().toISOString(),
    };
    emitToRide(ride.id, 'ride:status', arrivedPayload);
    if (ride.customerId) {
      emitToUser(ride.customerId, 'ride:status', arrivedPayload);
      emitToUser(ride.customerId, 'ride:arrived', arrivedPayload);
      void pushNotificationsService
        .dispatchUserNotification({
          userId: ride.customerId,
          roleScope: 'customer',
          kind: 'ride_arrived',
          rideId: ride.id,
          title: 'Captain Arrived at Pickup',
          body: `${driver.user.fullName} has arrived at ${ride.pickupAddress}. Share your 4-digit OTP.`,
          screen: 'RideAccepted',
        })
        .catch(() => {});
    }
    return updated;
  },

  async verifyOtpAndStartRide(userId: string, rideId: string, submittedOtp: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundError('Ride not found.');

    if (ride.driverId && ride.driverId !== driver.id) {
      return {
        httpStatus: 403,
        body: {
          verified: false,
          error: { code: 'UNAUTHORIZED_RIDER', message: 'Ride belongs to another Captain.' },
        },
      };
    }

    if (ride.status !== 'accepted' && ride.status !== 'arrived') {
      return {
        httpStatus: 409,
        body: {
          verified: false,
          error: {
            code: 'INVALID_STATE_TRANSITION',
            message: `Cannot start ride from status '${ride.status}'.`,
          },
        },
      };
    }

    const otpChallenge = await prisma.otpVerification.findFirst({
      where: {
        rideId: ride.id,
        channel: 'ride_start',
        status: { not: 'invalidated' },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpChallenge) {
      return {
        httpStatus: 404,
        body: {
          verified: false,
          error: { code: 'OTP_NOT_FOUND', message: 'No active boarding OTP for this ride.' },
        },
      };
    }

    if (otpChallenge.status === 'locked' || otpChallenge.attempts >= otpChallenge.maxAttempts) {
      return {
        httpStatus: 429,
        body: {
          verified: false,
          error: { code: 'OTP_LOCKED', message: 'Too many invalid boarding OTP attempts.' },
        },
      };
    }

    if (otpChallenge.status === 'expired' || otpChallenge.expiresAt.getTime() <= Date.now()) {
      await prisma.otpVerification.update({
        where: { id: otpChallenge.id },
        data: { status: 'expired' },
      });
      return {
        httpStatus: 410,
        body: {
          verified: false,
          error: { code: 'OTP_EXPIRED', message: 'Boarding OTP has expired.' },
        },
      };
    }

    if (sha256(submittedOtp.trim()) !== otpChallenge.codeHash) {
      const nextAttempts = otpChallenge.attempts + 1;
      const locked = nextAttempts >= otpChallenge.maxAttempts;
      await prisma.otpVerification.update({
        where: { id: otpChallenge.id },
        data: {
          attempts: nextAttempts,
          status: locked ? 'locked' : otpChallenge.status,
        },
      });
      return {
        httpStatus: locked ? 429 : 422,
        body: {
          verified: false,
          error: {
            code: locked ? 'OTP_LOCKED' : 'INVALID_RIDE_OTP',
            message: locked
              ? 'Too many incorrect boarding OTP attempts.'
              : 'Incorrect 4-digit customer boarding OTP.',
            details: { remainingAttempts: Math.max(0, otpChallenge.maxAttempts - nextAttempts) },
          },
        },
      };
    }

    const now = new Date();
    const updatedRide = await prisma.$transaction(async (tx) => {
      await tx.otpVerification.update({
        where: { id: otpChallenge.id },
        data: { status: 'verified', verifiedAt: now, driverId: driver.id },
      });
      const r = await tx.ride.update({
        where: { id: ride.id },
        data: {
          driverId: ride.driverId ?? driver.id,
          status: 'in_progress',
          startedAt: now,
        },
      });
      await tx.rideStatusHistory.create({
        data: {
          id: generatePrefixedId('RSH'),
          rideId: ride.id,
          fromStatus: ride.status,
          toStatus: 'in_progress',
          changedById: driver.id,
          actorRole: 'driver',
          reason: 'Customer boarding OTP verified; trip started',
        },
      });
      return r;
    });

    const startedPayload = {
      rideId: ride.id,
      status: 'in_progress',
      startedAtIso: updatedRide.startedAt?.toISOString() ?? new Date().toISOString(),
    };
    emitToRide(ride.id, 'ride:status', startedPayload);
    if (ride.customerId) {
      emitToUser(ride.customerId, 'ride:status', startedPayload);
      emitToUser(ride.customerId, 'ride:started', startedPayload);
      void pushNotificationsService
        .dispatchUserNotification({
          userId: ride.customerId,
          roleScope: 'customer',
          kind: 'ride_started',
          rideId: ride.id,
          title: 'Ride Started',
          body: `Your ride to ${ride.dropAddress} is now in progress.`,
          screen: 'RideInProgress',
        })
        .catch(() => {});
    }

    return {
      httpStatus: 200,
      body: {
        verified: true,
        rideStatus: updatedRide.status,
        ride: updatedRide,
      },
    };
  },

  async updateDriverLocation(
    userId: string,
    input: {
      latitude: number;
      longitude: number;
      heading?: number;
      speedKmh?: number;
      accuracyMeters?: number;
      rideId?: string;
    }
  ) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const now = new Date();

    await prisma.driver.update({
      where: { id: driver.id },
      data: {
        currentLat: input.latitude,
        currentLng: input.longitude,
        lastLocationAt: now,
        lastActiveAt: now,
      },
    });

    await prisma.driverLocation.create({
      data: {
        id: generatePrefixedId('LOC'),
        driverId: driver.id,
        latitude: input.latitude,
        longitude: input.longitude,
        heading: input.heading ?? null,
        speedKmh: input.speedKmh ?? null,
        accuracyMeters: input.accuracyMeters ?? null,
        recordedAt: now,
      },
    });

    if (input.rideId) {
      const ride = await prisma.ride.findUnique({ where: { id: input.rideId } });
      if (!ride || ride.driverId !== driver.id) {
        throw new ForbiddenError('Cannot update trip location for unassigned ride.');
      }
      await prisma.tripLocation.create({
        data: {
          id: generatePrefixedId('TLOC'),
          rideId: ride.id,
          driverId: driver.id,
          latitude: input.latitude,
          longitude: input.longitude,
          heading: input.heading ?? null,
          speedKmh: input.speedKmh ?? null,
          recordedAt: now,
        },
      });
      const locationEventPayload = {
        rideId: ride.id,
        driverId: driver.id,
        latitude: input.latitude,
        longitude: input.longitude,
        heading: input.heading ?? null,
        speedKmh: input.speedKmh ?? null,
        recordedAtIso: now.toISOString(),
      };
      emitToRide(ride.id, 'ride:driver_location', locationEventPayload);
      emitToRide(ride.id, 'trip:driver_location', locationEventPayload);
      emitToDriver(driver.id, 'trip:driver_location', locationEventPayload);
      if (ride.customerId) {
        emitToUser(ride.customerId, 'trip:driver_location', locationEventPayload);
      }
    }

    return {
      stored: true,
      driverId: driver.id,
      latitude: input.latitude,
      longitude: input.longitude,
      recordedAtIso: now.toISOString(),
    };
  },

  async listLocationHistory(userId: string, rideId?: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    if (rideId) {
      const ride = await prisma.ride.findUnique({ where: { id: rideId } });
      if (!ride || ride.driverId !== driver.id) {
        throw new ForbiddenError('Unauthorized ride location history access.');
      }
      return prisma.tripLocation.findMany({
        where: { rideId, driverId: driver.id },
        orderBy: { recordedAt: 'asc' },
        take: 200,
      });
    }
    return prisma.driverLocation.findMany({
      where: { driverId: driver.id },
      orderBy: { recordedAt: 'desc' },
      take: 100,
    });
  },

  async completeTrip(
    userId: string,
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
    const driver = await getDriverOrThrow(userId);
    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundError('Ride not found.');
    if (ride.driverId && ride.driverId !== driver.id) {
      throw new ForbiddenError('Ride is assigned to another Captain.');
    }
    if (
      ride.status !== 'in_progress' &&
      ride.status !== 'completed'
    ) {
      throw new ConflictError(
        `Trip must be verified & in_progress before completion (current: '${ride.status}').`
      );
    }

    const completed = await ridesService.completeRide(rideId, input, 'driver', driver.id);
    return {
      ...completed,
      duplicatePrevented: Boolean(completed.idempotent),
      earning: completed.driverEarning,
    };
  },

  async cancelRide(
    userId: string,
    rideId: string,
    input: { reason: string; cancelledBy: 'customer' | 'driver' }
  ) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundError('Ride not found.');
    if (ride.driverId && ride.driverId !== driver.id) {
      throw new ForbiddenError('Ride belongs to another Captain.');
    }
    if (!['requested', 'accepted', 'arrived'].includes(ride.status)) {
      throw new ConflictError(`Cannot cancel ride from status '${ride.status}'.`);
    }

    const cfg = await prisma.pricingConfig.findUnique({
      where: { vehicleCategory: ride.vehicleCategory },
    });
    const freeWaitMins = cfg?.cancellationFreeWaitMins ?? 3;
    const cancelFee = d(cfg?.cancellationFeeInr ?? '25.00');
    const waitedMins = ride.arrivedAt
      ? Math.floor((Date.now() - ride.arrivedAt.getTime()) / 60000)
      : 0;
    const eligibleForProtection =
      input.cancelledBy === 'customer' && (waitedMins >= freeWaitMins || ride.waitingMinutes >= freeWaitMins);

    const updated = await prisma.$transaction(async (tx) => {
      const cancelled = await tx.ride.update({
        where: { id: ride.id },
        data: {
          status: 'cancelled',
          cancelReason: input.reason,
          cancelledBy: input.cancelledBy,
          cancelledAt: new Date(),
          deductedDistanceKm: '0.00',
        },
      });

      await tx.driver.update({
        where: { id: driver.id },
        data: { availabilityStatus: driver.isOnline ? 'online' : 'offline' },
      });

      await tx.rideStatusHistory.create({
        data: {
          id: generatePrefixedId('RSH'),
          rideId: ride.id,
          fromStatus: ride.status,
          toStatus: 'cancelled',
          changedById: driver.id,
          actorRole: input.cancelledBy,
          reason: input.reason,
        },
      });

      if (eligibleForProtection && cancelFee.gt(0)) {
        await tx.driverEarning.create({
          data: {
            id: generatePrefixedId('ERN'),
            driverId: driver.id,
            rideId: ride.id,
            earningKind: 'cancellation_protection',
            grossFareInr: cancelFee.toFixed(2),
            platformCommissionInr: '0.00',
            commissionPercent: '0.00',
            netEarningInr: cancelFee.toFixed(2),
          },
        });

        const wallet = await tx.wallet.upsert({
          where: { userId_accountScope: { userId: driver.userId, accountScope: 'captain' } },
          update: {},
          create: {
            id: generatePrefixedId('WLT'),
            userId: driver.userId,
            accountScope: 'captain',
            balanceInr: '0.00',
          },
        });
        const before = d(wallet.balanceInr);
        const after = before.plus(cancelFee);
        await tx.wallet.update({
          where: { id: wallet.id },
          data: {
            balanceInr: after.toFixed(2),
            lifetimeEarnedInr: d(wallet.lifetimeEarnedInr).plus(cancelFee).toFixed(2),
          },
        });
        await tx.walletTransaction.create({
          data: {
            id: generatePrefixedId('WTX'),
            walletId: wallet.id,
            userId: driver.userId,
            roleScope: 'captain',
            txType: 'credit',
            category: 'cancellation_protection',
            title: `Cancellation Protection (${ride.orderCode})`,
            subtitle: 'Customer wait compensation credited',
            amountInr: cancelFee.toFixed(2),
            balanceBeforeInr: before.toFixed(2),
            balanceAfterInr: after.toFixed(2),
            status: 'completed',
            referenceId: ride.id,
          },
        });
        await tx.financialLedger.create({
          data: {
            id: generatePrefixedId('LED'),
            driverId: driver.id,
            rideId: ride.id,
            entryType: 'cancellation_protection_credit',
            accountBucket: 'driver_wallet',
            direction: 'CREDIT',
            amountInr: cancelFee.toFixed(2),
            referenceId: ride.id,
          },
        });
      }

      return cancelled;
    });

    await rideOtpService.invalidateRideOtpsForRide(ride.id);
    const gatewayRefund = await paymentsService.refundCapturedRidePayment(
      ride.id,
      input.reason
    );
    const cancelPayload = {
      rideId: ride.id,
      status: 'cancelled',
      cancelledBy: input.cancelledBy,
      reason: input.reason,
    };
    emitToRide(ride.id, 'ride:status', cancelPayload);
    if (ride.customerId) {
      emitToUser(ride.customerId, 'ride:status', cancelPayload);
      void pushNotificationsService
        .dispatchUserNotification({
          userId: ride.customerId,
          roleScope: 'customer',
          kind: 'cancellation',
          rideId: ride.id,
          title: 'Ride Cancelled',
          body: `Ride ${ride.orderCode} was cancelled: ${input.reason}.`,
          screen: 'Notifications',
        })
        .catch(() => {});
    }
    broadcastToOnlineCaptains('ride:cancelled', cancelPayload);

    return {
      cancelled: true,
      cancellationProtectionCreditedInr: eligibleForProtection ? moneyNumber(cancelFee) : 0,
      gatewayRefund,
      ride: updated,
    };
  },

  async getRatingsSummary(userId: string) {
    const prisma = getPrisma();
    const driver = await getDriverOrThrow(userId);
    const ratings = await prisma.rating.findMany({
      where: { driverId: driver.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of ratings) {
      const k = Math.min(5, Math.max(1, r.score)) as 1 | 2 | 3 | 4 | 5;
      counts[k] += 1;
    }

    return {
      averageRating: Number(driver.ratingAvg),
      totalRatings: ratings.length,
      breakdown: counts,
      reviews: ratings.map((r) => ({
        id: r.id,
        rideId: r.rideId,
        score: r.score,
        feedback: r.feedback,
        tags: r.tags,
        createdAtIso: r.createdAt.toISOString(),
      })),
    };
  },
};
