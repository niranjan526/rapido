import { VEHICLE_PRICING_CATALOG, type VehicleCategory } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { emitToDriver, broadcastToHub } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import * as rideOtpService from '../rideOtp/rideOtp.service.js';

export async function listCustomerRoutePasses(userId: string) {
  const prisma = getPrisma();
  const passes = await prisma.pass.findMany({
    where: { customerId: userId, passKind: 'route_pass' },
    include: {
      routeDetails: true,
      dailyRides: { orderBy: { rideDateIso: 'desc' }, take: 7 },
      scheduleChanges: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
    orderBy: { createdAt: 'desc' },
  });

  return passes.map((p) => ({
    id: p.id,
    planId: p.planId,
    title: p.title,
    routeName: p.routeDetails?.routeName || p.title,
    pickupStop: p.routeDetails?.pickupStop || p.routeDetails?.originAddress || '',
    dropStop: p.routeDetails?.dropStop || p.routeDetails?.destinationAddress || '',
    originAddress: p.routeDetails?.originAddress ?? '',
    destinationAddress: p.routeDetails?.destinationAddress ?? '',
    morningTime: p.routeDetails?.morningSlotLabel ?? '09:00 AM',
    eveningTime: p.routeDetails?.eveningSlotLabel ?? '06:30 PM',
    vehicleCategory: p.vehicleCategory,
    priceInr: moneyNumber(p.priceInr),
    savingsInr: moneyNumber(p.savingsInr),
    totalPermittedRides: p.routeDetails?.totalPermittedRides ?? 60,
    ridesUsed: p.routeDetails?.ridesUsed ?? 0,
    totalDays: p.routeDetails?.totalDays ?? 30,
    daysRemaining: p.routeDetails?.daysRemaining ?? 30,
    status: p.status,
    startsAtIso: p.startsAt.toISOString(),
    expiresAtIso: p.expiresAt.toISOString(),
    dailyRides: p.dailyRides,
    scheduleChanges: p.scheduleChanges,
  }));
}

export async function purchaseRoutePass(
  userId: string,
  input: {
    planId: string;
    tier?: string;
    vehicleId?: VehicleCategory;
    pickupStop?: string;
    dropStop?: string;
    pickupAddress?: string;
    dropAddress?: string;
    routeName?: string;
    morningTime?: string;
    eveningTime?: string;
    scheduledTimeLabel?: string;
    vehicleCategory?: VehicleCategory;
    pickupLat?: number;
    pickupLng?: number;
    dropLat?: number;
    dropLng?: number;
    paymentMethodId?: string;
    paymentMethod?: string;
  }
) {
  const prisma = getPrisma();
  const plan = await prisma.passPlan.findUnique({ where: { id: input.planId } });
  if (!plan || plan.passKind !== 'route_pass') {
    throw new NotFoundError('Route Pass plan not found.');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  const validityDays = plan.validityDays || 30;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + validityDays * 24 * 60 * 60 * 1000);
  const price = d(plan.priceInr);
  const vehicleCat =
    input.vehicleCategory ??
    input.vehicleId ??
    (plan.defaultVehicleCategory as VehicleCategory) ??
    'bike';
  const todayIso = now.toISOString().slice(0, 10);
  const pickupStop = input.pickupStop || input.pickupAddress || 'Madhapur Metro Station';
  const dropStop = input.dropStop || input.dropAddress || 'Mindspace Hitech City';
  const morningLabel = input.morningTime || input.scheduledTimeLabel || '09:00 AM';
  const eveningLabel = input.eveningTime || '06:30 PM';
  const payMode = input.paymentMethod ?? input.paymentMethodId ?? '';

  const passType = await prisma.passType.upsert({
    where: { code: 'route_pass' },
    update: {},
    create: {
      id: 'pt-route',
      code: 'route_pass',
      name: 'Route Pass',
      description: 'Fixed pickup-to-destination daily commute subscription pass',
      defaultValidityDays: 30,
    },
  });

  const cfg =
    VEHICLE_PRICING_CATALOG[(vehicleCat as VehicleCategory) || 'bike'] ??
    VEHICLE_PRICING_CATALOG.bike;

  const created = await prisma.$transaction(async (tx) => {
    if (payMode === 'wallet' || payMode === 'pm-wallet') {
      const wallet = await tx.wallet.findUnique({
        where: { userId_accountScope: { userId, accountScope: 'customer' } },
      });
      if (!wallet || d(wallet.balanceInr).lt(price)) {
        throw new BadRequestError('Insufficient wallet balance.', undefined, 'INSUFFICIENT_WALLET_BALANCE');
      }
      const before = d(wallet.balanceInr);
      const after = before.minus(price);
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceInr: after.toFixed(2) },
      });
      await tx.walletTransaction.create({
        data: {
          id: generatePrefixedId('WTX'),
          walletId: wallet.id,
          userId,
          roleScope: 'customer',
          txType: 'debit',
          category: 'pass_purchase',
          title: `Purchased ${plan.title}`,
          subtitle: `${pickupStop} <-> ${dropStop}`,
          amountInr: price.toFixed(2),
          balanceBeforeInr: before.toFixed(2),
          balanceAfterInr: after.toFixed(2),
          status: 'completed',
        },
      });
    }

    const pass = await tx.pass.create({
      data: {
        id: generatePrefixedId('RP'),
        passTypeId: passType.id,
        planId: plan.id,
        passKind: 'route_pass',
        customerId: userId,
        customerName: user?.fullName ?? null,
        customerPhone: user?.phone ?? null,
        title: input.routeName || `${pickupStop} <-> ${dropStop}`,
        vehicleCategory: cfg.id,
        priceInr: price.toFixed(2),
        savingsInr: '0.00',
        status: 'active',
        startsAt: now,
        expiresAt,
      },
    });

    const detail = await tx.routePassDetail.create({
      data: {
        id: generatePrefixedId('RPD'),
        passId: pass.id,
        routeName: input.routeName || `${pickupStop} <-> ${dropStop}`,
        pickupStop,
        dropStop,
        originAddress: pickupStop,
        destinationAddress: dropStop,
        originLat: input.pickupLat ?? 17.4486,
        originLng: input.pickupLng ?? 78.3908,
        destinationLat: input.dropLat ?? 17.4435,
        destinationLng: input.dropLng ?? 78.3772,
        totalPermittedRides: validityDays * 2,
        ridesUsed: 0,
        totalDays: validityDays,
        daysRemaining: validityDays,
        morningSlotLabel: morningLabel,
        eveningSlotLabel: eveningLabel,
      },
    });

    const morningRide = await tx.ride.create({
      data: {
        id: generatePrefixedId('RID'),
        orderCode: `UR-RPM-${Date.now().toString(36).toUpperCase().slice(-5)}`,
        customerId: userId,
        bookingType: 'route_pass',
        passId: pass.id,
        journeySlot: 'morning',
        vehicleCategory: cfg.id,
        vehicleLabel: cfg.name,
        pickupAddress: pickupStop,
        pickupLat: input.pickupLat ?? 17.4486,
        pickupLng: input.pickupLng ?? 78.3908,
        dropAddress: dropStop,
        dropLat: input.dropLat ?? 17.4435,
        dropLng: input.dropLng ?? 78.3772,
        quotedFareInr: '0.00',
        estimatedDistanceKm: '4.50',
        estimatedDurationMins: 14,
        estimatedFareInr: '72.00',
        passCoverageStatus: 'covered_by_route_pass',
        coveredDistanceKm: '4.50',
        scheduledDateIso: todayIso,
        scheduledTimeLabel: morningLabel,
        status: 'upcoming',
      },
    });

    const eveningRide = await tx.ride.create({
      data: {
        id: generatePrefixedId('RID'),
        orderCode: `UR-RPE-${Date.now().toString(36).toUpperCase().slice(-5)}`,
        customerId: userId,
        bookingType: 'route_pass',
        passId: pass.id,
        journeySlot: 'evening',
        vehicleCategory: cfg.id,
        vehicleLabel: cfg.name,
        pickupAddress: dropStop,
        pickupLat: input.dropLat ?? 17.4435,
        dropLng: input.dropLng ?? 78.3772,
        dropAddress: pickupStop,
        dropLat: input.pickupLat ?? 17.4486,
        pickupLng: input.pickupLng ?? 78.3908,
        quotedFareInr: '0.00',
        estimatedDistanceKm: '4.50',
        estimatedDurationMins: 14,
        estimatedFareInr: '72.00',
        passCoverageStatus: 'covered_by_route_pass',
        coveredDistanceKm: '4.50',
        scheduledDateIso: todayIso,
        scheduledTimeLabel: eveningLabel,
        status: 'upcoming',
      },
    });

    await tx.routePassDailyRide.create({
      data: {
        id: generatePrefixedId('RPDR'),
        passId: pass.id,
        rideDateIso: todayIso,
        morningStatus: 'scheduled',
        eveningStatus: 'scheduled',
        morningRideId: morningRide.id,
        eveningRideId: eveningRide.id,
      },
    });

    await tx.passPayment.create({
      data: {
        id: generatePrefixedId('PPAY'),
        passId: pass.id,
        customerId: userId,
        paymentKind: 'customer_purchase',
        amountInr: price.toFixed(2),
        status: 'completed',
      },
    });

    await tx.passStatusHistory.create({
      data: {
        id: generatePrefixedId('PSH'),
        passId: pass.id,
        fromStatus: null,
        toStatus: 'active',
        changedById: userId,
        reason: 'Purchased by customer',
      },
    });

    return { pass, detail };
  });

  return {
    id: created.pass.id,
    planId: created.pass.planId,
    title: created.pass.title,
    routeName: created.detail.routeName,
    pickupStop: created.detail.pickupStop,
    dropStop: created.detail.dropStop,
    morningTime: created.detail.morningSlotLabel,
    eveningTime: created.detail.eveningSlotLabel,
    vehicleCategory: created.pass.vehicleCategory,
    priceInr: moneyNumber(created.pass.priceInr),
    totalPermittedRides: created.detail.totalPermittedRides,
    ridesUsed: created.detail.ridesUsed,
    totalDays: created.detail.totalDays,
    daysRemaining: created.detail.daysRemaining,
    status: created.pass.status,
    startsAtIso: created.pass.startsAt.toISOString(),
    expiresAtIso: created.pass.expiresAt.toISOString(),
  };
}

export async function getRoutePassSchedule(passId: string) {
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({
    where: { id: passId },
    include: {
      routeDetails: true,
      dailyRides: { orderBy: { rideDateIso: 'desc' }, take: 14 },
      scheduleChanges: { orderBy: { createdAt: 'desc' }, take: 20 },
    },
  });
  if (!pass || pass.passKind !== 'route_pass') {
    throw new NotFoundError('Route Pass not found.');
  }

  return {
    passId: pass.id,
    title: pass.title,
    routeName: pass.routeDetails?.routeName ?? pass.title,
    morningTime: pass.routeDetails?.morningSlotLabel ?? '09:00 AM',
    eveningTime: pass.routeDetails?.eveningSlotLabel ?? '06:30 PM',
    dailyRides: pass.dailyRides,
    scheduleChanges: pass.scheduleChanges,
  };
}

export async function bookDailyRoutePassRide(
  userId: string,
  passId: string,
  input: {
    slot: 'morning' | 'evening';
    rideDateIso?: string;
    scheduledTimeLabel?: string;
  }
) {
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({
    where: { id: passId },
    include: { routeDetails: true },
  });
  if (!pass || !pass.routeDetails || pass.passKind !== 'route_pass') {
    throw new NotFoundError('Route Pass not found.');
  }
  if (pass.status !== 'active' || pass.expiresAt.getTime() <= Date.now()) {
    throw new BadRequestError('This Route Pass has expired or is inactive.');
  }

  const dateIso = input.rideDateIso || new Date().toISOString().slice(0, 10);
  const isMorning = input.slot === 'morning';
  const pickupAddress = isMorning
    ? pass.routeDetails.originAddress
    : pass.routeDetails.destinationAddress;
  const dropAddress = isMorning
    ? pass.routeDetails.destinationAddress
    : pass.routeDetails.originAddress;
  const pickupLat = isMorning ? pass.routeDetails.originLat : pass.routeDetails.destinationLat;
  const pickupLng = isMorning ? pass.routeDetails.originLng : pass.routeDetails.destinationLng;
  const dropLat = isMorning ? pass.routeDetails.destinationLat : pass.routeDetails.originLat;
  const dropLng = isMorning ? pass.routeDetails.destinationLng : pass.routeDetails.originLng;
  const timeLabel =
    input.scheduledTimeLabel ||
    (isMorning ? pass.routeDetails.morningSlotLabel : pass.routeDetails.eveningSlotLabel);

  const rideId = generatePrefixedId('RID');
  const orderCode = `UR-RP-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  const cfg =
    VEHICLE_PRICING_CATALOG[(pass.vehicleCategory as VehicleCategory) || 'bike'] ??
    VEHICLE_PRICING_CATALOG.bike;

  const ride = await prisma.$transaction(async (tx) => {
    const createdRide = await tx.ride.create({
      data: {
        id: rideId,
        orderCode,
        customerId: userId,
        driverId: pass.assignedDriverId ?? null,
        bookingType: 'route_pass',
        passId: pass.id,
        journeySlot: input.slot,
        vehicleCategory: cfg.id,
        vehicleLabel: cfg.name,
        pickupAddress,
        pickupLat,
        pickupLng,
        dropAddress,
        dropLat,
        dropLng,
        quotedFareInr: '0.00',
        estimatedDistanceKm: '4.50',
        estimatedDurationMins: 14,
        estimatedFareInr: '72.00',
        passCoverageStatus: 'covered_by_route_pass',
        coveredDistanceKm: '4.50',
        scheduledDateIso: dateIso,
        scheduledTimeLabel: timeLabel,
        status: pass.assignedDriverId ? 'accepted' : 'requested',
        acceptedAt: pass.assignedDriverId ? new Date() : null,
        requestExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    await tx.routePassDailyRide.upsert({
      where: { passId_rideDateIso: { passId: pass.id, rideDateIso: dateIso } },
      update: isMorning
        ? { morningStatus: 'booked', morningRideId: createdRide.id }
        : { eveningStatus: 'booked', eveningRideId: createdRide.id },
      create: {
        id: generatePrefixedId('RPDR'),
        passId: pass.id,
        rideDateIso: dateIso,
        morningStatus: isMorning ? 'booked' : 'scheduled',
        eveningStatus: !isMorning ? 'booked' : 'scheduled',
        morningRideId: isMorning ? createdRide.id : null,
        eveningRideId: !isMorning ? createdRide.id : null,
      },
    });

    return createdRide;
  });

  const otp = await rideOtpService.createOrRefreshRideOtp({
    rideId: ride.id,
    userId,
    bookingType: 'route_pass',
    passId: pass.id,
    scheduledDateIso: dateIso,
    journeySlot: input.slot,
  });

  if (pass.assignedDriverId) {
    emitToDriver(pass.assignedDriverId, 'ride:new_request', { rideId: ride.id, passId: pass.id });
  } else {
    broadcastToHub('zone-1', 'ride:new_request', { rideId: ride.id, passId: pass.id });
  }

  return {
    ride,
    otpCode: otp.otpCode,
    slot: input.slot,
    scheduledDateIso: dateIso,
    scheduledTimeLabel: timeLabel,
  };
}

export async function getDailyRidesArray(passId: string, rideDateIso?: string) {
  const prisma = getPrisma();
  const dateIso = rideDateIso || new Date().toISOString().slice(0, 10);
  const pass = await prisma.pass.findUnique({
    where: { id: passId },
    include: {
      routeDetails: true,
      dailyRides: { where: { rideDateIso: dateIso }, take: 1 },
    },
  });
  if (!pass || pass.passKind !== 'route_pass') {
    throw new NotFoundError('Route Pass not found.');
  }

  const daily = pass.dailyRides[0];
  const rides = await prisma.ride.findMany({
    where: {
      passId: pass.id,
      ...(rideDateIso ? { scheduledDateIso: dateIso } : {}),
    },
    orderBy: { createdAt: 'asc' },
  });

  if (rides.length > 0) {
    return rides.map((r) => ({
      id: r.id,
      passId: pass.id,
      slot: r.journeySlot ?? 'morning',
      journeySlot: r.journeySlot ?? 'morning',
      scheduledDateIso: r.scheduledDateIso ?? dateIso,
      scheduledTimeLabel:
        r.scheduledTimeLabel ??
        (r.journeySlot === 'evening'
          ? pass.routeDetails?.eveningSlotLabel ?? '06:30 PM'
          : pass.routeDetails?.morningSlotLabel ?? '09:00 AM'),
      pickupAddress: r.pickupAddress,
      dropAddress: r.dropAddress,
      status: r.status,
    }));
  }

  return [
    {
      id: daily?.morningRideId ?? `${pass.id}-morning`,
      passId: pass.id,
      slot: 'morning',
      journeySlot: 'morning',
      scheduledDateIso: dateIso,
      scheduledTimeLabel: pass.routeDetails?.morningSlotLabel ?? '09:00 AM',
      pickupAddress: pass.routeDetails?.originAddress ?? '',
      dropAddress: pass.routeDetails?.destinationAddress ?? '',
      status: daily?.morningStatus ?? 'scheduled',
    },
    {
      id: daily?.eveningRideId ?? `${pass.id}-evening`,
      passId: pass.id,
      slot: 'evening',
      journeySlot: 'evening',
      scheduledDateIso: dateIso,
      scheduledTimeLabel: pass.routeDetails?.eveningSlotLabel ?? '06:30 PM',
      pickupAddress: pass.routeDetails?.destinationAddress ?? '',
      dropAddress: pass.routeDetails?.originAddress ?? '',
      status: daily?.eveningStatus ?? 'scheduled',
    },
  ];
}

export async function updateRoutePassSchedule(
  userId: string,
  passId: string,
  input: {
    slot?: 'morning' | 'evening';
    requestedTimeLabel?: string;
    scheduledTimeLabel?: string;
    newTimeLabel?: string;
    reason?: string;
    rideId?: string;
  }
) {
  const prisma = getPrisma();
  const slot = input.slot ?? 'morning';
  const nextTimeLabel = (
    input.newTimeLabel ??
    input.requestedTimeLabel ??
    input.scheduledTimeLabel ??
    ''
  ).trim();
  const pass = await prisma.pass.findUnique({
    where: { id: passId },
    include: { routeDetails: true },
  });
  if (!pass || !pass.routeDetails) {
    throw new NotFoundError('Route Pass not found.');
  }

  const change = await prisma.$transaction(async (tx) => {
    await tx.routePassDetail.update({
      where: { passId: pass.id },
      data:
        slot === 'morning'
          ? { morningSlotLabel: nextTimeLabel }
          : { eveningSlotLabel: nextTimeLabel },
    });

    const createdChange = await tx.rideScheduleChange.create({
      data: {
        id: generatePrefixedId('RSC'),
        passId: pass.id,
        rideId: input.rideId ?? null,
        customerId: userId,
        slot,
        requestedTimeLabel: nextTimeLabel,
        reason: input.reason ?? 'Commute timing updated by rider',
        status: 'applied',
      },
    });

    if (input.rideId) {
      const existingRide = await tx.ride.findUnique({ where: { id: input.rideId } });
      if (existingRide) {
        const prevList = existingRide.scheduleChangesJson
          ? (JSON.parse(existingRide.scheduleChangesJson) as unknown[])
          : [];
        prevList.push({
          slot,
          requestedTimeLabel: nextTimeLabel,
          reason: createdChange.reason,
          changedAtIso: createdChange.createdAt.toISOString(),
        });
        await tx.ride.update({
          where: { id: input.rideId },
          data: {
            scheduledTimeLabel: nextTimeLabel,
            scheduleChangesJson: JSON.stringify(prevList),
          },
        });
      }
    }

    return createdChange;
  });

  return {
    updated: true,
    scheduledTimeLabel: nextTimeLabel,
    change,
    morningTime:
      slot === 'morning'
        ? nextTimeLabel
        : pass.routeDetails.morningSlotLabel,
    eveningTime:
      slot === 'evening'
        ? nextTimeLabel
        : pass.routeDetails.eveningSlotLabel,
  };
}

export async function cancelDailyRoutePassRide(
  passId: string,
  input: { slot: 'morning' | 'evening'; rideDateIso?: string; reason?: string }
) {
  const prisma = getPrisma();
  const dateIso = input.rideDateIso || new Date().toISOString().slice(0, 10);
  const daily = await prisma.routePassDailyRide.findUnique({
    where: { passId_rideDateIso: { passId, rideDateIso: dateIso } },
  });
  if (!daily) {
    throw new NotFoundError('No daily commute schedule found for this date.');
  }

  const targetRideId = input.slot === 'morning' ? daily.morningRideId : daily.eveningRideId;
  await prisma.$transaction(async (tx) => {
    await tx.routePassDailyRide.update({
      where: { id: daily.id },
      data:
        input.slot === 'morning'
          ? { morningStatus: 'cancelled' }
          : { eveningStatus: 'cancelled' },
    });
    if (targetRideId) {
      await tx.ride.updateMany({
        where: { id: targetRideId, status: { in: ['requested', 'upcoming', 'accepted'] } },
        data: {
          status: 'cancelled',
          cancelReason: input.reason ?? 'Daily slot cancelled by commuter',
          cancelledBy: 'customer',
          cancelledAt: new Date(),
        },
      });
    }
  });

  return { cancelled: true, slot: input.slot, rideDateIso: dateIso, deductedRides: 0 };
}

export async function renewRoutePass(userId: string, passId: string, days = 30) {
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({
    where: { id: passId },
    include: { routeDetails: true },
  });
  if (!pass) {
    throw new NotFoundError('Route Pass not found.');
  }

  const baseDate = pass.expiresAt.getTime() > Date.now() ? pass.expiresAt : new Date();
  const nextExpiry = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.pass.update({
      where: { id: pass.id },
      data: { status: 'active', expiresAt: nextExpiry },
    });
    if (pass.routeDetails) {
      await tx.routePassDetail.update({
        where: { passId: pass.id },
        data: {
          daysRemaining: pass.routeDetails.daysRemaining + days,
          totalDays: pass.routeDetails.totalDays + days,
        },
      });
    }
    await tx.passPayment.create({
      data: {
        id: generatePrefixedId('PPAY'),
        passId: pass.id,
        customerId: userId,
        paymentKind: 'renewal',
        amountInr: pass.priceInr,
        status: 'completed',
      },
    });
    return p;
  });

  return {
    renewed: true,
    passId: updated.id,
    expiresAtIso: updated.expiresAt.toISOString(),
  };
}
