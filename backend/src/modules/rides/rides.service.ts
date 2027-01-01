import { Prisma } from '@prisma/client';
import {
  PRICING_DEFAULTS,
  VEHICLE_PRICING_CATALOG,
  type VehicleCategory,
} from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import {
  broadcastToHub,
  broadcastToOnlineCaptains,
  emitToAdmins,
  emitToDriver,
  emitToRide,
  emitToUser,
} from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { haversineDistanceKm } from '../../utils/geo.js';
import {
  calculateDriverEarningsFromFare,
  calculateFareFromConfig,
} from '../finance/fareEngine.service.js';
import * as distancePassService from '../passes/distancePass.service.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';
import * as paymentsService from '../payments/payments.service.js';
import * as rideOtpService from '../rideOtp/rideOtp.service.js';

async function getPricingConfigForCategory(category: string) {
  const prisma = getPrisma();
  const row = await prisma.pricingConfig.findUnique({
    where: { vehicleCategory: category },
  });
  if (row) return row;

  const fallback =
    VEHICLE_PRICING_CATALOG[category as VehicleCategory] ?? VEHICLE_PRICING_CATALOG.bike;
  return prisma.pricingConfig.upsert({
    where: { vehicleCategory: fallback.id },
    update: {},
    create: {
      id: `cfg-${fallback.id}`,
      vehicleCategory: fallback.id,
      cityCode: 'HYD',
      baseFareInr: fallback.baseFare.toFixed(2),
      baseDistanceKm: fallback.baseDistanceKm.toFixed(2),
      perKmRateInr: fallback.perKmRate.toFixed(2),
      perMinuteRateInr: fallback.perMinRate.toFixed(2),
      waitingChargePerMinInr: fallback.waitingChargePerMin.toFixed(2),
      freeWaitingMinutes: fallback.freeWaitingMins,
      minimumFareInr: fallback.minimumFare.toFixed(2),
      surgeMultiplierMin: fallback.surgeMin.toFixed(2),
      surgeMultiplierMax: fallback.surgeMax.toFixed(2),
      nightChargePercent: fallback.nightChargePercent.toFixed(2),
      nightWindowStart: fallback.nightStart,
      nightWindowEnd: fallback.nightEnd,
      gstPercent: fallback.gstPercent.toFixed(2),
      commissionPercent: fallback.commissionPercent.toFixed(2),
      cancellationFeeInr: fallback.cancellationFee.toFixed(2),
      cancellationFreeWaitMins: fallback.cancellationFreeWaitMins,
      accessPassFeeInr: fallback.accessPassFee.toFixed(2),
      accessPassDurationMode: 'end_of_day',
      accessPassAppliesToPassRides: false,
      passRideIncentiveDefaultInr: fallback.passRideIncentiveDefault.toFixed(2),
      isActive: true,
    },
  });
}

function resolveEstimatedDistanceKm(input: {
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  routeDistanceKm?: number;
  stops?: string[];
}): number {
  let dist = input.routeDistanceKm;
  if (
    !dist &&
    typeof input.pickupLat === 'number' &&
    typeof input.pickupLng === 'number' &&
    typeof input.dropLat === 'number' &&
    typeof input.dropLng === 'number'
  ) {
    const raw = haversineDistanceKm(
      input.pickupLat,
      input.pickupLng,
      input.dropLat,
      input.dropLng
    );
    dist = Math.max(1.2, Math.round(raw * 1.25 * 100) / 100);
  }
  if (!dist) dist = 4.5;
  if (input.stops && input.stops.length > 0) {
    dist = Math.round((dist + input.stops.length * 1.2) * 100) / 100;
  }
  return dist;
}

export async function generateVehicleQuotes(
  userId: string | undefined,
  input: {
    pickupAddress: string;
    dropAddress: string;
    pickupLat?: number;
    pickupLng?: number;
    dropLat?: number;
    dropLng?: number;
    stops?: string[];
    routeDistanceKm?: number;
    promoCode?: string;
  }
) {
  const prisma = getPrisma();
  const distanceKm = resolveEstimatedDistanceKm(input);
  const durationMins = Math.max(6, Math.round(distanceKm * 3.1));

  let configs = await prisma.pricingConfig.findMany({ where: { isActive: true } });
  if (configs.length === 0) {
    for (const def of PRICING_DEFAULTS) {
      configs.push(await getPricingConfigForCategory(def.id));
    }
  }

  let promo = null;
  if (input.promoCode) {
    const candidate = await prisma.promoCode.findUnique({
      where: { code: input.promoCode.trim().toUpperCase() },
    });
    if (
      candidate &&
      candidate.isActive &&
      (!candidate.expiresAt || candidate.expiresAt.getTime() > Date.now())
    ) {
      promo = candidate;
    }
  }

  const distanceCoverage = await distancePassService.quoteDistancePassCoverage({
    userId,
    distanceKm,
    estimatedFareInr: distanceKm * 15,
  });

  const quotes = configs.map((cfg) => {
    const meta =
      VEHICLE_PRICING_CATALOG[cfg.vehicleCategory as VehicleCategory] ??
      VEHICLE_PRICING_CATALOG.bike;
    const baseCalc = calculateFareFromConfig(cfg, {
      vehicleCategory: cfg.vehicleCategory,
      distanceKm,
      durationMins,
      isNightTrip: false,
    });
    const gross = d(baseCalc.grossFareInr);
    let promoDiscount = d(0);
    if (promo && gross.gte(d(promo.minFareInr))) {
      const pctDisc = gross.mul(promo.discountPercent).div(100);
      promoDiscount = pctDisc.gt(d(promo.maxDiscountInr)) ? d(promo.maxDiscountInr) : pctDisc;
    }
    const finalFare = d(Math.max(0, gross.minus(promoDiscount).toNumber()));
    return {
      vehicleId: cfg.vehicleCategory,
      vehicleCategory: cfg.vehicleCategory,
      name: meta.name,
      etaMins: meta.etaMins,
      capacityLabel: meta.capacityLabel,
      tagline: meta.tagline,
      icon: meta.icon,
      distanceKm,
      durationMins,
      baseFareInr: Number(cfg.baseFareInr),
      perKmRateInr: Number(cfg.perKmRateInr),
      estimatedFareInr: moneyNumber(gross),
      promoDiscountInr: moneyNumber(promoDiscount),
      finalFareInr: moneyNumber(finalFare),
    };
  });

  return {
    distanceKm,
    routeDistanceKm: distanceKm,
    durationMins,
    promoValid: Boolean(promo),
    promoApplied: promo ? promo.code : null,
    distancePassEligible: distanceCoverage.passCoverageStatus !== 'not_applicable',
    distanceCoverage,
    quotes,
    options: quotes,
  };
}

export async function bookRide(
  customerId: string,
  input: {
    pickupAddress: string;
    dropAddress: string;
    pickupLat?: number;
    pickupLng?: number;
    dropLat?: number;
    dropLng?: number;
    pickupLocation?: {
      locationName: string;
      address: string;
      latitude: number;
      longitude: number;
    };
    dropLocation?: {
      locationName: string;
      address: string;
      latitude: number;
      longitude: number;
    };
    stops?: string[];
    vehicleId: VehicleCategory;
    paymentMethodId: string;
    gatewayPaymentId?: string;
    quotedFareInr: number;
    routeDistanceKm?: number;
    passId?: string;
    promoCode?: string;
    bookingFor?: 'self' | 'someone_else';
    scheduledDateIso?: string;
    scheduledTimeLabel?: string;
  }
) {
  const prisma = getPrisma();
  const pickupLat = input.pickupLocation?.latitude ?? input.pickupLat ?? 17.4486;
  const pickupLng = input.pickupLocation?.longitude ?? input.pickupLng ?? 78.3908;
  const dropLat = input.dropLocation?.latitude ?? input.dropLat ?? 17.4326;
  const dropLng = input.dropLocation?.longitude ?? input.dropLng ?? 78.4071;

  const estimatedDistanceKm = resolveEstimatedDistanceKm({
    pickupLat,
    pickupLng,
    dropLat,
    dropLng,
    routeDistanceKm: input.routeDistanceKm,
    stops: input.stops,
  });
  const estimatedDurationMins = Math.max(6, Math.round(estimatedDistanceKm * 3.1));

  const cfg = await getPricingConfigForCategory(input.vehicleId);
  const fareCalc = calculateFareFromConfig(cfg, {
    vehicleCategory: input.vehicleId,
    distanceKm: estimatedDistanceKm,
    durationMins: estimatedDurationMins,
    isNightTrip: false,
  });

  const paymentMethod = await prisma.paymentMethod.findUnique({
    where: { id: input.paymentMethodId },
  });
  const lowerPayId = input.paymentMethodId.toLowerCase();
  const resolvedPayType =
    paymentMethod?.methodType ??
    (lowerPayId.includes('wallet')
      ? 'wallet'
      : lowerPayId.includes('upi')
        ? 'upi'
        : lowerPayId.includes('card')
          ? 'card'
          : lowerPayId.includes('pass')
            ? 'pass'
            : 'cash');

  let bookingType: 'standard' | 'route_pass' | 'distance_pass' = 'standard';
  let passCoverage = {
    passId: null as string | null,
    passCoverageStatus: 'not_applicable',
    coveredDistanceKm: 0,
    uncoveredDistanceKm: estimatedDistanceKm,
    uncoveredFareInr: moneyNumber(fareCalc.grossFareInr),
    remainingKmBefore: 0,
    remainingKmAfterProjected: 0,
  };

  if (input.passId) {
    const pass = await prisma.pass.findUnique({
      where: { id: input.passId },
      include: { distanceDetails: true, routeDetails: true },
    });
    if (!pass || (pass.customerId && pass.customerId !== customerId)) {
      throw new NotFoundError('Selected commute pass was not found.');
    }
    if (pass.status !== 'active' || pass.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestError('Selected commute pass is inactive or expired.');
    }

    if (pass.passKind === 'distance_pass') {
      bookingType = 'distance_pass';
      passCoverage = await distancePassService.quoteDistancePassCoverage({
        userId: customerId,
        passId: pass.id,
        distanceKm: estimatedDistanceKm,
        estimatedFareInr: moneyNumber(fareCalc.grossFareInr),
      });
    } else if (pass.passKind === 'route_pass') {
      bookingType = 'route_pass';
      passCoverage = {
        passId: pass.id,
        passCoverageStatus: 'covered_by_route_pass',
        coveredDistanceKm: estimatedDistanceKm,
        uncoveredDistanceKm: 0,
        uncoveredFareInr: 0,
        remainingKmBefore: 0,
        remainingKmAfterProjected: 0,
      };
    }
  }

  const rideId = generatePrefixedId('RID');
  const orderCode = `UR-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const meta = VEHICLE_PRICING_CATALOG[input.vehicleId] ?? VEHICLE_PRICING_CATALOG.bike;
  const serverEstimatedFare = d(fareCalc.grossFareInr);
  const payableAfterPass = d(passCoverage.uncoveredFareInr);

  if (customerId && resolvedPayType === 'wallet' && payableAfterPass.gt(0)) {
    const custWallet = await prisma.wallet.findUnique({
      where: {
        userId_accountScope: {
          userId: customerId,
          accountScope: 'customer',
        },
      },
    });
    const availInr = moneyNumber(custWallet?.balanceInr ?? 0);
    if (!custWallet || d(custWallet.balanceInr).lt(payableAfterPass)) {
      throw new BadRequestError(
        `Insufficient Ultra Wallet balance (₹${availInr.toFixed(2)}). Top up at least ₹${payableAfterPass.toFixed(2)} or choose UPI, Card, or Cash.`,
        {
          availableBalanceInr: availInr,
          requiredAmountInr: moneyNumber(payableAfterPass),
        },
        'INSUFFICIENT_WALLET_BALANCE'
      );
    }
  }

  const ride = await prisma.$transaction(async (tx) => {
    const createdRide = await tx.ride.create({
      data: {
        id: rideId,
        orderCode,
        customerId,
        bookingType,
        bookingFor: input.bookingFor ?? 'self',
        passId: input.passId ?? null,
        journeySlot: 'single',
        vehicleCategory: input.vehicleId,
        vehicleLabel: meta.name,
        pickupAddress: input.pickupAddress,
        pickupLat,
        pickupLng,
        dropAddress: input.dropAddress,
        dropLat,
        dropLng,
        pickupZone: 'Madhapur Hub',
        dropZone: 'Hitech City IT Park',
        paymentMethodId: input.paymentMethodId,
        paymentMethodType: resolvedPayType,
        promoCode: input.promoCode ?? null,
        quotedFareInr: d(input.quotedFareInr).toFixed(2),
        estimatedDistanceKm: estimatedDistanceKm.toFixed(2),
        estimatedDurationMins,
        estimatedFareInr: serverEstimatedFare.toFixed(2),
        passCoverageStatus: passCoverage.passCoverageStatus,
        coveredDistanceKm: passCoverage.coveredDistanceKm.toFixed(2),
        uncoveredFareInr: d(passCoverage.uncoveredFareInr).toFixed(2),
        scheduledDateIso: input.scheduledDateIso ?? new Date().toISOString().slice(0, 10),
        scheduledTimeLabel: input.scheduledTimeLabel ?? null,
        status: 'requested',
        requestExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    if (input.stops && input.stops.length > 0) {
      await tx.rideStop.createMany({
        data: input.stops.map((addr, idx) => ({
          id: generatePrefixedId('STOP'),
          rideId: createdRide.id,
          stopOrder: idx + 1,
          address: addr,
        })),
      });
    }

    await tx.rideStatusHistory.create({
      data: {
        id: generatePrefixedId('RSH'),
        rideId: createdRide.id,
        fromStatus: null,
        toStatus: 'requested',
        changedById: customerId,
        actorRole: 'customer',
        reason: 'Customer booked ride',
      },
    });

    if (input.gatewayPaymentId) {
      await tx.gatewayPayment.updateMany({
        where: {
          id: input.gatewayPaymentId,
          userId: customerId,
          purpose: 'ride_payment',
          status: 'captured',
        },
        data: {
          referenceId: createdRide.id,
        },
      });
    }

    return createdRide;
  });

  const otp = await rideOtpService.createOrRefreshRideOtp({
    rideId: ride.id,
    userId: customerId,
    bookingType,
    passId: input.passId ?? null,
    scheduledDateIso: ride.scheduledDateIso,
    journeySlot: 'single',
  });

  const newRequestPayload = {
    rideId: ride.id,
    orderCode: ride.orderCode,
    vehicleCategory: ride.vehicleCategory,
    vehicleLabel: ride.vehicleLabel,
    pickupAddress: ride.pickupAddress,
    dropAddress: ride.dropAddress,
    pickupLat: ride.pickupLat,
    pickupLng: ride.pickupLng,
    dropLat: ride.dropLat,
    dropLng: ride.dropLng,
    paymentMethodType: ride.paymentMethodType,
    estimatedDistanceKm: Number(ride.estimatedDistanceKm),
    estimatedDurationMins: ride.estimatedDurationMins,
    estimatedFareInr: moneyNumber(ride.estimatedFareInr),
    requestExpiresAtIso: ride.requestExpiresAt?.toISOString() ?? null,
    createdAtIso: ride.createdAt.toISOString(),
  };
  broadcastToHub('zone-1', 'ride:new_request', newRequestPayload);
  broadcastToOnlineCaptains('ride:new_request', newRequestPayload);
  emitToAdmins('admin:ride_created', newRequestPayload);
  void pushNotificationsService
    .notifyCaptainsNewRidePush({
      rideId: ride.id,
      orderCode: ride.orderCode,
      customerId,
      vehicleCategory: ride.vehicleCategory,
      vehicleLabel: ride.vehicleLabel,
      pickupAddress: ride.pickupAddress,
      dropAddress: ride.dropAddress,
      estimatedFareInr: moneyNumber(ride.estimatedFareInr),
      estimatedDistanceKm: Number(ride.estimatedDistanceKm),
    })
    .catch(() => {});

  const ridePayload = {
    ...ride,
    routeDistanceKm: Number(ride.estimatedDistanceKm),
    estimatedDistanceKm: Number(ride.estimatedDistanceKm),
    estimatedFareInr: moneyNumber(ride.estimatedFareInr),
    quotedFareInr: moneyNumber(ride.quotedFareInr),
    uncoveredFareInr: moneyNumber(ride.uncoveredFareInr),
  };

  return {
    id: ride.id,
    ride: ridePayload,
    trip: ridePayload,
    otpCode: otp.otpCode,
    passCoverage,
    estimatedDistanceKm,
    quotedFareInr: moneyNumber(ride.estimatedFareInr),
  };
}

export async function listCustomerTrips(customerId: string, status?: string) {
  const prisma = getPrisma();
  const rides = await prisma.ride.findMany({
    where: {
      customerId,
      ...(status ? { status } : {}),
    },
    include: {
      stops: { orderBy: { stopOrder: 'asc' } },
      fareBreakdown: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return {
    trips: rides.map((r) => ({
      ...r,
      estimatedDistanceKm: Number(r.estimatedDistanceKm),
      actualDistanceKm: r.actualDistanceKm ? Number(r.actualDistanceKm) : null,
      estimatedFareInr: moneyNumber(r.estimatedFareInr),
      finalFareInr: r.finalFareInr ? moneyNumber(r.finalFareInr) : null,
      quotedFareInr: moneyNumber(r.quotedFareInr),
      coveredDistanceKm: Number(r.coveredDistanceKm),
      deductedDistanceKm: Number(r.deductedDistanceKm),
      uncoveredFareInr: moneyNumber(r.uncoveredFareInr),
    })),
  };
}

export async function getTripById(customerId: string, rideId: string) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
    include: {
      stops: { orderBy: { stopOrder: 'asc' } },
      fareBreakdown: true,
      driver: {
        select: {
          id: true,
          captainCode: true,
          currentLat: true,
          currentLng: true,
          lastLocationAt: true,
          ratingAvg: true,
          totalTrips: true,
        },
      },
    },
  });
  if (!ride) {
    throw new NotFoundError('Trip not found.');
  }
  if (ride.customerId && ride.customerId !== customerId) {
    throw new ForbiddenError('You can only access your own trips.');
  }
  return {
    ...ride,
    estimatedDistanceKm: Number(ride.estimatedDistanceKm),
    actualDistanceKm: ride.actualDistanceKm ? Number(ride.actualDistanceKm) : null,
    estimatedFareInr: moneyNumber(ride.estimatedFareInr),
    finalFareInr: ride.finalFareInr ? moneyNumber(ride.finalFareInr) : null,
    quotedFareInr: moneyNumber(ride.quotedFareInr),
    coveredDistanceKm: Number(ride.coveredDistanceKm),
    deductedDistanceKm: Number(ride.deductedDistanceKm),
    uncoveredFareInr: moneyNumber(ride.uncoveredFareInr),
  };
}

export async function completeRide(
  rideId: string,
  input: {
    actualDistanceKm?: number;
    actualDurationMins?: number;
    waitingMinutes?: number;
    tollsInr?: number;
    idempotencyKey: string;
  },
  actorRole: 'customer' | 'driver' = 'customer',
  driverIdOverride?: string
) {
  const prisma = getPrisma();
  const existing = await prisma.ride.findUnique({
    where: { id: rideId },
    include: { fareBreakdown: true, distanceDeductions: true },
  });
  if (!existing) {
    throw new NotFoundError('Ride not found.');
  }

  if (existing.status === 'cancelled') {
    throw new ConflictError('Cannot complete a cancelled ride.');
  }

  if (existing.status === 'completed') {
    const existingDed = existing.distanceDeductions[0] ?? null;
    const updatedPass = existing.passId
      ? await prisma.pass.findUnique({
          where: { id: existing.passId },
          include: { distanceDetails: true },
        })
      : null;
    return {
      idempotent: true,
      duplicatePrevented: true,
      ride: existing,
      fareBreakdown: existing.fareBreakdown,
      driverEarning: null,
      passCoverageStatus: existing.passCoverageStatus,
      deductedDistanceKm: Number(existing.deductedDistanceKm),
      uncoveredFareInr: moneyNumber(existing.uncoveredFareInr),
      distanceDeduction: existingDed,
      updatedPass: updatedPass?.distanceDetails
        ? {
            id: updatedPass.id,
            remainingKm: Number(updatedPass.distanceDetails.remainingKm),
            usedKm: Number(updatedPass.distanceDetails.usedKm),
            totalKm: Number(updatedPass.distanceDetails.totalKm),
            status: updatedPass.status,
          }
        : null,
    };
  }

  const distanceKm = input.actualDistanceKm ?? Number(existing.estimatedDistanceKm);
  const durationMins = input.actualDurationMins ?? existing.estimatedDurationMins;
  const cfg = await getPricingConfigForCategory(existing.vehicleCategory);

  const fareCalc = calculateFareFromConfig(cfg, {
    vehicleCategory: existing.vehicleCategory,
    distanceKm,
    durationMins,
    waitingMinutes: input.waitingMinutes ?? existing.waitingMinutes,
    surgeMultiplier: Number(existing.surgeMultiplier),
    tollsInr: input.tollsInr ?? Number(existing.tollsInr),
    discountInr: Number(existing.discountInr),
    isNightTrip: false,
  });

  const targetDriverId = driverIdOverride ?? existing.driverId;

  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const now = new Date();
    let passCoverageStatus = existing.passCoverageStatus;
    let coveredDistanceKm = d(0);
    let deductedDistanceKm = d(0);
    let uncoveredFare = d(fareCalc.grossFareInr);
    let distanceDeductionRecord = null;
    let passCoveredAmount = d(0);
    let customerWalletBalanceAfter: number | null = null;

    if (existing.passId && existing.bookingType === 'distance_pass') {
      const ded = await distancePassService.deductDistanceOnCompletionTx(tx, {
        passId: existing.passId,
        rideId: existing.id,
        driverId: targetDriverId,
        distanceKm,
        baseEstimatedFareInr: moneyNumber(fareCalc.grossFareInr),
      });
      if (ded) {
        distanceDeductionRecord = ded.deduction;
        coveredDistanceKm = d(ded.coveredKm);
        deductedDistanceKm = d(ded.coveredKm);
        uncoveredFare = d(ded.uncoveredFareInr);
        passCoveredAmount = d(fareCalc.grossFareInr).minus(uncoveredFare);
        passCoverageStatus =
          uncoveredFare.lte(0)
            ? 'fully_covered'
            : coveredDistanceKm.gt(0)
              ? 'partially_covered'
              : 'not_applicable';
      }
    } else if (existing.passId && existing.bookingType === 'route_pass') {
      passCoverageStatus = 'covered_by_route_pass';
      coveredDistanceKm = d(distanceKm);
      uncoveredFare = d(0);
      passCoveredAmount = d(fareCalc.grossFareInr);

      const rpDet = await tx.routePassDetail.findUnique({ where: { passId: existing.passId } });
      if (rpDet) {
        await tx.routePassDetail.update({
          where: { passId: existing.passId },
          data: { ridesUsed: { increment: 1 } },
        });
      }
      await tx.passUsage.create({
        data: {
          id: generatePrefixedId('PU'),
          passId: existing.passId,
          rideId: existing.id,
          driverId: targetDriverId ?? null,
          kmConsumed: distanceKm.toFixed(2),
          fareCoveredInr: fareCalc.grossFareInr,
          driverIncentiveInr: cfg.passRideIncentiveDefaultInr.toFixed(2),
        },
      });
    }

    const fareBreakdown = await tx.fareBreakdown.create({
      data: {
        id: generatePrefixedId('FB'),
        rideId: existing.id,
        vehicleCategory: existing.vehicleCategory,
        baseFareInr: fareCalc.baseFareInr,
        distanceFareInr: fareCalc.distanceFareInr,
        timeFareInr: fareCalc.timeFareInr,
        waitingFareInr: fareCalc.waitingFareInr,
        surgeMultiplier: fareCalc.appliedSurgeMultiplier,
        surgeExtraInr: fareCalc.surgeExtraInr,
        nightChargeInr: fareCalc.nightChargeInr,
        tollsInr: fareCalc.tollsInr,
        discountInr: fareCalc.discountInr,
        cancellationFeeInr: '0.00',
        gstTaxInr: fareCalc.gstTaxInr,
        grossFareInr: fareCalc.grossFareInr,
        customerPayableInr: uncoveredFare.toFixed(2),
        passCoveredAmountInr: passCoveredAmount.toFixed(2),
        formulaNotes: fareCalc.formulaNotes,
      },
    });

    if (
      existing.customerId &&
      existing.paymentMethodType === 'wallet' &&
      uncoveredFare.gt(0)
    ) {
      const custWallet = await tx.wallet.findUnique({
        where: {
          userId_accountScope: {
            userId: existing.customerId,
            accountScope: 'customer',
          },
        },
      });
      if (custWallet && d(custWallet.balanceInr).gte(uncoveredFare)) {
        const before = d(custWallet.balanceInr);
        const after = before.minus(uncoveredFare);
        await tx.wallet.update({
          where: { id: custWallet.id },
          data: { balanceInr: after.toFixed(2) },
        });
        await tx.walletTransaction.create({
          data: {
            id: generatePrefixedId('WTX'),
            walletId: custWallet.id,
            userId: existing.customerId,
            roleScope: 'customer',
            txType: 'debit',
            category: 'ride',
            title: `Ride Fare (${existing.orderCode})`,
            subtitle: `${existing.pickupAddress} -> ${existing.dropAddress}`,
            amountInr: uncoveredFare.toFixed(2),
            balanceBeforeInr: before.toFixed(2),
            balanceAfterInr: after.toFixed(2),
            status: 'completed',
            referenceId: existing.id,
            idempotencyKey: `cust:${input.idempotencyKey}`,
          },
        });
        customerWalletBalanceAfter = moneyNumber(after);
      }
    }

    let driverEarning = null;
    if (targetDriverId) {
      const driver = await tx.driver.findUnique({ where: { id: targetDriverId } });
      if (driver) {
        const activeAccessPass = await tx.driverPass.findFirst({
          where: {
            driverId: driver.id,
            passCategory: 'access_pass',
            assignmentStatus: 'active',
            expiresAt: { gt: now },
          },
        });
        const earnCalc = calculateDriverEarningsFromFare({
          cfg,
          grossFareInr: fareCalc.grossFareInr,
          gstTaxInr: fareCalc.gstTaxInr,
          bookingType: existing.bookingType,
          accessPassActive: Boolean(activeAccessPass),
        });

        driverEarning = await tx.driverEarning.create({
          data: {
            id: generatePrefixedId('ERN'),
            driverId: driver.id,
            rideId: existing.id,
            earningKind:
              existing.bookingType === 'standard' ? 'ride' : 'pass_ride',
            grossFareInr: earnCalc.grossFareInr,
            platformCommissionInr: earnCalc.platformCommissionInr,
            commissionPercent: earnCalc.commissionPercent,
            incentiveInr: earnCalc.incentiveInr,
            bonusInr: earnCalc.bonusInr,
            adjustmentInr: earnCalc.adjustmentInr,
            netEarningInr: earnCalc.netEarningInr,
            waivedByAccessPass: earnCalc.waivedByAccessPass,
          },
        });

        await tx.platformCommission.create({
          data: {
            id: generatePrefixedId('COM'),
            rideId: existing.id,
            grossFareInr: earnCalc.grossFareInr,
            commissionRate: earnCalc.commissionPercent,
            commissionInr: earnCalc.platformCommissionInr,
            waivedByAccessPass: earnCalc.waivedByAccessPass,
          },
        });

        const drvWallet = await tx.wallet.upsert({
          where: {
            userId_accountScope: {
              userId: driver.userId,
              accountScope: 'captain',
            },
          },
          update: {},
          create: {
            id: generatePrefixedId('WLT'),
            userId: driver.userId,
            accountScope: 'captain',
            balanceInr: '0.00',
          },
        });

        const beforeDrv = d(drvWallet.balanceInr);
        const creditDrv = d(earnCalc.netEarningInr);
        const afterDrv = beforeDrv.plus(creditDrv);

        await tx.wallet.update({
          where: { id: drvWallet.id },
          data: {
            balanceInr: afterDrv.toFixed(2),
            lifetimeEarnedInr: d(drvWallet.lifetimeEarnedInr).plus(creditDrv).toFixed(2),
          },
        });

        await tx.walletTransaction.create({
          data: {
            id: generatePrefixedId('WTX'),
            walletId: drvWallet.id,
            userId: driver.userId,
            roleScope: 'captain',
            txType: 'credit',
            category: 'ride_earning',
            title: `Trip Earning (${existing.orderCode})`,
            subtitle: `${existing.pickupAddress} -> ${existing.dropAddress}`,
            amountInr: creditDrv.toFixed(2),
            balanceBeforeInr: beforeDrv.toFixed(2),
            balanceAfterInr: afterDrv.toFixed(2),
            status: 'completed',
            referenceId: existing.id,
            idempotencyKey: `drv:${input.idempotencyKey}`,
          },
        });

        await tx.financialLedger.createMany({
          data: [
            {
              id: generatePrefixedId('LED'),
              driverId: driver.id,
              rideId: existing.id,
              entryType: 'ride_gross_fare',
              accountBucket: 'customer_payment',
              direction: 'CREDIT',
              amountInr: fareCalc.grossFareInr,
              referenceId: existing.id,
              idempotencyKey: `led:gross:${input.idempotencyKey}`,
            },
            {
              id: generatePrefixedId('LED'),
              driverId: driver.id,
              rideId: existing.id,
              entryType: 'platform_commission',
              accountBucket: 'platform_revenue',
              direction: 'CREDIT',
              amountInr: earnCalc.platformCommissionInr,
              referenceId: existing.id,
              idempotencyKey: `led:comm:${input.idempotencyKey}`,
            },
            {
              id: generatePrefixedId('LED'),
              driverId: driver.id,
              rideId: existing.id,
              entryType: 'driver_net_payout',
              accountBucket: 'driver_wallet',
              direction: 'CREDIT',
              amountInr: earnCalc.netEarningInr,
              referenceId: existing.id,
              idempotencyKey: `led:drv:${input.idempotencyKey}`,
            },
          ],
        });

        await tx.driver.update({
          where: { id: driver.id },
          data: {
            totalTrips: { increment: 1 },
            availabilityStatus: driver.isOnline ? 'online' : 'offline',
          },
        });
      }
    }

    const updatedRide = await tx.ride.update({
      where: { id: existing.id },
      data: {
        status: 'completed',
        actualDistanceKm: distanceKm.toFixed(2),
        actualDurationMins: durationMins,
        finalFareInr: uncoveredFare.toFixed(2),
        passCoverageStatus,
        coveredDistanceKm: coveredDistanceKm.toFixed(2),
        deductedDistanceKm: deductedDistanceKm.toFixed(2),
        uncoveredFareInr: uncoveredFare.toFixed(2),
        completedAt: now,
      },
    });

    await tx.rideStatusHistory.create({
      data: {
        id: generatePrefixedId('RSH'),
        rideId: existing.id,
        fromStatus: existing.status,
        toStatus: 'completed',
        changedById: targetDriverId ?? existing.customerId,
        actorRole,
        reason: 'Trip completed & financially settled',
      },
    });

    if (existing.customerId) {
      await tx.user.update({
        where: { id: existing.customerId },
        data: { totalRides: { increment: 1 } },
      });
    }

    const updatedPassRow = existing.passId
      ? await tx.pass.findUnique({
          where: { id: existing.passId },
          include: { distanceDetails: true },
        })
      : null;

    return {
      idempotent: false,
      duplicatePrevented: false,
      ride: updatedRide,
      fareBreakdown,
      driverEarning,
      distanceDeduction: distanceDeductionRecord,
      passCoverageStatus,
      deductedDistanceKm: Number(deductedDistanceKm),
      uncoveredFareInr: moneyNumber(uncoveredFare),
      customerWalletBalanceAfter,
      updatedPass: updatedPassRow?.distanceDetails
        ? {
            id: updatedPassRow.id,
            remainingKm: Number(updatedPassRow.distanceDetails.remainingKm),
            usedKm: Number(updatedPassRow.distanceDetails.usedKm),
            totalKm: Number(updatedPassRow.distanceDetails.totalKm),
            status: updatedPassRow.status,
          }
        : null,
    };
  });

  if (existing.customerId && result.customerWalletBalanceAfter !== null) {
    emitToUser(existing.customerId, 'wallet:updated', {
      roleScope: 'customer',
      balanceInr: result.customerWalletBalanceAfter,
      rideId: existing.id,
    });
  }

  emitToRide(existing.id, 'ride:status', {
    rideId: existing.id,
    status: 'completed',
    finalFareInr: result.uncoveredFareInr,
  });
  if (existing.customerId) {
    emitToUser(existing.customerId, 'ride:status', {
      rideId: existing.id,
      status: 'completed',
    });
    void pushNotificationsService
      .dispatchUserNotification({
        userId: existing.customerId,
        roleScope: 'customer',
        kind: 'ride_completed',
        rideId: existing.id,
        title: 'Ride Completed',
        body: `Your trip to ${existing.dropAddress} is complete. Final fare ₹${result.uncoveredFareInr}.`,
        screen: 'RideCompleted',
      })
      .catch(() => {});
  }
  if (targetDriverId) {
    emitToDriver(targetDriverId, 'ride:status', {
      rideId: existing.id,
      status: 'completed',
    });
    const earnedInr = result.driverEarning
      ? moneyNumber(result.driverEarning.netEarningInr)
      : result.uncoveredFareInr;
    const drvUserId = result.driverEarning
      ? (
          await getPrisma().driver.findUnique({
            where: { id: targetDriverId },
            select: { userId: true },
          })
        )?.userId
      : undefined;
    if (drvUserId) {
      void pushNotificationsService
        .dispatchUserNotification({
          userId: drvUserId,
          driverId: targetDriverId,
          roleScope: 'captain',
          kind: 'earnings',
          rideId: existing.id,
          title: `Trip Completed • +₹${earnedInr}`,
          body: `You earned ₹${earnedInr} for ride ${existing.orderCode}.`,
          screen: 'RiderRideDetail',
        })
        .catch(() => {});
    }
  }

  return result;
}

export async function cancelRideWithoutDeduction(rideId: string, reason: string) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({ where: { id: rideId } });
  if (!ride) {
    throw new NotFoundError('Ride not found.');
  }
  if (ride.status === 'completed') {
    throw new ConflictError('Cannot cancel a completed ride.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const cancelled = await tx.ride.update({
      where: { id: ride.id },
      data: {
        status: 'cancelled',
        cancelReason: reason,
        cancelledBy: 'customer',
        deductedDistanceKm: '0.00',
        cancelledAt: new Date(),
      },
    });
    await tx.rideStatusHistory.create({
      data: {
        id: generatePrefixedId('RSH'),
        rideId: ride.id,
        fromStatus: ride.status,
        toStatus: 'cancelled',
        changedById: ride.customerId,
        actorRole: 'customer',
        reason,
      },
    });
    if (ride.driverId) {
      const drv = await tx.driver.findUnique({ where: { id: ride.driverId } });
      if (drv) {
        await tx.driver.update({
          where: { id: drv.id },
          data: { availabilityStatus: drv.isOnline ? 'online' : 'offline' },
        });
      }
    }
    return cancelled;
  });

  await rideOtpService.invalidateRideOtpsForRide(ride.id);
  const gatewayRefund =
    ride.status !== 'cancelled'
      ? await paymentsService.refundCapturedRidePayment(ride.id, reason)
      : { refunded: false };
  const cancelPayload = {
    rideId: ride.id,
    status: 'cancelled',
    cancelledBy: 'customer',
    reason,
  };
  emitToRide(ride.id, 'ride:status', cancelPayload);
  broadcastToOnlineCaptains('ride:cancelled', cancelPayload);
  if (ride.driverId) {
    emitToDriver(ride.driverId, 'ride:status', cancelPayload);
    const drv = await prisma.driver.findUnique({
      where: { id: ride.driverId },
      select: { userId: true },
    });
    if (drv?.userId) {
      void pushNotificationsService
        .dispatchUserNotification({
          userId: drv.userId,
          driverId: ride.driverId,
          roleScope: 'captain',
          kind: 'cancellation',
          rideId: ride.id,
          title: 'Ride Cancelled by Customer',
          body: `Ride ${ride.orderCode} was cancelled: ${reason}.`,
          screen: 'RiderRideDetail',
        })
        .catch(() => {});
    }
  }
  if (ride.customerId) {
    emitToUser(ride.customerId, 'ride:status', cancelPayload);
  }

  return {
    cancelled: true,
    ride: updated,
    deductedDistanceKm: 0,
    gatewayRefund,
  };
}

export async function updateTripDrop(
  customerId: string,
  rideId: string,
  dropAddress: string
) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({ where: { id: rideId } });
  if (!ride) {
    throw new NotFoundError('Trip not found.');
  }
  if (ride.customerId && ride.customerId !== customerId) {
    throw new ForbiddenError('Unauthorized to edit this trip.');
  }
  if (!['searching', 'requested', 'accepted', 'arrived', 'in_progress'].includes(ride.status)) {
    throw new ConflictError('Drop location can only be edited on active trips.');
  }

  const updated = await prisma.ride.update({
    where: { id: ride.id },
    data: { dropAddress },
  });
  emitToRide(ride.id, 'ride:drop_updated', { rideId: ride.id, dropAddress });
  return updated;
}

export async function rateTrip(
  customerId: string,
  rideId: string,
  input: { rating: number; feedback?: string }
) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({ where: { id: rideId } });
  if (!ride) {
    throw new NotFoundError('Trip not found.');
  }
  if (ride.customerId && ride.customerId !== customerId) {
    throw new ForbiddenError('Unauthorized to rate this trip.');
  }
  if (ride.status === 'cancelled') {
    throw new BadRequestError('Cancelled trips cannot be rated.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.ride.update({
      where: { id: ride.id },
      data: {
        customerRating: input.rating,
        customerFeedback: input.feedback ?? null,
      },
    });
    if (ride.driverId) {
      await tx.rating.create({
        data: {
          id: generatePrefixedId('RAT'),
          rideId: ride.id,
          driverId: ride.driverId,
          customerId,
          score: input.rating,
          feedback: input.feedback ?? null,
        },
      });
      const stats = await tx.rating.aggregate({
        where: { driverId: ride.driverId },
        _avg: { score: true },
      });
      if (stats._avg.score !== null) {
        await tx.driver.update({
          where: { id: ride.driverId },
          data: { ratingAvg: stats._avg.score.toFixed(2) },
        });
      }
    }
    return r;
  });

  return updated;
}
