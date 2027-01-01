import type { Prisma } from '@prisma/client';
import { getPrisma } from '../../db/prisma.js';
import { emitToDriver } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { moneyNumber } from '../../utils/decimal.js';
import { NotFoundError } from '../../utils/errors.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';
import { mapVehicleCategoryToPortal, type PortalVehicleType } from './adminShared.js';

export type PortalKycStatus = 'Pending' | 'Approved' | 'Rejected' | 'Suspended';
export type { PortalVehicleType };

export type DriverAccountStatusTarget =
  | 'verified'
  | 'action_required'
  | 'rejected'
  | 'suspended'
  | 'pending_verification';

const PORTAL_KYC_TO_ACCOUNT_STATUS: Record<string, DriverAccountStatusTarget> = {
  approved: 'verified',
  verified: 'verified',
  rejected: 'rejected',
  action_required: 'action_required',
  pending: 'pending_verification',
  pending_verification: 'pending_verification',
  suspended: 'suspended',
};

export function resolvePortalKycStatusToDb(rawStatus: string): DriverAccountStatusTarget {
  return PORTAL_KYC_TO_ACCOUNT_STATUS[rawStatus.trim().toLowerCase()] ?? 'pending_verification';
}

function mapDbAccountStatusToPortal(status: string): PortalKycStatus {
  switch (status) {
    case 'verified':
      return 'Approved';
    case 'rejected':
    case 'action_required':
      return 'Rejected';
    case 'suspended':
      return 'Suspended';
    default:
      return 'Pending';
  }
}

const adminCaptainInclude = {
  user: {
    select: {
      fullName: true,
      email: true,
      phone: true,
      avatarUrl: true,
      wallets: {
        where: { accountScope: 'captain' },
        select: { balanceInr: true },
        take: 1,
      },
    },
  },
  documents: {
    orderBy: { createdAt: 'desc' as const },
  },
  vehicles: {
    include: { vehicle: true },
    orderBy: { assignedAt: 'desc' as const },
  },
  driverPasses: {
    where: { assignmentStatus: { in: ['accepted', 'active'] } },
    include: {
      pass: {
        select: {
          customerName: true,
          routeDetails: {
            select: { routeName: true, pickupStop: true, dropStop: true },
          },
        },
      },
    },
    take: 1,
  },
} satisfies Prisma.DriverInclude;

type AdminCaptainRow = Prisma.DriverGetPayload<{ include: typeof adminCaptainInclude }>;

function serializeAdminCaptainRecord(driver: AdminCaptainRow, todayEarnings: number) {
  const primaryVehicle =
    driver.vehicles.find((dv) => dv.isPrimary)?.vehicle ?? driver.vehicles[0]?.vehicle ?? null;
  const profilePhotoDoc = driver.documents.find((d) => d.documentType === 'profile_photo');
  const hasDoc = (docType: string) =>
    driver.documents.some((d) => d.documentType === docType && d.status !== 'rejected');

  const activePass = driver.driverPasses[0]?.pass;
  const routeDetail = activePass?.routeDetails;
  const fixedPassRoute = routeDetail
    ? routeDetail.routeName || `${routeDetail.pickupStop} -> ${routeDetail.dropStop}`
    : undefined;

  const onlineStatus =
    driver.availabilityStatus === 'busy'
      ? 'On Trip'
      : driver.isOnline || driver.availabilityStatus === 'online'
        ? 'Online'
        : 'Offline';

  const kycStatus = mapDbAccountStatusToPortal(driver.accountStatus);
  const hasPreviouslyVerified =
    driver.documents.some((d) => d.status === 'verified') ||
    driver.vehicles.some((dv) => dv.vehicle.approvalStatus === 'verified');

  return {
    id: driver.id,
    captainCode: driver.captainCode,
    name: driver.user.fullName,
    phone: driver.user.phone ?? '',
    email: driver.user.email ?? '',
    avatarUrl: driver.user.avatarUrl ?? profilePhotoDoc?.frontFileUrl ?? null,
    vehicleType: mapVehicleCategoryToPortal(primaryVehicle?.vehicleCategory),
    vehicleNumber: primaryVehicle?.registrationNumber ?? 'Not Registered',
    model: primaryVehicle
      ? `${primaryVehicle.brand} ${primaryVehicle.model}`.trim()
      : 'Not Registered',
    rating: Number(driver.ratingAvg),
    onlineStatus,
    kycStatus,
    previousKycStatus: hasPreviouslyVerified ? 'Approved' : 'Pending',
    rejectionReason: driver.rejectionReason ?? null,
    todayEarnings,
    walletBalance: moneyNumber(driver.user.wallets[0]?.balanceInr ?? 0),
    zone: driver.activeZoneName || driver.city || 'Madhapur Hub',
    driverPassActive: driver.driverPasses.length > 0,
    ...(fixedPassRoute ? { fixedPassRoute } : {}),
    ...(activePass?.customerName ? { fixedPassCustomer: activePass.customerName } : {}),
    documents: {
      aadhaar: hasDoc('identity_aadhaar_pan'),
      drivingLicense: hasDoc('driving_license'),
      profilePhoto: Boolean(driver.user.avatarUrl) || hasDoc('profile_photo'),
      selfieWithId: hasDoc('profile_photo'),
      rcValid: hasDoc('vehicle_rc') || Boolean(primaryVehicle?.rcDocumentUrl),
      insuranceValid: hasDoc('vehicle_insurance') || Boolean(primaryVehicle?.insuranceDocUrl),
    },
    documentFiles: driver.documents.map((doc) => ({
      id: doc.id,
      documentType: doc.documentType,
      documentNumber: doc.documentNumber,
      frontFileUrl: doc.frontFileUrl,
      backFileUrl: doc.backFileUrl,
      status: doc.status,
      rejectionReason: doc.rejectionReason,
      expiryDate: doc.expiryDate ? doc.expiryDate.toISOString() : null,
      createdAt: doc.createdAt.toISOString(),
    })),
    vehiclePhotos: {
      frontImageUrl: primaryVehicle?.frontImageUrl ?? null,
      sideImageUrl: primaryVehicle?.sideImageUrl ?? null,
      rearImageUrl: primaryVehicle?.rearImageUrl ?? null,
    },
    profileCompletionPct: driver.profileCompletionPct,
    createdAt: driver.createdAt.toISOString(),
  };
}

async function getTodayEarningsMap(driverIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (driverIds.length === 0) return map;

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const grouped = await getPrisma().driverEarning.groupBy({
    by: ['driverId'],
    where: {
      driverId: { in: driverIds },
      earnedAt: { gte: startOfDay },
    },
    _sum: { netEarningInr: true },
  });

  for (const row of grouped) {
    map.set(row.driverId, moneyNumber(row._sum.netEarningInr ?? 0));
  }
  return map;
}

export async function listPortalRiders() {
  const drivers = await getPrisma().driver.findMany({
    include: adminCaptainInclude,
    orderBy: { createdAt: 'desc' },
  });
  const earningsMap = await getTodayEarningsMap(drivers.map((d) => d.id));
  return drivers.map((driver) =>
    serializeAdminCaptainRecord(driver, earningsMap.get(driver.id) ?? 0)
  );
}

export async function applyDriverVerificationDecision(input: {
  driverId: string;
  adminUserId: string;
  targetStatus: DriverAccountStatusTarget;
  rejectionReason?: string;
}) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({
    where: { id: input.driverId },
    include: {
      vehicles: { include: { vehicle: true } },
      documents: true,
    },
  });
  if (!driver) {
    throw new NotFoundError('Driver not found.');
  }

  const nextReason =
    input.targetStatus === 'verified' || input.targetStatus === 'pending_verification'
      ? null
      : input.rejectionReason?.trim() || null;

  const shouldForceOffline =
    input.targetStatus === 'suspended' ||
    input.targetStatus === 'rejected' ||
    input.targetStatus === 'action_required';

  const updated = await prisma.$transaction(async (tx) => {
    const drv = await tx.driver.update({
      where: { id: driver.id },
      data: {
        accountStatus: input.targetStatus,
        rejectionReason: nextReason,
        ...(shouldForceOffline ? { isOnline: false, availabilityStatus: 'offline' } : {}),
      },
    });

    if (input.targetStatus === 'verified') {
      await tx.driverDocument.updateMany({
        where: { driverId: driver.id, status: 'pending_review' },
        data: {
          status: 'verified',
          rejectionReason: null,
          reviewedByUserId: input.adminUserId,
          reviewedAt: new Date(),
        },
      });

      const pendingVehicleIds = driver.vehicles
        .filter((dv) => dv.vehicle.approvalStatus === 'pending_review')
        .map((dv) => dv.vehicleId);
      if (pendingVehicleIds.length > 0) {
        await tx.vehicle.updateMany({
          where: { id: { in: pendingVehicleIds } },
          data: {
            approvalStatus: 'verified',
            rejectionReason: null,
          },
        });
      }
    }

    const notificationTitle =
      input.targetStatus === 'verified'
        ? 'Account Approved'
        : input.targetStatus === 'suspended'
          ? 'Account Suspended'
          : input.targetStatus === 'pending_verification'
            ? 'Verification Under Review'
            : `Account Status: ${input.targetStatus.toUpperCase()}`;

    const notificationBody =
      input.targetStatus === 'verified'
        ? 'Your KYC is approved! You can now go online and accept rides.'
        : input.targetStatus === 'pending_verification'
          ? 'Your Captain profile has been moved back to pending review.'
          : nextReason ?? `Your account status changed to ${input.targetStatus}.`;

    await tx.notification.create({
      data: {
        id: generatePrefixedId('NTF'),
        userId: driver.userId,
        roleScope: 'captain',
        kind: 'account_status',
        title: notificationTitle,
        body: notificationBody,
      },
    });

    return drv;
  });

  emitToDriver(driver.id, 'driver:account_status', {
    accountStatus: updated.accountStatus,
    rejectionReason: updated.rejectionReason,
  });

  const kycTitle =
    input.targetStatus === 'verified'
      ? 'Account Approved'
      : input.targetStatus === 'suspended'
        ? 'Account Suspended'
        : input.targetStatus === 'pending_verification'
          ? 'Verification Under Review'
          : `Account Status: ${input.targetStatus.toUpperCase()}`;
  const kycBody =
    input.targetStatus === 'verified'
      ? 'Your KYC is approved! You can now go online and accept rides.'
      : input.targetStatus === 'pending_verification'
        ? 'Your Captain profile has been moved back to pending review.'
        : nextReason ?? `Your account status changed to ${input.targetStatus}.`;

  void pushNotificationsService
    .sendPushToUser({
      userId: driver.userId,
      roleScope: 'captain',
      kind: 'account_status',
      title: kycTitle,
      body: kycBody,
      data: {
        screen: 'RiderDocuments',
        accountStatus: updated.accountStatus,
      },
      bypassPrefs: true,
    })
    .catch(() => {});

  const hydrated = await prisma.driver.findUniqueOrThrow({
    where: { id: driver.id },
    include: adminCaptainInclude,
  });
  const earningsMap = await getTodayEarningsMap([driver.id]);

  return {
    driver: updated,
    portalRider: serializeAdminCaptainRecord(hydrated, earningsMap.get(driver.id) ?? 0),
  };
}

export async function unsuspendPortalRider(driverId: string, adminUserId: string) {
  const driver = await getPrisma().driver.findUnique({
    where: { id: driverId },
    include: {
      documents: true,
      vehicles: { include: { vehicle: true } },
    },
  });
  if (!driver) {
    throw new NotFoundError('Driver not found.');
  }

  const wasPreviouslyApproved =
    driver.documents.some((d) => d.status === 'verified') ||
    driver.vehicles.some((dv) => dv.vehicle.approvalStatus === 'verified');

  return applyDriverVerificationDecision({
    driverId,
    adminUserId,
    targetStatus: wasPreviouslyApproved ? 'verified' : 'pending_verification',
  });
}

export async function listAdminPortalNotifications(adminUserId: string) {
  const rows = await getPrisma().notification.findMany({
    where: { userId: adminUserId, roleScope: 'admin' },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return rows.map((n) => {
    const meta = (n.metadata && typeof n.metadata === 'object' ? n.metadata : {}) as Record<
      string,
      unknown
    >;
    const targetEntityId =
      typeof meta.targetEntityId === 'string'
        ? meta.targetEntityId
        : typeof meta.driverId === 'string'
          ? meta.driverId
          : undefined;
    const category =
      typeof meta.category === 'string'
        ? meta.category
        : n.kind === 'rider_registration'
          ? 'rider_registration'
          : 'system';

    return {
      id: n.id,
      dedupeKey:
        typeof meta.dedupeKey === 'string'
          ? meta.dedupeKey
          : `${n.kind}_${targetEntityId ?? n.id}`,
      category,
      title: n.title,
      message: n.body,
      targetRoute: typeof meta.targetRoute === 'string' ? meta.targetRoute : '/captains',
      ...(targetEntityId ? { targetEntityId } : {}),
      severity: typeof meta.severity === 'string' ? meta.severity : 'info',
      read: n.isRead,
      createdAt: n.createdAt.toISOString(),
      timestampMs: n.createdAt.getTime(),
      source: 'api' as const,
    };
  });
}
