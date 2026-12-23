import { SUPPORTED_LANGUAGES } from '../../config/catalog.js';
import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';

export async function recalculateProfileCompletion(driverId: string): Promise<number> {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({
    where: { id: driverId },
    include: { user: true, documents: true, vehicles: true, services: true },
  });
  if (!driver) return 0;

  let pct = 20;
  if (driver.user.isPhoneVerified) pct += 15;
  if (driver.user.avatarUrl) pct += 10;
  if (driver.dob && driver.city && driver.emergencyContact && driver.addressLine) pct += 15;
  if (driver.documents.some((d) => d.documentType === 'driving_license')) pct += 15;
  if (driver.documents.some((d) => d.documentType === 'identity_aadhaar_pan')) pct += 10;
  if (driver.vehicles.length > 0) pct += 15;

  const finalPct = Math.min(100, pct);
  await prisma.driver.update({
    where: { id: driverId },
    data: { profileCompletionPct: finalPct },
  });
  return finalPct;
}

export async function getDriverProfile(userId: string) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({
    where: { userId },
    include: {
      user: true,
      documents: { orderBy: { createdAt: 'desc' } },
      vehicles: { include: { vehicle: true } },
      services: { orderBy: { serviceCode: 'asc' } },
      payoutAccounts: true,
    },
  });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  return {
    id: driver.id,
    userId: driver.userId,
    captainCode: driver.captainCode,
    captainId: driver.captainCode,
    fullName: driver.user.fullName,
    firstName: driver.user.firstName,
    lastName: driver.user.lastName,
    email: driver.user.email,
    phone: driver.user.phone,
    avatarUrl: driver.user.avatarUrl,
    isPhoneVerified: driver.user.isPhoneVerified,
    isEmailVerified: driver.user.isEmailVerified,
    dob: driver.dob,
    gender: driver.gender,
    languagesSpoken: driver.languagesSpoken,
    emergencyContact: driver.emergencyContact,
    bloodGroup: driver.bloodGroup,
    addressLine: driver.addressLine,
    city: driver.city,
    state: driver.state,
    postalCode: driver.postalCode,
    accountStatus: driver.accountStatus,
    rejectionReason: driver.rejectionReason,
    availabilityStatus: driver.availabilityStatus,
    isOnline: driver.isOnline,
    activeZoneId: driver.activeZoneId,
    activeZoneName: driver.activeZoneName,
    autoAcceptRides: driver.autoAcceptRides,
    appLanguage: driver.appLanguage,
    notificationLanguage: driver.notificationLanguage,
    profileCompletionPct: driver.profileCompletionPct,
    rating: Number(driver.ratingAvg),
    totalTrips: driver.totalTrips,
    acceptanceRate: Number(driver.acceptanceRate),
    completionRate: Number(driver.completionRate),
    cancellationRate: Number(driver.cancellationRate),
    documents: driver.documents,
    vehicles: driver.vehicles.map((dv) => ({ ...dv.vehicle, isPrimary: dv.isPrimary })),
    services: driver.services,
    payoutAccounts: driver.payoutAccounts,
    supportedLanguages: SUPPORTED_LANGUAGES,
  };
}

export async function updateDriverProfile(
  userId: string,
  input: {
    fullName?: string;
    phone?: string;
    email?: string;
    gender?: string;
    dob?: string;
    languagesSpoken?: string;
    emergencyContact?: string;
    bloodGroup?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    autoAcceptRides?: boolean;
  }
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  await prisma.$transaction(async (tx) => {
    if (input.fullName || input.phone || input.email) {
      const parts = input.fullName?.trim().split(/\s+/);
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(input.fullName
            ? {
                fullName: input.fullName,
                firstName: parts?.[0],
                lastName: parts?.slice(1).join(' ') || null,
              }
            : {}),
          ...(input.phone ? { phone: input.phone } : {}),
          ...(input.email ? { email: input.email.toLowerCase() } : {}),
        },
      });
    }

    await tx.driver.update({
      where: { id: driver.id },
      data: {
        ...(input.gender !== undefined ? { gender: input.gender } : {}),
        ...(input.dob !== undefined ? { dob: input.dob } : {}),
        ...(input.languagesSpoken !== undefined
          ? { languagesSpoken: input.languagesSpoken }
          : {}),
        ...(input.emergencyContact !== undefined
          ? { emergencyContact: input.emergencyContact }
          : {}),
        ...(input.bloodGroup !== undefined ? { bloodGroup: input.bloodGroup } : {}),
        ...(input.addressLine !== undefined ? { addressLine: input.addressLine } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
        ...(input.autoAcceptRides !== undefined
          ? { autoAcceptRides: Boolean(input.autoAcceptRides) }
          : {}),
      },
    });
  });

  await recalculateProfileCompletion(driver.id);
  return getDriverProfile(userId);
}

export async function uploadDriverPhoto(
  userId: string,
  file: Express.Multer.File
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const stored = await storageService.saveBuffer({
    folder: `avatars/${driver.id}`,
    originalName: file.originalname,
    mimeType: file.mimetype,
    buffer: file.buffer,
  });

  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: stored.publicUrl },
  });

  const completion = await recalculateProfileCompletion(driver.id);
  return {
    avatarUrl: stored.publicUrl,
    profileCompletionPct: completion,
  };
}

export async function getDriverIdCard(userId: string) {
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
  const primaryVehicle = driver.vehicles[0]?.vehicle ?? null;
  const qrPayload = JSON.stringify({
    captainCode: driver.captainCode,
    driverId: driver.id,
    name: driver.user.fullName,
    status: driver.accountStatus,
    vehiclePlate: primaryVehicle?.registrationNumber ?? null,
  });

  return {
    captainCode: driver.captainCode,
    driverId: driver.id,
    fullName: driver.user.fullName,
    phone: driver.user.phone,
    avatarUrl: driver.user.avatarUrl,
    accountStatus: driver.accountStatus,
    bloodGroup: driver.bloodGroup ?? 'O+',
    city: driver.city ?? 'Hyderabad',
    rating: Number(driver.ratingAvg),
    totalTrips: driver.totalTrips,
    vehicle: primaryVehicle
      ? {
          registrationNumber: primaryVehicle.registrationNumber,
          brand: primaryVehicle.brand,
          model: primaryVehicle.model,
          category: primaryVehicle.vehicleCategory,
        }
      : null,
    qrPayload,
    validSinceIso: driver.createdAt.toISOString(),
  };
}

export async function updateDriverSettings(
  userId: string,
  input: {
    autoAcceptRides?: boolean;
    appLanguage?: string;
    notificationLanguage?: string;
  }
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const updated = await prisma.driver.update({
    where: { id: driver.id },
    data: {
      ...(input.autoAcceptRides !== undefined
        ? { autoAcceptRides: input.autoAcceptRides }
        : {}),
      ...(input.appLanguage !== undefined ? { appLanguage: input.appLanguage } : {}),
      ...(input.notificationLanguage !== undefined
        ? { notificationLanguage: input.notificationLanguage }
        : {}),
    },
  });

  return {
    autoAcceptRides: updated.autoAcceptRides,
    appLanguage: updated.appLanguage,
    notificationLanguage: updated.notificationLanguage,
  };
}
