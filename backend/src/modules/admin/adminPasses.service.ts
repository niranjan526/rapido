import { getPrisma } from '../../db/prisma.js';
import { emitToDriver } from '../../realtime/socket.js';
import { decryptOtpCode, generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import {
  mapPortalVehicleToDb,
  mapVehicleCategoryToPortal,
  recordAdminAudit,
  resolveAdminActor,
  type PortalVehicleType,
} from './adminShared.js';

export interface StoredPassRouteConfig {
  id: string;
  pointA: string;
  pointB: string;
  pointACoords: string;
  pointBCoords: string;
  radiusKm: number;
  distanceKm: number;
  city: string;
  linkedPlanIds: string[];
  active: boolean;
}

const DEFAULT_PASS_ROUTES: StoredPassRouteConfig[] = [
  {
    id: 'R-01',
    pointA: 'Madhapur Metro Station',
    pointB: 'Cyber Towers Gate 1',
    pointACoords: '17.4486, 78.3908',
    pointBCoords: '17.4435, 78.3772',
    radiusKm: 2.5,
    distanceKm: 3.6,
    city: 'Hyderabad',
    linkedPlanIds: ['route-weekly', 'route-monthly'],
    active: true,
  },
];

async function getStoredPassRoutes(): Promise<StoredPassRouteConfig[]> {
  const prisma = getPrisma();
  const row = await prisma.adminSetting.findUnique({ where: { key: 'pass_routes' } });
  if (row && Array.isArray(row.value)) {
    return row.value as unknown as StoredPassRouteConfig[];
  }
  await prisma.adminSetting.upsert({
    where: { key: 'pass_routes' },
    update: {},
    create: {
      key: 'pass_routes',
      value: DEFAULT_PASS_ROUTES as unknown as object,
    },
  });
  return DEFAULT_PASS_ROUTES;
}

async function saveStoredPassRoutes(routes: StoredPassRouteConfig[], adminUserId: string) {
  await getPrisma().adminSetting.upsert({
    where: { key: 'pass_routes' },
    update: {
      value: routes as unknown as object,
      updatedByAdminId: adminUserId,
    },
    create: {
      key: 'pass_routes',
      value: routes as unknown as object,
      updatedByAdminId: adminUserId,
    },
  });
}

function mapPassLifecycleStatus(
  status: string,
  exhausted = false
): 'Active' | 'Expired' | 'Exhausted' | 'Cancelled' | 'Refunded' {
  switch (status.toLowerCase()) {
    case 'expired':
      return 'Expired';
    case 'cancelled':
      return 'Cancelled';
    case 'refunded':
      return 'Refunded';
    default:
      return exhausted ? 'Exhausted' : 'Active';
  }
}

export async function getAdminPassesSnapshot() {
  const prisma = getPrisma();
  const [plans, passRoutes, passes, usages, passRides, reassignedDriverPasses] =
    await Promise.all([
      prisma.passPlan.findMany({ orderBy: { sortOrder: 'asc' } }),
      getStoredPassRoutes(),
      prisma.pass.findMany({
        include: {
          customer: { select: { fullName: true, phone: true } },
          routeDetails: true,
          distanceDetails: true,
          driverPasses: {
            where: { assignmentStatus: { in: ['accepted', 'active'] } },
            include: { driver: { include: { user: { select: { fullName: true } } } } },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.passUsage.findMany({
        include: {
          pass: { select: { passKind: true, customerName: true } },
          ride: { select: { pickupAddress: true, dropAddress: true } },
        },
        orderBy: { usedAt: 'desc' },
        take: 100,
      }),
      prisma.ride.findMany({
        where: { bookingType: { not: 'standard' } },
        include: {
          customer: { select: { fullName: true } },
          driver: { include: { user: { select: { fullName: true } } } },
          pass: { include: { routeDetails: true } },
          assignments: { orderBy: { offeredAt: 'desc' } },
          otpChallenges: {
            where: { channel: 'ride_start' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { status: true, codeEncrypted: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.driverPass.findMany({
        where: { assignmentStatus: { in: ['rejected', 'reassigned'] } },
        include: {
          driver: { include: { user: { select: { fullName: true } } } },
          pass: { include: { routeDetails: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

  const passPlans = plans.map((p) => {
    const isDistance = p.passKind === 'distance_pass';
    const features = Array.isArray(p.features) ? p.features.map(String) : [];
    const maxRideKmMatch = features.find((f) => /\d+\s*km/i.test(f));
    return {
      id: p.id,
      name: p.title,
      duration:
        p.validityDays <= 1
          ? ('Daily' as const)
          : p.validityDays <= 7
            ? ('Weekly' as const)
            : ('Monthly' as const),
      passType: isDistance ? ('Distance Pass' as const) : ('Route Pass' as const),
      ridePreference: 'Self Ride' as const,
      vehicleType: mapVehicleCategoryToPortal(p.defaultVehicleCategory),
      price: moneyNumber(p.priceInr),
      validityDays: p.validityDays,
      kmLimit: p.totalKm ? Number(p.totalKm) : null,
      ridesLimit: p.validityDays * 2,
      maxDistancePerRideKm: maxRideKmMatch ? Number.parseInt(maxRideKmMatch, 10) || 15 : 15,
      dailyRideCap: 2,
      zone: 'Hyderabad',
      maxPassengers: p.defaultVehicleCategory === 'travels_van' ? 7 : 1,
      fuelTypes: ['Petrol' as const, 'Electric' as const],
      active: p.isActive,
    };
  });

  const routePasses = passes
    .filter((p) => p.passKind === 'route_pass')
    .map((p) => {
      const rd = p.routeDetails;
      const totalRides = rd?.totalPermittedRides ?? 60;
      const usedRides = rd?.ridesUsed ?? 0;
      const exhausted = p.status === 'active' && usedRides >= totalRides;
      const fixedDriver = p.driverPasses[0]?.driver;
      const morning = rd?.morningSlotLabel || '09:00 AM';
      const evening = rd?.eveningSlotLabel || '06:30 PM';

      return {
        id: p.id,
        customerId: p.customerId ?? '',
        customerName: p.customer?.fullName ?? p.customerName ?? 'Customer',
        customerPhone: p.customer?.phone ?? p.customerPhone ?? '',
        planName: p.title,
        planDuration: rd && rd.totalDays <= 7 ? ('Weekly' as const) : ('Monthly' as const),
        vehicleType: mapVehicleCategoryToPortal(p.vehicleCategory),
        routeId: rd?.id ?? 'R-01',
        routeCorridor: rd?.routeName || `${rd?.pickupStop ?? ''} ↔ ${rd?.dropStop ?? ''}`,
        pickupLocation: rd?.pickupStop ?? rd?.originAddress ?? '',
        dropLocation: rd?.dropStop ?? rd?.destinationAddress ?? '',
        totalRides,
        usedRides,
        scheduledRides: usedRides,
        scheduleWindow:
          morning && evening
            ? ('Morning + Evening' as const)
            : morning
              ? ('Morning (08:30)' as const)
              : ('Evening (18:30)' as const),
        ...(fixedDriver ? { fixedDriverId: fixedDriver.id, fixedDriverName: fixedDriver.user.fullName } : {}),
        validFrom: p.startsAt.toISOString().slice(0, 10),
        validUntil: p.expiresAt.toISOString().slice(0, 10),
        status: mapPassLifecycleStatus(p.status, exhausted),
        price: moneyNumber(p.priceInr),
        ...(p.refundAmountInr ? { refundAmount: moneyNumber(p.refundAmountInr) } : {}),
        city: 'Hyderabad',
      };
    });

  const distancePasses = passes
    .filter((p) => p.passKind === 'distance_pass')
    .map((p) => {
      const dd = p.distanceDetails;
      const totalKm = dd ? Number(dd.totalKm) : 50;
      const usedKm = dd ? Number(dd.usedKm) : 0;
      const remainingKm = dd ? Number(dd.remainingKm) : totalKm;
      const exhausted = p.status === 'active' && remainingKm <= 0;
      const fixedDriver = p.driverPasses[0]?.driver;
      return {
        id: p.id,
        customerId: p.customerId ?? '',
        customerName: p.customer?.fullName ?? p.customerName ?? 'Customer',
        customerPhone: p.customer?.phone ?? p.customerPhone ?? '',
        planName: dd?.planTitle ?? p.title,
        vehicleType: mapVehicleCategoryToPortal(p.vehicleCategory),
        routeId: 'ALL',
        totalKm,
        usedKm,
        remainingKm,
        allowOverrunTopUp: p.allowOverrunTopUp,
        ...(fixedDriver ? { fixedDriverId: fixedDriver.id, fixedDriverName: fixedDriver.user.fullName } : {}),
        validFrom: (dd?.validFrom ?? p.startsAt).toISOString().slice(0, 10),
        validUntil: (dd?.validUntil ?? p.expiresAt).toISOString().slice(0, 10),
        status: mapPassLifecycleStatus(p.status, exhausted),
        price: moneyNumber(p.priceInr),
        ...(p.refundAmountInr ? { refundAmount: moneyNumber(p.refundAmountInr) } : {}),
        city: 'Hyderabad',
      };
    });

  const passUsageHistory = usages.map((u) => ({
    id: u.id,
    passId: u.passId,
    passType:
      u.pass.passKind === 'distance_pass'
        ? ('Distance Pass' as const)
        : ('Route Pass' as const),
    customerName: u.pass.customerName ?? 'Customer',
    rideId: u.rideId,
    routeSummary: `${u.ride.pickupAddress} → ${u.ride.dropAddress}`,
    kmUsed: Number(u.kmConsumed) > 0 ? Number(u.kmConsumed) : null,
    otpVerified: true,
    timestamp: u.usedAt.toISOString(),
  }));

  const passRequests = passRides.map((r) => {
    const latestOtp = r.otpChallenges[0];
    const rideOtp = latestOtp?.codeEncrypted ? decryptOtpCode(latestOtp.codeEncrypted) ?? '----' : '----';
    return {
      id: r.id,
      passId: r.passId ?? '',
      customerName: r.customer?.fullName ?? r.pass?.customerName ?? 'Customer',
      routeId: r.pass?.routeDetails?.id ?? 'R-01',
      corridor: r.pass?.routeDetails?.routeName ?? `${r.pickupAddress} → ${r.dropAddress}`,
      scheduleSlot: r.journeySlot === 'evening' ? ('Evening' as const) : ('Morning' as const),
      scheduledTime: r.scheduledTimeLabel ?? '09:00 AM',
      pickup: r.pickupAddress,
      drop: r.dropAddress,
      assignedCaptain: r.driver?.user.fullName ?? r.captainName ?? 'Unassigned',
      reassignmentHistory: r.assignments.map(
        (a) => `${a.status} at ${a.offeredAt.toISOString()}`
      ),
      ttlSecondsRemaining: r.requestExpiresAt
        ? Math.max(0, Math.floor((r.requestExpiresAt.getTime() - Date.now()) / 1000))
        : 0,
      requestStatus:
        r.status === 'accepted' || r.status === 'arrived' || r.status === 'in_progress' || r.status === 'completed'
          ? ('Accepted' as const)
          : r.status === 'cancelled'
            ? ('Expired' as const)
            : ('Awaiting Rider' as const),
      rideOtp,
      otpStatus:
        latestOtp?.status === 'verified'
          ? ('Verified' as const)
          : latestOtp?.status === 'expired'
            ? ('Expired' as const)
            : ('Pending' as const),
    };
  });

  const substituteEvents = reassignedDriverPasses.map((dp) => ({
    id: dp.id,
    date: dp.createdAt.toISOString().slice(0, 10),
    passId: dp.passId ?? '',
    customerName: dp.pass?.customerName ?? 'Customer',
    routeId: dp.pass?.routeDetails?.id ?? 'R-01',
    fixedDriverName: dp.driver.user.fullName,
    substituteDriverName: dp.rejectionReason || 'Pending Substitute',
    accepted:
      dp.assignmentStatus === 'accepted'
        ? ('Active' as const)
        : dp.assignmentStatus === 'rejected'
          ? ('Declined' as const)
          : ('Pending' as const),
    penaltyAmount: 0,
    penaltyApplied: false,
  }));

  return {
    passPlans,
    passRoutes,
    routePasses,
    distancePasses,
    passUsageHistory,
    passRequests,
    substituteEvents,
  };
}

export async function createPassPlanAdmin(input: {
  adminUserId: string;
  name: string;
  duration?: 'Daily' | 'Weekly' | 'Monthly';
  passType: 'Route Pass' | 'Distance Pass';
  vehicleType?: PortalVehicleType | string;
  price: number;
  validityDays: number;
  kmLimit?: number | null;
}) {
  const prisma = getPrisma();
  const isDistance = input.passType === 'Distance Pass';
  const dbCategory = mapPortalVehicleToDb(input.vehicleType);
  const id = generatePrefixedId(isDistance ? 'DP' : 'RP');

  await prisma.passPlan.create({
    data: {
      id,
      passKind: isDistance ? 'distance_pass' : 'route_pass',
      title: input.name.trim(),
      badge: input.duration === 'Weekly' ? 'Weekly' : 'Popular',
      priceInr: input.price.toFixed(2),
      validityDays: input.validityDays,
      totalKm: isDistance && input.kmLimit ? input.kmLimit.toFixed(2) : null,
      defaultVehicleCategory: dbCategory,
      features: [
        isDistance ? `${input.kmLimit ?? 50} km included` : 'Fixed daily commute rides',
        'Zero surge pricing on pass rides',
      ],
      isActive: true,
      sortOrder: 50,
    },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Created ${input.passType} plan ${input.name.trim()}`,
    target: id,
  });

  const { passPlans } = await getAdminPassesSnapshot();
  return passPlans.find((p) => p.id === id)!;
}

export async function updatePassPlanAdmin(input: {
  planId: string;
  adminUserId: string;
  name?: string;
  price?: number;
  validityDays?: number;
  kmLimit?: number | null;
  active?: boolean;
}) {
  const prisma = getPrisma();
  const existing = await prisma.passPlan.findUnique({ where: { id: input.planId } });
  if (!existing) throw new NotFoundError('Pass plan not found.');

  await prisma.passPlan.update({
    where: { id: existing.id },
    data: {
      ...(input.name ? { title: input.name.trim() } : {}),
      ...(input.price !== undefined ? { priceInr: input.price.toFixed(2) } : {}),
      ...(input.validityDays !== undefined ? { validityDays: input.validityDays } : {}),
      ...(input.kmLimit !== undefined
        ? { totalKm: input.kmLimit !== null ? input.kmLimit.toFixed(2) : null }
        : {}),
      ...(input.active !== undefined ? { isActive: input.active } : {}),
    },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Updated pass plan ${input.name ?? existing.title}`,
    target: existing.id,
  });

  const { passPlans } = await getAdminPassesSnapshot();
  return passPlans.find((p) => p.id === existing.id)!;
}

export async function createPassRouteAdmin(input: {
  adminUserId: string;
  pointA: string;
  pointB: string;
  pointACoords?: string;
  pointBCoords?: string;
  radiusKm?: number;
  distanceKm: number;
  city?: string;
  linkedPlanIds?: string[];
}) {
  const current = await getStoredPassRoutes();
  const id = `R-${String(current.length + 1).padStart(2, '0')}`;
  const created: StoredPassRouteConfig = {
    id,
    pointA: input.pointA.trim(),
    pointB: input.pointB.trim(),
    pointACoords: input.pointACoords?.trim() || '17.4486, 78.3908',
    pointBCoords: input.pointBCoords?.trim() || '17.4435, 78.3772',
    radiusKm: input.radiusKm ?? 1.5,
    distanceKm: input.distanceKm,
    city: input.city?.trim() || 'Hyderabad',
    linkedPlanIds: input.linkedPlanIds ?? [],
    active: true,
  };
  await saveStoredPassRoutes([created, ...current], input.adminUserId);

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Added pass route ${id}`,
    target: `${created.pointA} ↔ ${created.pointB}`,
  });

  return created;
}

export async function togglePassRouteAdmin(input: {
  routeId: string;
  adminUserId: string;
  active?: boolean;
}) {
  const current = await getStoredPassRoutes();
  const idx = current.findIndex((r) => r.id === input.routeId);
  if (idx === -1) throw new NotFoundError('Pass route not found.');

  const updated = {
    ...current[idx],
    active: input.active !== undefined ? input.active : !current[idx].active,
  };
  const nextList = current.map((r, i) => (i === idx ? updated : r));
  await saveStoredPassRoutes(nextList, input.adminUserId);

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: updated.active ? `Activated route ${updated.id}` : `Paused route ${updated.id}`,
    target: `${updated.pointA} ↔ ${updated.pointB}`,
  });

  return updated;
}

export async function extendPassValidityAdmin(input: {
  passId: string;
  adminUserId: string;
  extraDays: number;
}) {
  if (!Number.isFinite(input.extraDays) || input.extraDays <= 0) {
    throw new BadRequestError('extraDays must be a positive number.');
  }
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({
    where: { id: input.passId },
    include: { routeDetails: true, distanceDetails: true },
  });
  if (!pass) throw new NotFoundError('Pass subscription not found.');

  const nextExpiry = new Date(pass.expiresAt.getTime() + input.extraDays * 24 * 60 * 60 * 1000);
  await prisma.$transaction(async (tx) => {
    await tx.pass.update({
      where: { id: pass.id },
      data: {
        expiresAt: nextExpiry,
        status: pass.status === 'expired' ? 'active' : pass.status,
      },
    });
    if (pass.routeDetails) {
      await tx.routePassDetail.update({
        where: { id: pass.routeDetails.id },
        data: { daysRemaining: pass.routeDetails.daysRemaining + input.extraDays },
      });
    }
    if (pass.distanceDetails) {
      await tx.distancePassDetail.update({
        where: { id: pass.distanceDetails.id },
        data: {
          daysRemaining: pass.distanceDetails.daysRemaining + input.extraDays,
          validUntil: nextExpiry,
        },
      });
    }
    await tx.passStatusHistory.create({
      data: {
        id: generatePrefixedId('PSH'),
        passId: pass.id,
        fromStatus: pass.status,
        toStatus: pass.status === 'expired' ? 'active' : pass.status,
        changedById: input.adminUserId,
        reason: `Extended by ${input.extraDays} days`,
      },
    });
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Extended pass validity by ${input.extraDays} days`,
    target: pass.id,
  });

  return { passId: pass.id, expiresAt: nextExpiry.toISOString(), status: 'Active' };
}

export async function addBonusPassAllowanceAdmin(input: {
  passId: string;
  adminUserId: string;
  bonusAmount: number;
}) {
  if (!Number.isFinite(input.bonusAmount) || input.bonusAmount <= 0) {
    throw new BadRequestError('bonusAmount must be positive.');
  }
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({
    where: { id: input.passId },
    include: { routeDetails: true, distanceDetails: true },
  });
  if (!pass) throw new NotFoundError('Pass subscription not found.');

  await prisma.$transaction(async (tx) => {
    if (pass.routeDetails) {
      await tx.routePassDetail.update({
        where: { id: pass.routeDetails.id },
        data: {
          totalPermittedRides: pass.routeDetails.totalPermittedRides + Math.round(input.bonusAmount),
        },
      });
    }
    if (pass.distanceDetails) {
      const nextTotal = d(pass.distanceDetails.totalKm).plus(input.bonusAmount);
      const nextRemaining = d(pass.distanceDetails.remainingKm).plus(input.bonusAmount);
      await tx.distancePassDetail.update({
        where: { id: pass.distanceDetails.id },
        data: {
          totalKm: nextTotal.toFixed(2),
          remainingKm: nextRemaining.toFixed(2),
        },
      });
    }
    if (pass.status !== 'active') {
      await tx.pass.update({ where: { id: pass.id }, data: { status: 'active' } });
    }
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Added bonus ${input.bonusAmount} ${pass.passKind === 'distance_pass' ? 'km' : 'rides'}`,
    target: pass.id,
  });

  return { passId: pass.id, added: input.bonusAmount };
}

export async function cancelAndRefundPassAdmin(input: {
  passId: string;
  adminUserId: string;
  mode: 'full' | 'pro-rata';
}) {
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({
    where: { id: input.passId },
    include: { routeDetails: true, distanceDetails: true },
  });
  if (!pass) throw new NotFoundError('Pass subscription not found.');

  const price = moneyNumber(pass.priceInr);
  let refundAmt = price;
  if (input.mode === 'pro-rata') {
    if (pass.routeDetails) {
      const total = Math.max(pass.routeDetails.totalPermittedRides, 1);
      const unused = Math.max(0, total - pass.routeDetails.ridesUsed);
      refundAmt = Math.round(price * (unused / total));
    } else if (pass.distanceDetails) {
      const total = Math.max(Number(pass.distanceDetails.totalKm), 1);
      const remaining = Math.max(0, Number(pass.distanceDetails.remainingKm));
      refundAmt = Math.round(price * (remaining / total));
    }
  }

  const refundDec = d(refundAmt);
  await prisma.$transaction(async (tx) => {
    await tx.pass.update({
      where: { id: pass.id },
      data: {
        status: 'refunded',
        refundAmountInr: refundDec.toFixed(2),
      },
    });
    await tx.passRefund.create({
      data: {
        id: generatePrefixedId('PRF'),
        passId: pass.id,
        refundAmountInr: refundDec.toFixed(2),
        reason: `${input.mode} admin refund`,
        status: 'completed',
        processedAt: new Date(),
      },
    });
    await tx.passStatusHistory.create({
      data: {
        id: generatePrefixedId('PSH'),
        passId: pass.id,
        fromStatus: pass.status,
        toStatus: 'refunded',
        changedById: input.adminUserId,
        reason: `${input.mode} refund (₹${refundDec.toFixed(2)})`,
      },
    });
    if (pass.customerId && refundAmt > 0) {
      const wallet = await tx.wallet.upsert({
        where: {
          userId_accountScope: { userId: pass.customerId, accountScope: 'customer' },
        },
        update: {},
        create: {
          id: generatePrefixedId('WLT'),
          userId: pass.customerId,
          accountScope: 'customer',
          balanceInr: '0.00',
        },
      });
      const before = d(wallet.balanceInr);
      const after = before.plus(refundDec);
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceInr: after.toFixed(2) },
      });
      await tx.walletTransaction.create({
        data: {
          id: generatePrefixedId('WTX'),
          walletId: wallet.id,
          userId: pass.customerId,
          roleScope: 'customer',
          txType: 'credit',
          category: 'refund',
          title: 'Pass Cancellation Refund',
          subtitle: `${pass.title} (${input.mode})`,
          amountInr: refundDec.toFixed(2),
          balanceBeforeInr: before.toFixed(2),
          balanceAfterInr: after.toFixed(2),
          status: 'completed',
          referenceId: pass.id,
        },
      });
    }
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Issued ${input.mode} pass refund (₹${refundAmt})`,
    target: pass.id,
  });

  return { passId: pass.id, refundAmount: refundAmt, status: 'Refunded' };
}

export async function assignFixedDriverToPassAdmin(input: {
  passId: string;
  adminUserId: string;
  captainId?: string;
  captainName?: string;
}) {
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({ where: { id: input.passId } });
  if (!pass) throw new NotFoundError('Pass not found.');

  const driver = input.captainId
    ? await prisma.driver.findUnique({ where: { id: input.captainId }, include: { user: true } })
    : await prisma.driver.findFirst({
        where: input.captainName
          ? { user: { fullName: { contains: input.captainName.trim(), mode: 'insensitive' } } }
          : { accountStatus: 'verified' },
        include: { user: true },
      });
  if (!driver) throw new NotFoundError('Target Captain not found.');

  await prisma.$transaction(async (tx) => {
    await tx.pass.update({
      where: { id: pass.id },
      data: { assignedDriverId: driver.id, driverAcceptanceStatus: 'accepted' },
    });
    await tx.driverPass.upsert({
      where: { driverId_passId: { driverId: driver.id, passId: pass.id } },
      update: { assignmentStatus: 'accepted', acceptedAt: new Date(), rejectionReason: null },
      create: {
        id: generatePrefixedId('DPA'),
        driverId: driver.id,
        passId: pass.id,
        passCategory: pass.passKind,
        assignmentStatus: 'accepted',
        acceptedAt: new Date(),
      },
    });
  });

  emitToDriver(driver.id, 'pass:assigned', { passId: pass.id, title: pass.title });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Assigned fixed driver ${driver.user.fullName}`,
    target: pass.id,
  });

  return { passId: pass.id, fixedDriverId: driver.id, fixedDriverName: driver.user.fullName };
}

export async function updateRoutePassScheduleAdmin(input: {
  passId: string;
  adminUserId: string;
  pickupLocation?: string;
  dropLocation?: string;
  scheduleWindow?: string;
}) {
  const prisma = getPrisma();
  const detail = await prisma.routePassDetail.findUnique({ where: { passId: input.passId } });
  if (!detail) throw new NotFoundError('Route pass details not found.');

  const isMorningOnly = input.scheduleWindow?.includes('Morning (');
  const isEveningOnly = input.scheduleWindow?.includes('Evening (');

  const updated = await prisma.routePassDetail.update({
    where: { id: detail.id },
    data: {
      ...(input.pickupLocation ? { pickupStop: input.pickupLocation.trim() } : {}),
      ...(input.dropLocation ? { dropStop: input.dropLocation.trim() } : {}),
      ...(isMorningOnly
        ? { morningSlotLabel: '08:30 AM', eveningSlotLabel: '' }
        : isEveningOnly
          ? { morningSlotLabel: '', eveningSlotLabel: '06:30 PM' }
          : input.scheduleWindow
            ? { morningSlotLabel: '08:30 AM', eveningSlotLabel: '06:30 PM' }
            : {}),
    },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: 'Updated route pass schedule',
    target: input.passId,
  });

  return updated;
}

export async function toggleDistanceOverrunAdmin(input: {
  passId: string;
  adminUserId: string;
}) {
  const prisma = getPrisma();
  const pass = await prisma.pass.findUnique({ where: { id: input.passId } });
  if (!pass) throw new NotFoundError('Pass not found.');

  const updated = await prisma.pass.update({
    where: { id: pass.id },
    data: { allowOverrunTopUp: !pass.allowOverrunTopUp },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Toggled distance overrun policy (${updated.allowOverrunTopUp ? 'ON' : 'OFF'})`,
    target: pass.id,
  });

  return { passId: pass.id, allowOverrunTopUp: updated.allowOverrunTopUp };
}
