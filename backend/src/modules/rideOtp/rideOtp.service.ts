import { query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { generateFourDigitOtp, generatePrefixedId } from '../../utils/crypto.js';
import { ConflictError, GoneError, NotFoundError } from '../../utils/errors.js';
import { getTodayLocalDateIso, type JourneySlot } from '../passes/routePass.service.js';

export type BookingType = 'standard' | 'route_pass' | 'distance_pass';

interface RideOtpRow {
  id: string;
  ride_id: string;
  booking_type: BookingType;
  pass_id: string | null;
  scheduled_date_iso: string;
  journey_slot: string;
  assigned_rider_id: string;
  otp_code: string;
  status: 'active' | 'verified' | 'expired' | 'locked' | 'invalidated';
  attempts_used: number;
  max_attempts: number;
  expires_at: string;
  verified_at: string | null;
}

export async function getCustomerRideOtp(input: {
  rideId: string;
  bookingType?: BookingType;
  passId?: string;
  scheduledDateIso?: string;
  scheduledTimeLabel?: string;
  journeySlot?: JourneySlot;
}) {
  const bookingType: BookingType = input.bookingType ?? (input.passId ? 'route_pass' : 'standard');
  const scheduledDateIso = input.scheduledDateIso ?? '';
  const journeySlot = input.journeySlot ?? '';

  if (bookingType === 'route_pass' && scheduledDateIso) {
    const todayIso = getTodayLocalDateIso();
    if (scheduledDateIso < todayIso) {
      throw new GoneError('Daily Route Pass OTP has expired for past dates.', {
        rideId: input.rideId,
        status: 'expired',
        bookingType,
        passId: input.passId,
        scheduledDateIso,
        journeySlot: input.journeySlot,
      });
    }
  }

  const otpRes = await query<RideOtpRow>(
    `SELECT * FROM ride_otps
     WHERE ride_id = $1 AND booking_type = $2 AND scheduled_date_iso = $3 AND journey_slot = $4
       AND status <> 'invalidated'
     ORDER BY created_at DESC LIMIT 1`,
    [input.rideId, bookingType, scheduledDateIso, journeySlot]
  );

  let row = otpRes.rows[0];

  if (!row) {
    let assignedRiderId: string | null = null;
    if (bookingType === 'route_pass') {
      const dr = await query<{ assigned_rider_id: string | null; status: string }>(
        'SELECT assigned_rider_id, status FROM route_pass_daily_rides WHERE id = $1',
        [input.rideId]
      );
      if (dr.rows[0]) {
        if (dr.rows[0].status === 'cancelled') {
          throw new ConflictError('This scheduled ride has been cancelled.');
        }
        assignedRiderId = dr.rows[0].assigned_rider_id;
      } else if (input.passId) {
        const rp = await query<{ assigned_rider_id: string | null }>(
          'SELECT assigned_rider_id FROM route_passes WHERE id = $1',
          [input.passId]
        );
        assignedRiderId = rp.rows[0]?.assigned_rider_id ?? null;
      }
    } else {
      const tr = await query<{ rider_id: string | null; status: string }>(
        'SELECT rider_id, status FROM trips WHERE id = $1',
        [input.rideId]
      );
      if (tr.rows[0]) {
        if (tr.rows[0].status === 'cancelled') {
          throw new ConflictError('Ride has been cancelled.');
        }
        assignedRiderId = tr.rows[0].rider_id;
      }
    }

    if (!assignedRiderId) {
      throw new NotFoundError('No active ride or assigned captain found for OTP generation.');
    }

    const expiresAt =
      bookingType === 'route_pass' && scheduledDateIso
        ? new Date(`${scheduledDateIso}T23:59:59.999Z`)
        : new Date(Date.now() + 24 * 60 * 60 * 1000);

    const inserted = await query<RideOtpRow>(
      `INSERT INTO ride_otps (
        id, ride_id, booking_type, pass_id, scheduled_date_iso, journey_slot, assigned_rider_id,
        otp_code, status, attempts_used, max_attempts, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', 0, $9, $10)
      RETURNING *`,
      [
        generatePrefixedId('OTP'),
        input.rideId,
        bookingType,
        input.passId ?? null,
        scheduledDateIso,
        journeySlot,
        assignedRiderId,
        generateFourDigitOtp(),
        env.RIDE_OTP_MAX_ATTEMPTS,
        expiresAt.toISOString(),
      ]
    );
    row = inserted.rows[0];
  }

  if (row.status === 'expired' || new Date(row.expires_at).getTime() < Date.now()) {
    throw new GoneError('Ride OTP has expired.', {
      rideId: input.rideId,
      status: 'expired',
    });
  }

  const riderRes = await query<{ full_name: string }>('SELECT full_name FROM users WHERE id = $1', [
    row.assigned_rider_id,
  ]);

  return {
    rideId: row.ride_id,
    otpCode: row.status === 'locked' ? null : row.otp_code,
    status: row.status === 'active' ? 'active' : row.status,
    bookingType: row.booking_type,
    passId: row.pass_id ?? input.passId,
    scheduledDateIso: row.scheduled_date_iso || input.scheduledDateIso,
    scheduledTimeLabel: input.scheduledTimeLabel,
    journeySlot: (row.journey_slot || input.journeySlot || undefined) as JourneySlot | undefined,
    assignedRiderId: row.assigned_rider_id,
    assignedRiderName: riderRes.rows[0]?.full_name ?? 'Captain',
    expiresAtIso: row.expires_at,
    verifiedAtIso: row.verified_at ?? undefined,
    attemptsRemaining: Math.max(0, row.max_attempts - row.attempts_used),
    maxAttempts: row.max_attempts,
    ...(row.status === 'locked'
      ? { unavailableReason: 'OTP locked due to repeated invalid verification attempts.' }
      : {}),
  };
}
