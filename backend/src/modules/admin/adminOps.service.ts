import type { Prisma } from '@prisma/client';
import { VEHICLE_PRICING_CATALOG } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { emitToDriver, emitToRide, emitToUser } from '../../realtime/socket.js';
import { decryptOtpCode, generateOpaqueToken, generatePrefixedId, sha256 } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';
import {
  mapPortalVehicleToDb,
  mapVehicleCategoryToPortal,
  recordAdminAudit,
  resolveAdminActor,
} from './adminShared.js';

function mapUserAccountStatusToPortal(status: string): 'Active' | 'Flagged' | 'Suspended' {
  switch (status.toLowerCase()) {
    case 'suspended':
      return 'Suspended';
    case 'flagged':
      return 'Flagged';
    default:
      return 'Active';
  }
}

function mapPortalCustomerStatusToDb(status: string): 'active' | 'flagged' | 'suspended' {
  switch (status.trim().toLowerCase()) {
    case 'suspended':
      return 'suspended';
    case 'flagged':
      return 'flagged';
    default:
      return 'active';
  }
}

function mapDbRideStatusToPortal(
  status: string
): 'Searching' | 'Captain Assigned' | 'On Trip' | 'Completed' | 'Cancelled' {
  switch (status) {
    case 'accepted':
    case 'arrived':
      return 'Captain Assigned';
    case 'in_progress':
      return 'On Trip';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Searching';
  }
}

function mapPortalRideStatusToDb(status: string): string {
  switch (status.trim().toLowerCase()) {
    case 'captain assigned':
    case 'accepted':
      return 'accepted';
    case 'on trip':
    case 'in_progress':
      return 'in_progress';
    case 'completed':
      return 'completed';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'searching';
  }
}

function mapPaymentModeToPortal(
  paymentMethodType: string,
  bookingType: string
): 'UPI' | 'Ultra Pass' | 'Ultra Wallet' | 'Cash' {
  if (bookingType !== 'standard') return 'Ultra Pass';
  switch (paymentMethodType.toLowerCase()) {
    case 'upi':
      return 'UPI';
    case 'wallet':
      return 'Ultra Wallet';
    default:
      return 'Cash';
  }
}

function mapDateBucket(dt: Date): 'Today' | 'Yesterday' | 'Last 7 Days' {
  const now = new Date();
  const startToday = new Date(now);
  startToday.setHours(0, 0, 0, 0);
  if (dt >= startToday) return 'Today';
  const startYesterday = new Date(startToday.getTime() - 24 * 60 * 60 * 1000);
  if (dt >= startYesterday) return 'Yesterday';
  return 'Last 7 Days';
}

export async function getAdminOverviewSnapshot() {
  const prisma = getPrisma();
  const [
    customersCount,
    captainsTotal,
    captainsOnline,
    pendingKyc,
    rides,
    openTickets,
    activeSos,
    activePassesCount,
    pendingPayouts,
    completedPayments,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'customer' } }),
    prisma.driver.count(),
    prisma.driver.count({ where: { isOnline: true } }),
    prisma.driver.count({ where: { accountStatus: 'pending_verification' } }),
    prisma.ride.findMany({
      select: { status: true, bookingType: true, estimatedFareInr: true, finalFareInr: true },
    }),
    prisma.supportTicket.count({ where: { status: { in: ['open', 'in_review'] } } }),
    prisma.emergencySosAlert.count({ where: { status: 'active' } }),
    prisma.pass.count({ where: { status: 'active' } }),
    prisma.payoutRequest.findMany({ where: { status: 'pending' }, select: { amountInr: true } }),
    prisma.walletTransaction.findMany({
      where: { status: 'completed', category: { not: 'payout' } },
      select: { amountInr: true },
    }),
  ]);

  const activeRides = rides.filter((r) =>
    ['requested', 'searching', 'accepted', 'arrived', 'in_progress'].includes(r.status)
  ).length;
  const completedRides = rides.filter((r) => r.status === 'completed').length;
  const cancelledRides = rides.filter((r) => r.status === 'cancelled').length;
  const passRidesCount = rides.filter((r) => r.bookingType !== 'standard').length;
  const grossRideRevenue = rides
    .filter((r) => r.status !== 'cancelled')
    .reduce((sum, r) => sum + moneyNumber(r.finalFareInr ?? r.estimatedFareInr), 0);

  return {
    customersCount,
    captainsTotal,
    captainsOnline,
    pendingKyc,
    totalRides: rides.length,
    activeRides,
    completedRides,
    cancelledRides,
    passRidesCount,
    openSafetyCount: openTickets + activeSos,
    activePassesCount,
    grossRideRevenue: Number(grossRideRevenue.toFixed(2)),
    completedPaymentsTotal: Number(
      completedPayments.reduce((s, t) => s + moneyNumber(t.amountInr), 0).toFixed(2)
    ),
    pendingPayoutTotal: Number(
      pendingPayouts.reduce((s, p) => s + moneyNumber(p.amountInr), 0).toFixed(2)
    ),
  };
}

export async function listPortalCustomers() {
  const prisma = getPrisma();
  const customers = await prisma.user.findMany({
    where: { role: 'customer' },
    include: {
      wallets: {
        where: { accountScope: 'customer' },
        select: { balanceInr: true },
        take: 1,
      },
      customerPasses: {
        where: { status: 'active' },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      savedPlaces: {
        select: { address: true },
        take: 1,
      },
      _count: { select: { customerRides: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return customers.map((c) => {
    const activePass = c.customerPasses[0];
    const portalStatus = mapUserAccountStatusToPortal(c.accountStatus);
    return {
      id: c.id,
      name: c.fullName,
      phone: c.phone ?? '',
      email: c.email ?? '',
      avatarUrl: c.avatarUrl ?? null,
      walletBalance: moneyNumber(c.wallets[0]?.balanceInr ?? 0),
      activePass: activePass ? activePass.title : null,
      totalRides: Math.max(c.totalRides, c._count.customerRides),
      zone: c.adminZone || 'Hyderabad',
      status: portalStatus,
      ...(portalStatus === 'Suspended' ? { previousStatus: 'Active' as const } : {}),
      createdAt: c.createdAt.toISOString(),
    };
  });
}

export async function creditCustomerWalletAdmin(input: {
  customerId: string;
  adminUserId: string;
  amount: number;
  reason?: string;
}) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new BadRequestError('Credit amount must be greater than zero.');
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: input.customerId } });
  if (!user || user.role !== 'customer') {
    throw new NotFoundError('Customer not found.');
  }

  const credit = d(input.amount);
  const { txRecord } = await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.upsert({
      where: { userId_accountScope: { userId: user.id, accountScope: 'customer' } },
      update: {},
      create: {
        id: generatePrefixedId('WLT'),
        userId: user.id,
        accountScope: 'customer',
        balanceInr: '0.00',
      },
    });
    const before = d(wallet.balanceInr);
    const after = before.plus(credit);

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceInr: after.toFixed(2),
        lifetimeEarnedInr: d(wallet.lifetimeEarnedInr).plus(credit).toFixed(2),
      },
    });

    const walletTx = await tx.walletTransaction.create({
      data: {
        id: generatePrefixedId('WTX'),
        walletId: wallet.id,
        userId: user.id,
        roleScope: 'customer',
        txType: 'credit',
        category: 'adjustment',
        title: 'Admin Wallet Credit',
        subtitle: input.reason?.trim() || 'Promotional / support wallet adjustment',
        amountInr: credit.toFixed(2),
        balanceBeforeInr: before.toFixed(2),
        balanceAfterInr: after.toFixed(2),
        status: 'completed',
      },
    });

    await tx.notification.create({
      data: {
        id: generatePrefixedId('NTF'),
        userId: user.id,
        roleScope: 'customer',
        kind: 'payment',
        title: 'Wallet Credited',
        body: `₹${credit.toFixed(2)} has been credited to your Ultra Rapido Wallet.`,
      },
    });

    return { txRecord: walletTx };
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Credited ₹${credit.toFixed(2)} to Ultra Wallet`,
    target: user.fullName,
  });

  void pushNotificationsService
    .sendPushToUser({
      userId: user.id,
      roleScope: 'customer',
      kind: 'payment',
      title: 'Wallet Credited',
      body: `₹${credit.toFixed(2)} has been credited to your Ultra Rapido Wallet.`,
      data: { screen: 'WalletTab' },
    })
    .catch(() => {});

  const hydrated = (await listPortalCustomers()).find((c) => c.id === user.id)!;
  return {
    customer: hydrated,
    transaction: {
      id: txRecord.id,
      kind: 'Wallet Credit' as const,
      partyName: user.fullName,
      referenceId: user.id,
      amount: moneyNumber(txRecord.amountInr),
      mode: 'Ultra Wallet' as const,
      status: 'Completed' as const,
      timestamp: txRecord.createdAt.toISOString(),
    },
  };
}

export async function updateCustomerStatusAdmin(input: {
  customerId: string;
  adminUserId: string;
  status: string;
}) {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: input.customerId } });
  if (!user || user.role !== 'customer') {
    throw new NotFoundError('Customer not found.');
  }

  const nextDbStatus = mapPortalCustomerStatusToDb(input.status);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { accountStatus: nextDbStatus },
    });

    if (nextDbStatus === 'suspended') {
      const activeSessions = await tx.userSession.findMany({
        where: { userId: user.id, revokedAt: null },
        select: { id: true },
      });
      await Promise.all(
        activeSessions.map((s) =>
          tx.userSession.update({
            where: { id: s.id },
            data: {
              revokedAt: new Date(),
              refreshTokenHash: sha256(`revoked:${s.id}:${generateOpaqueToken(12)}`),
            },
          })
        )
      );
    }
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Sensitive Action',
    action: `Updated customer status to ${mapUserAccountStatusToPortal(nextDbStatus)}`,
    target: user.fullName,
  });

  return (await listPortalCustomers()).find((c) => c.id === user.id)!;
}

const rideInclude = {
  customer: { select: { fullName: true } },
  driver: { include: { user: { select: { fullName: true } } } },
  fareBreakdown: true,
  otpChallenges: {
    where: { channel: 'ride_start' },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: { status: true, codeEncrypted: true },
  },
} satisfies Prisma.RideInclude;

type PortalRideRow = Prisma.RideGetPayload<{ include: typeof rideInclude }>;

function serializePortalRide(ride: PortalRideRow) {
  const latestOtp = ride.otpChallenges[0];
  const pin = latestOtp?.codeEncrypted ? decryptOtpCode(latestOtp.codeEncrypted) ?? '----' : '----';
  const otpStatus =
    latestOtp?.status === 'verified'
      ? ('Verified' as const)
      : latestOtp?.status === 'expired'
        ? ('Expired' as const)
        : ('Pending' as const);

  const fare = moneyNumber(ride.finalFareInr ?? ride.estimatedFareInr);
  const disputeStatus =
    ride.disputeStatus === 'open'
      ? ('Open' as const)
      : ride.disputeStatus === 'resolved'
        ? ('Resolved' as const)
        : ('None' as const);

  return {
    id: ride.id,
    orderCode: ride.orderCode,
    customerName: ride.customer?.fullName ?? 'Guest Rider',
    captainName: ride.driver?.user.fullName ?? ride.captainName ?? null,
    pickup: ride.pickupAddress,
    drop: ride.dropAddress,
    vehicleType: mapVehicleCategoryToPortal(ride.vehicleCategory),
    fare,
    distanceKm: Number(ride.actualDistanceKm ?? ride.estimatedDistanceKm),
    durationMins: ride.actualDurationMins ?? ride.estimatedDurationMins,
    fareBreakdown: ride.fareBreakdown
      ? {
          baseFare: moneyNumber(ride.fareBreakdown.baseFareInr),
          distanceFare: moneyNumber(ride.fareBreakdown.distanceFareInr),
          timeFare: moneyNumber(ride.fareBreakdown.timeFareInr),
          waitingCharge: moneyNumber(ride.fareBreakdown.waitingFareInr),
          surgeAmount: moneyNumber(ride.fareBreakdown.surgeExtraInr),
          passDiscount: moneyNumber(ride.fareBreakdown.passCoveredAmountInr),
        }
      : {
          baseFare: Math.min(fare, 25),
          distanceFare: Math.max(0, fare - 25),
          timeFare: 0,
          waitingCharge: 0,
          surgeAmount: 0,
          passDiscount: 0,
        },
    pin,
    otpStatus,
    paymentMode: mapPaymentModeToPortal(ride.paymentMethodType, ride.bookingType),
    status: mapDbRideStatusToPortal(ride.status),
    passApplied: ride.bookingType !== 'standard',
    disputeStatus,
    ...(ride.disputeReason ? { disputeReason: ride.disputeReason } : {}),
    dateBucket: mapDateBucket(ride.createdAt),
    createdAt: ride.createdAt.toISOString(),
    zone: ride.pickupZone ?? 'Hyderabad',
  };
}

export async function listPortalRides() {
  const rides = await getPrisma().ride.findMany({
    include: rideInclude,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return rides.map(serializePortalRide);
}

export async function assignCaptainToRideAdmin(input: {
  rideId: string;
  adminUserId: string;
  captainId?: string;
  captainName?: string;
  isReassignment?: boolean;
}) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({ where: { id: input.rideId } });
  if (!ride) throw new NotFoundError('Ride not found.');

  const driver = input.captainId
    ? await prisma.driver.findUnique({
        where: { id: input.captainId },
        include: {
          user: true,
          vehicles: { include: { vehicle: true }, orderBy: { isPrimary: 'desc' }, take: 1 },
        },
      })
    : await prisma.driver.findFirst({
        where: input.captainName
          ? { user: { fullName: { contains: input.captainName.trim(), mode: 'insensitive' } } }
          : { accountStatus: 'verified' },
        include: {
          user: true,
          vehicles: { include: { vehicle: true }, orderBy: { isPrimary: 'desc' }, take: 1 },
        },
      });

  if (!driver) {
    throw new NotFoundError('Target Captain not found.');
  }

  const primaryVehicle = driver.vehicles[0]?.vehicle ?? null;
  const nextStatus = ['requested', 'searching', 'upcoming'].includes(ride.status)
    ? 'accepted'
    : ride.status;

  await prisma.$transaction(async (tx) => {
    await tx.ride.update({
      where: { id: ride.id },
      data: {
        driverId: driver.id,
        vehicleId: primaryVehicle?.id ?? ride.vehicleId,
        captainName: driver.user.fullName,
        captainRating: driver.ratingAvg,
        vehicleModelLabel: primaryVehicle
          ? `${primaryVehicle.brand} ${primaryVehicle.model}`
          : ride.vehicleModelLabel,
        vehiclePlateNumber: primaryVehicle?.registrationNumber ?? ride.vehiclePlateNumber,
        status: nextStatus,
        acceptedAt: ride.acceptedAt ?? new Date(),
      },
    });

    await tx.rideAssignment.create({
      data: {
        id: generatePrefixedId('RAS'),
        rideId: ride.id,
        driverId: driver.id,
        status: input.isReassignment ? 'reassigned' : 'accepted',
        respondedAt: new Date(),
      },
    });

    await tx.rideStatusHistory.create({
      data: {
        id: generatePrefixedId('RSH'),
        rideId: ride.id,
        fromStatus: ride.status,
        toStatus: nextStatus,
        changedById: input.adminUserId,
        actorRole: 'admin',
        reason: input.isReassignment
          ? `Reassigned to ${driver.user.fullName} by admin`
          : `Assigned to ${driver.user.fullName} by admin`,
      },
    });
  });

  emitToDriver(driver.id, 'ride:assigned', {
    rideId: ride.id,
    pickupAddress: ride.pickupAddress,
    dropAddress: ride.dropAddress,
  });
  emitToRide(ride.id, 'ride:status', {
    rideId: ride.id,
    status: nextStatus,
    captainName: driver.user.fullName,
  });
  if (ride.customerId) {
    emitToUser(ride.customerId, 'ride:captain_assigned', {
      rideId: ride.id,
      captainName: driver.user.fullName,
    });
    void pushNotificationsService
      .dispatchUserNotification({
        userId: ride.customerId,
        roleScope: 'customer',
        kind: 'ride_accepted',
        rideId: ride.id,
        title: `Captain ${driver.user.fullName} Assigned`,
        body: `Your ride ${ride.orderCode} has been assigned to ${driver.user.fullName}.`,
        screen: 'RideAccepted',
      })
      .catch(() => {});
  }
  void pushNotificationsService
    .dispatchUserNotification({
      userId: driver.userId,
      driverId: driver.id,
      roleScope: 'captain',
      kind: 'ride_request',
      rideId: ride.id,
      title: input.isReassignment ? 'Ride Reassigned to You' : 'New Ride Assigned',
      body: `${ride.pickupAddress} → ${ride.dropAddress}`,
      screen: 'RiderRideDetail',
    })
    .catch(() => {});

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `${input.isReassignment ? 'Reassigned' : 'Assigned'} Captain ${driver.user.fullName}`,
    target: `Ride ${ride.orderCode}`,
  });

  const updated = await prisma.ride.findUniqueOrThrow({ where: { id: ride.id }, include: rideInclude });
  return serializePortalRide(updated);
}

export async function updateRideStatusAdmin(input: {
  rideId: string;
  adminUserId: string;
  status: string;
  reason?: string;
}) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({ where: { id: input.rideId } });
  if (!ride) throw new NotFoundError('Ride not found.');

  const dbStatus = mapPortalRideStatusToDb(input.status);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.ride.update({
      where: { id: ride.id },
      data: {
        status: dbStatus,
        ...(dbStatus === 'completed'
          ? {
              completedAt: ride.completedAt ?? now,
              finalFareInr: ride.finalFareInr ?? ride.estimatedFareInr,
            }
          : {}),
        ...(dbStatus === 'cancelled'
          ? {
              cancelledAt: ride.cancelledAt ?? now,
              cancelledBy: 'admin',
              cancelReason: input.reason?.trim() || 'Cancelled by administrator',
            }
          : {}),
      },
    });

    await tx.rideStatusHistory.create({
      data: {
        id: generatePrefixedId('RSH'),
        rideId: ride.id,
        fromStatus: ride.status,
        toStatus: dbStatus,
        changedById: input.adminUserId,
        actorRole: 'admin',
        reason: input.reason?.trim() || `Status updated to ${dbStatus} by admin`,
      },
    });
  });

  emitToRide(ride.id, 'ride:status', { rideId: ride.id, status: dbStatus });
  if (ride.customerId) {
    emitToUser(ride.customerId, 'ride:status', { rideId: ride.id, status: dbStatus });
  }
  if (ride.driverId) {
    emitToDriver(ride.driverId, 'ride:status', { rideId: ride.id, status: dbStatus });
  }

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Changed ride status to ${mapDbRideStatusToPortal(dbStatus)}`,
    target: `Ride ${ride.orderCode}`,
  });

  const updated = await prisma.ride.findUniqueOrThrow({ where: { id: ride.id }, include: rideInclude });
  return serializePortalRide(updated);
}

export async function resolveRideDisputeAdmin(input: {
  rideId: string;
  adminUserId: string;
  disputeStatus: 'Open' | 'Resolved';
  reason?: string;
}) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({ where: { id: input.rideId } });
  if (!ride) throw new NotFoundError('Ride not found.');

  await prisma.ride.update({
    where: { id: ride.id },
    data: {
      disputeStatus: input.disputeStatus.toLowerCase(),
      disputeReason: input.reason?.trim() || ride.disputeReason,
    },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Marked ride dispute ${input.disputeStatus}`,
    target: `Ride ${ride.orderCode}`,
    detail: input.reason ?? `Dispute ${input.disputeStatus}`,
  });

  const updated = await prisma.ride.findUniqueOrThrow({ where: { id: ride.id }, include: rideInclude });
  return serializePortalRide(updated);
}

export async function listPortalSafetyTickets() {
  const prisma = getPrisma();
  const [alerts, tickets] = await Promise.all([
    prisma.emergencySosAlert.findMany({
      include: { user: { select: { fullName: true, role: true } } },
      orderBy: { triggeredAt: 'desc' },
      take: 50,
    }),
    prisma.supportTicket.findMany({
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);

  const sosMapped = alerts.map((a) => ({
    id: a.id,
    severity: 'SOS Critical' as const,
    category: 'SOS Triggered on Active Ride',
    reporterName: a.user.fullName,
    reporterRole: a.user.role === 'captain' ? ('Captain' as const) : ('Customer' as const),
    rideId: a.rideId ?? 'N/A',
    description: a.locationLabel || 'Emergency SOS triggered by user.',
    ...(a.assignedTo ? { assignedTo: a.assignedTo } : {}),
    ...(a.resolutionNote ? { resolutionNote: a.resolutionNote } : {}),
    status:
      a.status === 'resolved'
        ? ('Resolved' as const)
        : a.assignedTo
          ? ('Investigating' as const)
          : ('Open' as const),
    createdAt: a.triggeredAt.toISOString(),
  }));

  const ticketMapped = tickets.map((t) => {
    const severity =
      t.category.toLowerCase().includes('safety') || t.topic.toLowerCase().includes('sos')
        ? ('High' as const)
        : ('Medium' as const);
    const status =
      t.status === 'resolved' || t.status === 'closed'
        ? ('Resolved' as const)
        : t.status === 'in_review'
          ? ('Investigating' as const)
          : ('Open' as const);
    return {
      id: t.id,
      ticketCode: t.ticketCode,
      severity,
      category: t.topic || t.category,
      reporterName: t.user.fullName,
      reporterRole: t.roleScope === 'captain' ? ('Captain' as const) : ('Customer' as const),
      rideId: t.rideId ?? t.ticketCode,
      description: t.description,
      ...(t.assignedTo ? { assignedTo: t.assignedTo } : {}),
      ...(t.resolutionNote ? { resolutionNote: t.resolutionNote } : {}),
      status,
      createdAt: t.createdAt.toISOString(),
    };
  });

  return [...sosMapped, ...ticketMapped];
}

export async function assignSafetyTicketAdmin(input: {
  id: string;
  adminUserId: string;
  assignedTo: string;
}) {
  const prisma = getPrisma();
  const alert = await prisma.emergencySosAlert.findUnique({ where: { id: input.id } });
  if (alert) {
    await prisma.emergencySosAlert.update({
      where: { id: alert.id },
      data: { assignedTo: input.assignedTo.trim() },
    });
  } else {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: input.id } });
    if (!ticket) throw new NotFoundError('Safety or support ticket not found.');
    await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        assignedTo: input.assignedTo.trim(),
        status: ticket.status === 'open' ? 'in_review' : ticket.status,
      },
    });
  }

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Assigned ticket to ${input.assignedTo.trim()}`,
    target: input.id,
  });

  return (await listPortalSafetyTickets()).find((t) => t.id === input.id)!;
}

export async function updateSafetyTicketStatusAdmin(input: {
  id: string;
  adminUserId: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  resolutionNote?: string;
}) {
  const prisma = getPrisma();
  const alert = await prisma.emergencySosAlert.findUnique({ where: { id: input.id } });

  if (alert) {
    await prisma.emergencySosAlert.update({
      where: { id: alert.id },
      data: {
        status: input.status === 'Resolved' ? 'resolved' : 'active',
        ...(input.status === 'Resolved' ? { resolvedAt: new Date() } : { resolvedAt: null }),
        ...(input.resolutionNote !== undefined
          ? { resolutionNote: input.resolutionNote.trim() || null }
          : {}),
      },
    });
  } else {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: input.id } });
    if (!ticket) throw new NotFoundError('Safety or support ticket not found.');
    const dbStatus =
      input.status === 'Resolved'
        ? 'resolved'
        : input.status === 'Investigating'
          ? 'in_review'
          : 'open';

    await prisma.$transaction(async (tx) => {
      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status: dbStatus,
          ...(input.resolutionNote !== undefined
            ? { resolutionNote: input.resolutionNote.trim() || null }
            : {}),
        },
      });
      if (input.resolutionNote?.trim()) {
        await tx.supportTicketResponse.create({
          data: {
            id: generatePrefixedId('TR'),
            ticketId: ticket.id,
            senderRole: 'admin',
            message: input.resolutionNote.trim(),
          },
        });
      }
      await tx.notification.create({
        data: {
          id: generatePrefixedId('NTF'),
          userId: ticket.userId,
          roleScope: ticket.roleScope,
          kind: 'account_status',
          title: `Ticket ${ticket.ticketCode} ${input.status}`,
          body:
            input.resolutionNote?.trim() ||
            `Your support ticket status is now ${input.status}.`,
        },
      });
    });
  }

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Marked ticket ${input.status}`,
    target: input.id,
  });

  if (input.id.startsWith('TCK') || !input.id.startsWith('SOS')) {
    const tck = await prisma.supportTicket.findUnique({ where: { id: input.id } });
    if (tck) {
      void pushNotificationsService
        .sendPushToUser({
          userId: tck.userId,
          roleScope: tck.roleScope === 'captain' ? 'captain' : 'customer',
          kind: 'account_status',
          title: `Ticket ${tck.ticketCode} ${input.status}`,
          body:
            input.resolutionNote?.trim() ||
            `Your support ticket status is now ${input.status}.`,
          data: {
            screen: tck.roleScope === 'captain' ? 'RiderNotifications' : 'Notifications',
            ticketId: tck.id,
          },
        })
        .catch(() => {});
    }
  }

  return (await listPortalSafetyTickets()).find((t) => t.id === input.id)!;
}

export async function processAdminPayoutDecision(input: {
  payoutId: string;
  adminUserId: string;
  action: 'complete' | 'fail' | 'reject';
  failureReason?: string;
}) {
  const prisma = getPrisma();
  const payout = await prisma.payoutRequest.findUnique({
    where: { id: input.payoutId },
    include: { driver: true, wallet: true },
  });
  if (!payout) {
    throw new NotFoundError('Payout request not found.');
  }
  if (payout.status !== 'pending' && payout.status !== 'processing') {
    throw new ConflictError(`Payout is already '${payout.status}'.`);
  }

  const amount = d(payout.amountInr);
  const now = new Date();
  const isComplete = input.action === 'complete';
  const nextStatus = isComplete
    ? 'completed'
    : input.action === 'reject'
      ? 'rejected'
      : 'failed';

  const updated = await prisma.$transaction(async (tx) => {
    const nextPending = d(Math.max(0, d(payout.wallet.pendingInr).minus(amount).toNumber()));
    if (isComplete) {
      await tx.wallet.update({
        where: { id: payout.walletId },
        data: {
          pendingInr: nextPending.toFixed(2),
          lifetimeWithdrawnInr: d(payout.wallet.lifetimeWithdrawnInr).plus(amount).toFixed(2),
        },
      });
    } else {
      const before = d(payout.wallet.balanceInr);
      const refunded = before.plus(amount);
      await tx.wallet.update({
        where: { id: payout.walletId },
        data: {
          pendingInr: nextPending.toFixed(2),
          balanceInr: refunded.toFixed(2),
        },
      });
      await tx.walletTransaction.create({
        data: {
          id: generatePrefixedId('WTX'),
          walletId: payout.walletId,
          userId: payout.driver.userId,
          roleScope: 'captain',
          txType: 'credit',
          category: 'refund',
          title: 'Payout Reversal / Refund',
          subtitle: input.failureReason ?? 'Payout settlement held or reversed by admin',
          amountInr: amount.toFixed(2),
          balanceBeforeInr: before.toFixed(2),
          balanceAfterInr: refunded.toFixed(2),
          status: 'completed',
          referenceId: payout.id,
        },
      });
    }

    await tx.walletTransaction.updateMany({
      where: { referenceId: payout.id, category: 'payout', status: 'pending' },
      data: { status: isComplete ? 'completed' : 'failed' },
    });

    const updatedPayout = await tx.payoutRequest.update({
      where: { id: payout.id },
      data: {
        status: nextStatus,
        failureReason: isComplete ? null : input.failureReason ?? 'Held / rejected by admin',
        reviewedById: input.adminUserId,
        settledAt: now,
      },
    });

    await tx.financialLedger.create({
      data: {
        id: generatePrefixedId('LED'),
        driverId: payout.driverId,
        entryType: isComplete ? 'payout_settled' : 'payout_reversed',
        accountBucket: 'payout_clearing',
        direction: isComplete ? 'DEBIT' : 'CREDIT',
        amountInr: amount.toFixed(2),
        referenceId: payout.id,
      },
    });

    await tx.notification.create({
      data: {
        id: generatePrefixedId('NTF'),
        userId: payout.driver.userId,
        roleScope: 'captain',
        kind: 'payment',
        title: isComplete ? 'Payout Completed' : 'Payout Held / Returned to Wallet',
        body: isComplete
          ? `₹${amount.toFixed(2)} settled to ${payout.destination}.`
          : `Payout ₹${amount.toFixed(2)} was returned to your wallet balance.`,
      },
    });

    return updatedPayout;
  });

  emitToDriver(payout.driverId, 'wallet:payout_processed', {
    payoutId: updated.id,
    status: updated.status,
    amountInr: moneyNumber(updated.amountInr),
  });

  void pushNotificationsService
    .sendPushToUser({
      userId: payout.driver.userId,
      roleScope: 'captain',
      kind: 'payment',
      title: isComplete ? 'Payout Completed' : 'Payout Held / Returned to Wallet',
      body: isComplete
        ? `₹${amount.toFixed(2)} settled to ${payout.destination}.`
        : `Payout ₹${amount.toFixed(2)} was returned to your wallet balance.`,
      data: { screen: 'RiderEarnings', payoutId: updated.id },
    })
    .catch(() => {});

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `${isComplete ? 'Released' : 'Held'} Captain payout ₹${amount.toFixed(2)}`,
    target: payout.id,
  });

  return updated;
}

export async function listPortalPaymentsAndPayouts() {
  const prisma = getPrisma();
  const [payoutRows, txRows] = await Promise.all([
    prisma.payoutRequest.findMany({
      include: {
        driver: {
          include: {
            user: { select: { fullName: true } },
            _count: { select: { earnings: true } },
          },
        },
      },
      orderBy: { requestedAt: 'desc' },
      take: 100,
    }),
    prisma.walletTransaction.findMany({
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 150,
    }),
  ]);

  const payouts = payoutRows.map((p) => ({
    id: p.id,
    captainId: p.driverId,
    captainName: p.driver.user.fullName,
    upiId: p.destination,
    amount: moneyNumber(p.amountInr),
    passFixedEarnings: 0,
    penaltyDeduction: 0,
    tripsCount: p.driver._count.earnings,
    status:
      p.status === 'completed'
        ? ('Processed' as const)
        : p.status === 'rejected' || p.status === 'failed'
          ? ('Held' as const)
          : ('Pending' as const),
    requestedAt: p.requestedAt.toISOString(),
  }));

  const transactions = txRows.map((t) => {
    const kind =
      t.category === 'payout'
        ? ('Captain Payout' as const)
        : t.category === 'pass_purchase'
          ? ('Route Pass Purchase' as const)
          : t.category === 'refund'
            ? ('Refund' as const)
            : t.category === 'adjustment' && t.txType === 'debit'
              ? ('Penalty Deduction' as const)
              : t.txType === 'credit'
                ? ('Wallet Credit' as const)
                : ('Customer Ride Payment' as const);

    const status =
      t.category === 'refund'
        ? ('Refunded' as const)
        : t.status === 'pending'
          ? ('Pending' as const)
          : t.status === 'failed'
            ? ('Held' as const)
            : ('Completed' as const);

    return {
      id: t.id,
      kind,
      partyName: t.user.fullName,
      referenceId: t.referenceId ?? t.id,
      amount: moneyNumber(t.amountInr),
      mode: t.category === 'payout' ? ('UPI' as const) : ('Ultra Wallet' as const),
      status,
      ...(t.subtitle ? { refundReason: t.subtitle } : {}),
      timestamp: t.createdAt.toISOString(),
    };
  });

  return { payouts, transactions };
}

export async function recordDriverPenaltyAdmin(input: {
  adminUserId: string;
  driverId?: string;
  captainName?: string;
  amount: number;
  reason: string;
}) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new BadRequestError('Penalty amount must be positive.');
  }

  const prisma = getPrisma();
  const driver = input.driverId
    ? await prisma.driver.findUnique({ where: { id: input.driverId }, include: { user: true } })
    : await prisma.driver.findFirst({
        where: input.captainName
          ? { user: { fullName: { contains: input.captainName.trim(), mode: 'insensitive' } } }
          : {},
        include: { user: true },
      });

  if (!driver) throw new NotFoundError('Target Captain not found.');

  const amt = d(input.amount);
  const { adjustment, walletTx } = await prisma.$transaction(async (tx) => {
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
    const after = d(Math.max(0, before.minus(amt).toNumber()));
    await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceInr: after.toFixed(2) },
    });

    const adj = await tx.financialAdjustment.create({
      data: {
        id: generatePrefixedId('ADJ'),
        driverId: driver.id,
        amountInr: amt.toFixed(2),
        direction: 'debit',
        reason: input.reason.trim(),
        createdByAdminId: input.adminUserId,
      },
    });

    const wtx = await tx.walletTransaction.create({
      data: {
        id: generatePrefixedId('WTX'),
        walletId: wallet.id,
        userId: driver.userId,
        roleScope: 'captain',
        txType: 'debit',
        category: 'adjustment',
        title: 'Operational Penalty Deduction',
        subtitle: input.reason.trim(),
        amountInr: amt.toFixed(2),
        balanceBeforeInr: before.toFixed(2),
        balanceAfterInr: after.toFixed(2),
        status: 'completed',
        referenceId: adj.id,
      },
    });

    await tx.financialLedger.create({
      data: {
        id: generatePrefixedId('LED'),
        driverId: driver.id,
        entryType: 'penalty_deduction',
        accountBucket: 'driver_wallet',
        direction: 'DEBIT',
        amountInr: amt.toFixed(2),
        referenceId: adj.id,
        notes: input.reason.trim(),
      },
    });

    await tx.notification.create({
      data: {
        id: generatePrefixedId('NTF'),
        userId: driver.userId,
        roleScope: 'captain',
        kind: 'payment',
        title: `Penalty Recorded: ₹${amt.toFixed(2)}`,
        body: input.reason.trim(),
      },
    });

    return { adjustment: adj, walletTx: wtx };
  });

  emitToDriver(driver.id, 'wallet:penalty_recorded', {
    amountInr: moneyNumber(amt),
    reason: input.reason.trim(),
  });

  void pushNotificationsService
    .sendPushToUser({
      userId: driver.userId,
      roleScope: 'captain',
      kind: 'payment',
      title: `Penalty Recorded: ₹${amt.toFixed(2)}`,
      body: input.reason.trim(),
      data: { screen: 'RiderEarnings', adjustmentId: adjustment.id },
    })
    .catch(() => {});

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Recorded ₹${amt.toFixed(2)} penalty`,
    target: driver.user.fullName,
    detail: input.reason.trim(),
  });

  return {
    adjustmentId: adjustment.id,
    transaction: {
      id: walletTx.id,
      kind: 'Penalty Deduction' as const,
      partyName: driver.user.fullName,
      referenceId: adjustment.id,
      amount: moneyNumber(amt),
      mode: 'Ultra Wallet' as const,
      status: 'Completed' as const,
      refundReason: input.reason.trim(),
      timestamp: walletTx.createdAt.toISOString(),
    },
  };
}

export async function resolvePaymentDisputeAdmin(input: {
  adminUserId: string;
  transactionId?: string;
  customerId?: string;
  amount?: number;
  note: string;
}) {
  const prisma = getPrisma();
  let targetUserId = input.customerId;
  let refundAmount = input.amount ?? 0;

  if (input.transactionId) {
    const existingTx = await prisma.walletTransaction.findUnique({
      where: { id: input.transactionId },
    });
    if (existingTx) {
      targetUserId = targetUserId ?? existingTx.userId;
      if (refundAmount <= 0) refundAmount = moneyNumber(existingTx.amountInr);
    }
  }

  let createdRefundTx = null;
  if (targetUserId && refundAmount > 0) {
    const amt = d(refundAmount);
    const user = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (user) {
      createdRefundTx = await prisma.$transaction(async (tx) => {
        const wallet = await tx.wallet.upsert({
          where: {
            userId_accountScope: {
              userId: user.id,
              accountScope: user.role === 'captain' ? 'captain' : 'customer',
            },
          },
          update: {},
          create: {
            id: generatePrefixedId('WLT'),
            userId: user.id,
            accountScope: user.role === 'captain' ? 'captain' : 'customer',
            balanceInr: '0.00',
          },
        });
        const before = d(wallet.balanceInr);
        const after = before.plus(amt);
        await tx.wallet.update({
          where: { id: wallet.id },
          data: { balanceInr: after.toFixed(2) },
        });
        return tx.walletTransaction.create({
          data: {
            id: generatePrefixedId('WTX'),
            walletId: wallet.id,
            userId: user.id,
            roleScope: user.role === 'captain' ? 'captain' : 'customer',
            txType: 'credit',
            category: 'refund',
            title: 'Dispute Resolution Refund',
            subtitle: input.note.trim(),
            amountInr: amt.toFixed(2),
            balanceBeforeInr: before.toFixed(2),
            balanceAfterInr: after.toFixed(2),
            status: 'completed',
            referenceId: input.transactionId ?? null,
          },
        });
      });
    }
  }

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: 'Resolved payment dispute with refund',
    target: input.transactionId ?? input.customerId ?? 'Payment Ledger',
    detail: input.note.trim(),
  });

  return { resolved: true, refundTransaction: createdRefundTx };
}

export async function listPortalFaresAndPromos() {
  const prisma = getPrisma();
  const [configs, promos, promoRideCounts] = await Promise.all([
    prisma.pricingConfig.findMany({ orderBy: { vehicleCategory: 'asc' } }),
    prisma.promoCode.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.ride.groupBy({
      by: ['promoCode'],
      where: { promoCode: { not: null } },
      _count: { _all: true },
    }),
  ]);

  const usesMap = new Map<string, number>();
  for (const r of promoRideCounts) {
    if (r.promoCode) usesMap.set(r.promoCode.toUpperCase(), r._count._all);
  }

  const rateCards = configs.map((c) => {
    const fallback =
      VEHICLE_PRICING_CATALOG[c.vehicleCategory as keyof typeof VEHICLE_PRICING_CATALOG];
    return {
      id: c.id,
      vehicleCategory: c.vehicleCategory,
      vehicleType: mapVehicleCategoryToPortal(c.vehicleCategory),
      zone: c.cityCode || 'Hyderabad',
      baseFare: moneyNumber(c.baseFareInr),
      perKmRate: moneyNumber(c.perKmRateInr),
      perMinRate: moneyNumber(c.perMinuteRateInr),
      waitingChargePerMin: moneyNumber(c.waitingChargePerMinInr),
      minFare: moneyNumber(c.minimumFareInr),
      surgeMultiplier: Number(c.surgeMultiplierMax),
      peakWindow: `${c.nightWindowStart}–${c.nightWindowEnd}`,
      passDiscountPct: fallback ? 20 : 15,
    };
  });

  const mappedPromos = promos.map((p) => ({
    id: p.code,
    code: p.code,
    title: p.title,
    discountAmount: moneyNumber(p.maxDiscountInr),
    discountPercent: p.discountPercent,
    minFare: moneyNumber(p.minFareInr),
    active: p.isActive,
    usesCount: usesMap.get(p.code.toUpperCase()) ?? 0,
  }));

  return { rateCards, promos: mappedPromos };
}

export async function updatePortalRateCardAdmin(input: {
  vehicleKey: string;
  adminUserId: string;
  zone?: string;
  baseFare?: number;
  perKmRate?: number;
  perMinRate?: number;
  waitingChargePerMin?: number;
  minFare?: number;
  surgeMultiplier?: number;
}) {
  const prisma = getPrisma();
  const dbCategory = mapPortalVehicleToDb(input.vehicleKey);
  const existing = await prisma.pricingConfig.findUnique({
    where: { vehicleCategory: dbCategory },
  });
  if (!existing) {
    throw new NotFoundError(`Pricing configuration not found for ${input.vehicleKey}.`);
  }

  await prisma.pricingConfig.update({
    where: { id: existing.id },
    data: {
      ...(input.zone ? { cityCode: input.zone.trim().slice(0, 24) } : {}),
      ...(input.baseFare !== undefined ? { baseFareInr: input.baseFare.toFixed(2) } : {}),
      ...(input.perKmRate !== undefined ? { perKmRateInr: input.perKmRate.toFixed(2) } : {}),
      ...(input.perMinRate !== undefined ? { perMinuteRateInr: input.perMinRate.toFixed(2) } : {}),
      ...(input.waitingChargePerMin !== undefined
        ? { waitingChargePerMinInr: input.waitingChargePerMin.toFixed(2) }
        : {}),
      ...(input.minFare !== undefined ? { minimumFareInr: input.minFare.toFixed(2) } : {}),
      ...(input.surgeMultiplier !== undefined
        ? { surgeMultiplierMax: input.surgeMultiplier.toFixed(2) }
        : {}),
      updatedByAdminId: input.adminUserId,
    },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: 'Updated rate card',
    target: mapVehicleCategoryToPortal(dbCategory),
  });

  const { rateCards } = await listPortalFaresAndPromos();
  return rateCards.find((r) => r.vehicleCategory === dbCategory)!;
}

export async function createPromoCodeAdmin(input: {
  adminUserId: string;
  code: string;
  title?: string;
  discountAmount: number;
  discountPercent?: number;
  minFare?: number;
}) {
  const prisma = getPrisma();
  const cleanCode = input.code.trim().toUpperCase();
  const existing = await prisma.promoCode.findUnique({ where: { code: cleanCode } });
  if (existing) {
    throw new ConflictError(`Promo code ${cleanCode} already exists.`);
  }

  await prisma.promoCode.create({
    data: {
      code: cleanCode,
      title: input.title?.trim() || `${cleanCode} Offer`,
      discountPercent: input.discountPercent ?? 25,
      maxDiscountInr: input.discountAmount.toFixed(2),
      minFareInr: (input.minFare ?? 40).toFixed(2),
      isActive: true,
    },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Created promo code ₹${input.discountAmount} off`,
    target: cleanCode,
  });

  const { promos } = await listPortalFaresAndPromos();
  return promos.find((p) => p.code === cleanCode)!;
}

export async function togglePromoCodeAdmin(input: {
  code: string;
  adminUserId: string;
  active?: boolean;
}) {
  const prisma = getPrisma();
  const cleanCode = input.code.trim().toUpperCase();
  const existing = await prisma.promoCode.findUnique({ where: { code: cleanCode } });
  if (!existing) {
    throw new NotFoundError('Promo code not found.');
  }

  const nextActive = input.active !== undefined ? input.active : !existing.isActive;
  await prisma.promoCode.update({
    where: { code: cleanCode },
    data: { isActive: nextActive },
  });

  const actor = await resolveAdminActor(input.adminUserId);
  await recordAdminAudit({
    ...actor,
    action: nextActive ? 'Activated promo code' : 'Paused promo code',
    target: cleanCode,
  });

  const { promos } = await listPortalFaresAndPromos();
  return promos.find((p) => p.code === cleanCode)!;
}
