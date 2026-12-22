import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';

export function computeProfileCompletionPct(driver: {
  emergencyContact?: string | null;
  dob?: string | null;
  addressLine?: string | null;
  documents: { verificationStatus: string }[];
  driverVehicles: { isActive: boolean }[];
}): number {
  let score = 35;
  if (driver.dob) score += 10;
  if (driver.emergencyContact) score += 10;
  if (driver.addressLine) score += 5;
  if (driver.documents.length >= 5) score += 25;
  else score += driver.documents.length * 4;
  if (driver.driverVehicles.some((v) => v.isActive)) score += 15;
  return Math.min(100, score);
}

export const profileService = {
  async getProfile(driverId: string) {
    const driver = await getPrisma().driver.findUnique({
      where: { userId: driverId },
      include: {
        user: true,
        documents: true,
        driverVehicles: { where: { isActive: true }, include: { vehicle: true } },
        services: true,
        wallet: true,
      },
    });
    if (!driver) throw new NotFoundError('Driver profile not found.');

    const completionPct = computeProfileCompletionPct(driver);

    return {
      userId: driver.userId,
      fullName: driver.user.fullName,
      firstName: driver.user.firstName,
      lastName: driver.user.lastName,
      phone: driver.user.phone,
      email: driver.user.email,
      avatarUrl: driver.user.avatarUrl,
      gender: driver.gender ?? 'Male',
      dob: driver.dob,
      languagesSpoken: driver.languagesSpoken,
      emergencyContact: driver.emergencyContact,
      bloodGroup: driver.bloodGroup,
      validUpto: driver.validUpto,
      addressLine: driver.addressLine,
      city: driver.city,
      state: driver.state,
      postalCode: driver.postalCode,
      captainId: driver.captainCode,
      applicationId: driver.applicationId,
      accountStatus: driver.accountStatus,
      availabilityStatus: driver.availabilityStatus,
      rating: Number(driver.ratingAvg),
      ordersCount: driver.totalTrips,
      totalDistanceKm: Number(driver.totalDistanceKm),
      autoAcceptRides: driver.autoAcceptRides,
      appLanguage: driver.appLanguage,
      notificationLanguage: driver.notificationLanguage,
      profileCompletionPct: completionPct,
      referralCode: driver.referralCode,
      walletBalanceInr: driver.wallet ? Number(driver.wallet.balanceInr) : 0,
      vehicle: driver.driverVehicles[0]?.vehicle ?? null,
      documents: driver.documents,
      services: driver.services,
    };
  },

  async updateProfile(driverId: string, patch: Record<string, unknown>) {
    const existing = await getPrisma().driver.findUnique({
      where: { userId: driverId },
      include: { user: true },
    });
    if (!existing) throw new NotFoundError('Driver profile not found.');

    await getPrisma().$transaction(async (tx) => {
      if (patch.fullName !== undefined || patch.phone !== undefined || patch.email !== undefined) {
        await tx.user.update({
          where: { id: driverId },
          data: {
            ...(patch.fullName !== undefined ? { fullName: String(patch.fullName) } : {}),
            ...(patch.phone !== undefined ? { phone: String(patch.phone).replace(/[\s-]/g, '') } : {}),
            ...(patch.email !== undefined ? { email: String(patch.email).toLowerCase() } : {}),
          },
        });
      }

      await tx.driver.update({
        where: { userId: driverId },
        data: {
          ...(patch.gender !== undefined ? { gender: String(patch.gender) } : {}),
          ...(patch.dob !== undefined ? { dob: String(patch.dob) } : {}),
          ...(patch.languagesSpoken !== undefined ? { languagesSpoken: String(patch.languagesSpoken) } : {}),
          ...(patch.emergencyContact !== undefined ? { emergencyContact: String(patch.emergencyContact) } : {}),
          ...(patch.bloodGroup !== undefined ? { bloodGroup: String(patch.bloodGroup) } : {}),
          ...(patch.addressLine !== undefined ? { addressLine: String(patch.addressLine) } : {}),
          ...(patch.city !== undefined ? { city: String(patch.city) } : {}),
          ...(patch.state !== undefined ? { state: String(patch.state) } : {}),
          ...(patch.postalCode !== undefined ? { postalCode: String(patch.postalCode) } : {}),
          ...(patch.autoAcceptRides !== undefined
            ? { autoAcceptRides: Boolean(patch.autoAcceptRides) }
            : {}),
        },
      });
    });

    return this.getProfile(driverId);
  },

  async uploadProfilePhoto(driverId: string, file: Express.Multer.File) {
    const stored = await storageService.saveUploadedFile(file, `drivers/${driverId}/avatar`);
    await getPrisma().user.update({
      where: { id: driverId },
      data: { avatarUrl: stored.url },
    });
    return { avatarUrl: stored.url, fileName: stored.fileName };
  },

  async getIdCard(driverId: string) {
    const driver = await getPrisma().driver.findUnique({
      where: { userId: driverId },
      include: {
        user: true,
        driverVehicles: { where: { isActive: true }, include: { vehicle: true } },
      },
    });
    if (!driver) throw new NotFoundError('Driver profile not found.');

    const vehicle = driver.driverVehicles[0]?.vehicle;
    return {
      captainId: driver.captainCode,
      fullName: driver.user.fullName,
      phone: driver.user.phone,
      avatarUrl: driver.user.avatarUrl,
      accountStatus: driver.accountStatus,
      rating: Number(driver.ratingAvg),
      ordersCount: driver.totalTrips,
      bloodGroup: driver.bloodGroup ?? 'O+ve',
      validUpto: driver.validUpto ?? '31 DEC 2026',
      vehicleNumber: vehicle?.plateNumber ?? 'Pending Vehicle',
      vehicleLabel: vehicle ? `${vehicle.make} ${vehicle.model}` : 'Pending Vehicle',
      operatingZone: vehicle?.operatingZone ?? driver.operatingZone,
      qrVerificationPayload: `ULTRA_RAPIDO_CAPTAIN:${driver.captainCode}:${driver.userId}`,
    };
  },

  async getSettings(driverId: string) {
    const driver = await getPrisma().driver.findUnique({
      where: { userId: driverId },
      select: {
        autoAcceptRides: true,
        appLanguage: true,
        notificationLanguage: true,
      },
    });
    if (!driver) throw new NotFoundError('Driver profile not found.');
    return driver;
  },

  async updateSettings(
    driverId: string,
    patch: { autoAcceptRides?: boolean; appLanguage?: string; notificationLanguage?: string }
  ) {
    const updated = await getPrisma().driver.update({
      where: { userId: driverId },
      data: patch,
      select: {
        autoAcceptRides: true,
        appLanguage: true,
        notificationLanguage: true,
      },
    });
    return updated;
  },

  async getOnboardingStatus(driverId: string) {
    const driver = await getPrisma().driver.findUnique({
      where: { userId: driverId },
      include: {
        user: true,
        documents: true,
        driverVehicles: { include: { vehicle: true } },
      },
    });
    if (!driver) throw new NotFoundError('Onboarding application not found.');

    return {
      applicationId: driver.applicationId,
      captainCode: driver.captainCode,
      accountStatus: driver.accountStatus,
      submittedAtIso: driver.submittedAt?.toISOString() ?? null,
      verifiedAtIso: driver.verifiedAt?.toISOString() ?? null,
      rejectionReason: driver.rejectionReason,
      documentsCount: driver.documents.length,
      documents: driver.documents,
      vehicle: driver.driverVehicles[0]?.vehicle ?? null,
    };
  },

  async submitOnboarding(driverId: string) {
    const driver = await getPrisma().driver.update({
      where: { userId: driverId },
      data: {
        submittedAt: new Date(),
        accountStatus: 'pending_verification',
      },
    });
    return {
      applicationId: driver.applicationId,
      accountStatus: driver.accountStatus,
      submittedAtIso: driver.submittedAt?.toISOString(),
    };
  },
};
