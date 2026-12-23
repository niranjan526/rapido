import { Prisma, type PrismaClient } from '@prisma/client';
import { VEHICLE_PRICING_CATALOG, type VehicleCategory } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';

export interface DistanceCoverageQuote {
  passId: string | null;
  passCoverageStatus: 'not_applicable' | 'fully_covered' | 'partially_covered';
  coveredDistanceKm: number;
  uncoveredDistanceKm: number;
  uncoveredFareInr: number;
  remainingKmBefore: number;
  remainingKmAfterProjected: number;
}

export async function quoteDistancePassCoverage(input: {
  userId?: string;
  passId?: string;
  distanceKm: number;
  estimatedFareInr: number;
}): Promise<DistanceCoverageQuote> {
  const prisma = getPrisma();
  const pass = input.passId
    ? await prisma.pass.findUnique({
        where: { id: input.passId },
        include: { distanceDetails: true },
      })
    : input.userId
      ? await prisma.pass.findFirst({
          where: {
            customerId: input.userId,
            passKind: 'distance_pass',
            status: 'active',
            expiresAt: { gt: new Date() },
          },
          include: { distanceDetails: true },
          orderBy: { createdAt: 'desc' },
        })
      : null;

  if (!pass || !pass.distanceDetails || pass.status !== 'active' || pass.expiresAt.getTime() <= Date.now()) {
    return {
      passId: null,
      passCoverageStatus: 'not_applicable',
      coveredDistanceKm: 0,
      uncoveredDistanceKm: input.distanceKm,
      uncoveredFareInr: moneyNumber(input.estimatedFareInr),
      remainingKmBefore: 0,
      remainingKmAfterProjected: 0,
    };
  }

  const remaining = d(pass.distanceDetails.remainingKm);
  const reqDist = d(input.distanceKm);
  if (remaining.lte(0)) {
    return {
      passId: pass.id,
      passCoverageStatus: 'not_applicable',
      coveredDistanceKm: 0,
      uncoveredDistanceKm: input.distanceKm,
      uncoveredFareInr: moneyNumber(input.estimatedFareInr),
      remainingKmBefore: 0,
      remainingKmAfterProjected: 0,
    };
  }

    if (remaining.gte(reqDist)) {
    return {
      passId: pass.id,
      passCoverageStatus: 'fully_covered',
      coveredDistanceKm: reqDist.toDecimalPlaces(2).toNumber(),
      uncoveredDistanceKm: 0,
      uncoveredFareInr: 0,
      remainingKmBefore: remaining.toDecimalPlaces(2).toNumber(),
      remainingKmAfterProjected: remaining.minus(reqDist).toDecimalPlaces(2).toNumber(),
    };
  }

  const uncovered = reqDist.minus(remaining);
  const ratio = reqDist.gt(0) ? uncovered.div(reqDist) : d(1);
  const uncoveredFare = d(input.estimatedFareInr).mul(ratio);

  return {
    passId: pass.id,
    passCoverageStatus: 'partially_covered',
    coveredDistanceKm: remaining.toDecimalPlaces(2).toNumber(),
    uncoveredDistanceKm: uncovered.toDecimalPlaces(2).toNumber(),
    uncoveredFareInr: moneyNumber(uncoveredFare),
    remainingKmBefore: remaining.toDecimalPlaces(2).toNumber(),
    remainingKmAfterProjected: 0,
  };
}

export async function deductDistanceOnCompletionTx(
  tx: Prisma.TransactionClient,
  input: {
    passId: string;
    rideId: string;
    driverId?: string | null;
    distanceKm: number;
    baseEstimatedFareInr: number;
  }
) {
  const existingDeduction = await tx.distancePassDeduction.findUnique({
    where: { rideId: input.rideId },
  });
  if (existingDeduction) {
    const detail = await tx.distancePassDetail.findUnique({
      where: { passId: input.passId },
    });
    return {
      deduction: existingDeduction,
      coveredKm: Number(existingDeduction.distanceKm),
      uncoveredFareInr: moneyNumber(existingDeduction.uncoveredFareInr),
      remainingKm: detail ? Number(detail.remainingKm) : Number(existingDeduction.afterRemainingKm),
    };
  }

  const pass = await tx.pass.findUnique({
    where: { id: input.passId },
    include: { distanceDetails: true },
  });
  if (!pass || !pass.distanceDetails) {
    return null;
  }

  const before = d(pass.distanceDetails.remainingKm);
  const reqDist = d(Math.max(0, input.distanceKm));
  const covered = before.gte(reqDist) ? reqDist : before;
  const after = before.minus(covered);
  const uncoveredDist = reqDist.minus(covered);
  const uncoveredFare =
    uncoveredDist.gt(0) && reqDist.gt(0)
      ? d(input.baseEstimatedFareInr).mul(uncoveredDist.div(reqDist))
      : d(0);

  const nextUsed = d(pass.distanceDetails.usedKm).plus(covered);

  await tx.distancePassDetail.update({
    where: { passId: pass.id },
    data: {
      usedKm: nextUsed.toFixed(2),
      remainingKm: after.toFixed(2),
    },
  });

  if (after.lte(0)) {
    await tx.pass.update({
      where: { id: pass.id },
      data: { status: 'expired' },
    });
  }

  const deduction = await tx.distancePassDeduction.create({
    data: {
      id: generatePrefixedId('DPD'),
      passId: pass.id,
      rideId: input.rideId,
      distanceKm: covered.toFixed(2),
      beforeRemainingKm: before.toFixed(2),
      afterRemainingKm: after.toFixed(2),
      uncoveredFareInr: uncoveredFare.toDecimalPlaces(2).toFixed(2),
    },
  });

  await tx.passUsage.create({
    data: {
      id: generatePrefixedId('PU'),
      passId: pass.id,
      rideId: input.rideId,
      driverId: input.driverId ?? null,
      kmConsumed: covered.toFixed(2),
      remainingKmSnapshot: after.toFixed(2),
      fareCoveredInr: d(input.baseEstimatedFareInr).minus(uncoveredFare).toDecimalPlaces(2).toFixed(2),
    },
  });

  return {
    deduction,
    coveredKm: covered.toDecimalPlaces(2).toNumber(),
    uncoveredFareInr: moneyNumber(uncoveredFare),
    remainingKm: after.toDecimalPlaces(2).toNumber(),
  };
}

export async function listCustomerDistancePasses(userId: string) {
  const prisma = getPrisma();
  const passes = await prisma.pass.findMany({
    where: { customerId: userId, passKind: 'distance_pass' },
    include: {
      distanceDetails: true,
      distanceDeductions: { orderBy: { createdAt: 'desc' }, take: 20 },
    },
    orderBy: { createdAt: 'desc' },
  });

  return passes.map((p) => ({
    id: p.id,
    planId: p.planId,
    title: p.title,
    planTitle: p.distanceDetails?.planTitle || p.title,
    vehicleCategory: p.vehicleCategory,
    priceInr: moneyNumber(p.priceInr),
    totalKm: p.distanceDetails ? Number(p.distanceDetails.totalKm) : 0,
    usedKm: p.distanceDetails ? Number(p.distanceDetails.usedKm) : 0,
    remainingKm: p.distanceDetails ? Number(p.distanceDetails.remainingKm) : 0,
    totalDays: p.distanceDetails?.totalDays ?? 30,
    daysRemaining: p.distanceDetails?.daysRemaining ?? 30,
    status: p.status,
    validFromIso: (p.distanceDetails?.validFrom ?? p.startsAt).toISOString(),
    validUntilIso: (p.distanceDetails?.validUntil ?? p.expiresAt).toISOString(),
    deductions: p.distanceDeductions.map((dItem) => ({
      id: dItem.id,
      rideId: dItem.rideId,
      distanceKm: Number(dItem.distanceKm),
      beforeRemainingKm: Number(dItem.beforeRemainingKm),
      afterRemainingKm: Number(dItem.afterRemainingKm),
      uncoveredFareInr: moneyNumber(dItem.uncoveredFareInr),
      createdAtIso: dItem.createdAt.toISOString(),
    })),
  }));
}

export async function purchaseDistancePass(
  userId: string,
  input: {
    planId: string;
    tier?: string;
    vehicleId?: VehicleCategory;
    vehicleCategory?: VehicleCategory;
    kmLimit?: number;
    paymentMethodId?: string;
    paymentMethod?: string;
  }
) {
  const prisma = getPrisma();
  const plan = await prisma.passPlan.findUnique({ where: { id: input.planId } });
  if (!plan || plan.passKind !== 'distance_pass') {
    throw new BadRequestError(
      'Invalid Distance Pass plan or out-of-bounds kilometer pack.',
      undefined,
      'INVALID_DISTANCE_PASS_PLAN'
    );
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  const totalKm = plan.totalKm ? Number(plan.totalKm) : input.kmLimit ?? 50;
  if (input.kmLimit !== undefined && plan.totalKm && input.kmLimit > Number(plan.totalKm) * 2) {
    throw new BadRequestError('Requested kmLimit exceeds permitted pack ceiling.');
  }
  const validityDays = plan.validityDays || 30;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + validityDays * 24 * 60 * 60 * 1000);
  const price = d(plan.priceInr);
  const vehicleCat =
    input.vehicleCategory ??
    input.vehicleId ??
    (plan.defaultVehicleCategory as VehicleCategory) ??
    'auto';
  const payMode = input.paymentMethod ?? input.paymentMethodId ?? '';

  const passType = await prisma.passType.upsert({
    where: { code: 'distance_pass' },
    update: {},
    create: {
      id: 'pt-distance',
      code: 'distance_pass',
      name: 'Distance Pass',
      description: 'Prepaid kilometer bundle for city commutes',
      defaultValidityDays: 30,
    },
  });

  const created = await prisma.$transaction(async (tx) => {
    if (payMode === 'wallet' || payMode === 'pm-wallet') {
      const wallet = await tx.wallet.findUnique({
        where: { userId_accountScope: { userId, accountScope: 'customer' } },
      });
      if (!wallet || d(wallet.balanceInr).lt(price)) {
        throw new BadRequestError('Insufficient Customer wallet balance to purchase pass.', undefined, 'INSUFFICIENT_WALLET_BALANCE');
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
          subtitle: `${totalKm} km Distance Pass`,
          amountInr: price.toFixed(2),
          balanceBeforeInr: before.toFixed(2),
          balanceAfterInr: after.toFixed(2),
          status: 'completed',
        },
      });
    }

    const passId = generatePrefixedId('DP');
    const pass = await tx.pass.create({
      data: {
        id: passId,
        passTypeId: passType.id,
        planId: plan.id,
        passKind: 'distance_pass',
        customerId: userId,
        customerName: user?.fullName ?? null,
        customerPhone: user?.phone ?? null,
        title: plan.title,
        vehicleCategory: VEHICLE_PRICING_CATALOG[vehicleCat] ? vehicleCat : 'bike',
        priceInr: price.toFixed(2),
        savingsInr: '0.00',
        status: 'active',
        startsAt: now,
        expiresAt,
      },
    });

    const detail = await tx.distancePassDetail.create({
      data: {
        id: generatePrefixedId('DPDET'),
        passId: pass.id,
        planTitle: plan.title,
        totalKm: totalKm.toFixed(2),
        usedKm: '0.00',
        remainingKm: totalKm.toFixed(2),
        totalDays: validityDays,
        daysRemaining: validityDays,
        validFrom: now,
        validUntil: expiresAt,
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
    planTitle: created.detail.planTitle,
    vehicleCategory: created.pass.vehicleCategory,
    priceInr: moneyNumber(created.pass.priceInr),
    totalKm: Number(created.detail.totalKm),
    usedKm: 0,
    remainingKm: Number(created.detail.remainingKm),
    totalDays: created.detail.totalDays,
    daysRemaining: created.detail.daysRemaining,
    status: created.pass.status,
    validFromIso: created.detail.validFrom.toISOString(),
    validUntilIso: created.detail.validUntil.toISOString(),
  };
}
