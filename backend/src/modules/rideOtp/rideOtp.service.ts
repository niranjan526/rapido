import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import {
  decryptOtpCode,
  encryptOtpCode,
  generateFourDigitOtp,
  generatePrefixedId,
  sha256,
} from '../../utils/crypto.js';
import { BadRequestError, GoneError, NotFoundError } from '../../utils/errors.js';

export async function createOrRefreshRideOtp(params: {
  rideId: string;
  userId?: string | null;
  bookingType?: string;
  passId?: string | null;
  scheduledDateIso?: string | null;
  journeySlot?: string | null;
  code?: string;
}): Promise<{ otpCode: string; expiresAt: Date }> {
  const prisma = getPrisma();
  const dateIso = params.scheduledDateIso || new Date().toISOString().slice(0, 10);
  const slot = params.journeySlot || 'single';
  const code = params.code ?? generateFourDigitOtp();
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);

  await prisma.otpVerification.updateMany({
    where: {
      rideId: params.rideId,
      channel: 'ride_start',
      status: 'pending',
    },
    data: { status: 'invalidated' },
  });

  await prisma.otpVerification.create({
    data: {
      id: generatePrefixedId('ROTP'),
      userId: params.userId ?? null,
      target: `ride:${params.rideId}`,
      channel: 'ride_start',
      purpose: 'ride_start',
      rideId: params.rideId,
      bookingType: params.bookingType ?? 'standard',
      passId: params.passId ?? null,
      scheduledDateIso: dateIso,
      journeySlot: slot,
      codeHash: sha256(code),
      codeEncrypted: encryptOtpCode(code),
      maxAttempts: env.RIDE_OTP_MAX_ATTEMPTS,
      status: 'pending',
      expiresAt,
    },
  });

  return { otpCode: code, expiresAt };
}

export async function getCustomerRideOtp(input: {
  rideId: string;
  bookingType?: 'standard' | 'route_pass' | 'distance_pass';
  passId?: string;
  scheduledDateIso?: string;
  scheduledTimeLabel?: string;
  journeySlot?: 'morning' | 'evening' | 'single';
}) {
  const prisma = getPrisma();
  const ride = await prisma.ride.findUnique({ where: { id: input.rideId } });
  if (!ride) {
    throw new NotFoundError('Ride not found.');
  }
  if (ride.status === 'cancelled') {
    throw new BadRequestError('Cannot issue a boarding OTP for a cancelled ride.');
  }

  const slot = input.journeySlot ?? ride.journeySlot ?? 'single';
  const todayIso = new Date().toISOString().slice(0, 10);
  const dateIso = input.scheduledDateIso ?? ride.scheduledDateIso ?? todayIso;
  if (input.scheduledDateIso && input.scheduledDateIso < todayIso) {
    throw new GoneError(
      `Scheduled ride date (${input.scheduledDateIso}) has already passed; OTP expired.`,
      undefined,
      'OTP_EXPIRED'
    );
  }

  const existing = await prisma.otpVerification.findFirst({
    where: {
      rideId: ride.id,
      channel: 'ride_start',
      status: { in: ['pending', 'verified'] },
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  let otpCode = existing?.codeEncrypted ? decryptOtpCode(existing.codeEncrypted) : null;
  let expiresAt = existing?.expiresAt;
  let status = existing?.status ?? 'pending';

  if (!otpCode || !existing) {
    const fresh = await createOrRefreshRideOtp({
      rideId: ride.id,
      userId: ride.customerId,
      bookingType: input.bookingType ?? ride.bookingType,
      passId: input.passId ?? ride.passId,
      scheduledDateIso: dateIso,
      journeySlot: slot,
    });
    otpCode = fresh.otpCode;
    expiresAt = fresh.expiresAt;
    status = 'pending';
  }

  return {
    rideId: ride.id,
    otpCode,
    bookingType: input.bookingType ?? ride.bookingType,
    passId: input.passId ?? ride.passId,
    scheduledDateIso: dateIso,
    scheduledTimeLabel: input.scheduledTimeLabel ?? ride.scheduledTimeLabel ?? null,
    journeySlot: slot,
    status,
    verified: status === 'verified',
    expiresAtIso: expiresAt!.toISOString(),
    instructions: 'Share this 4-digit OTP with your Captain only after boarding.',
  };
}

export async function invalidateRideOtpsForRide(rideId: string): Promise<number> {
  const prisma = getPrisma();
  const res = await prisma.otpVerification.updateMany({
    where: {
      rideId,
      channel: 'ride_start',
      status: 'pending',
    },
    data: { status: 'invalidated' },
  });
  return res.count;
}
