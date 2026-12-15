import { forUpdateClause, query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { generateFourDigitOtp, generatePrefixedId } from '../../utils/crypto.js';
import {
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  TooManyRequestsError,
} from '../../utils/errors.js';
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

  let otpRes = await query<RideOtpRow>(
    `SELECT * FROM ride_otps
     WHERE ride_id = $1 AND booking_type = $2 AND scheduled_date_iso = $3 AND journey_slot = $4
       AND status <> 'invalidated'
     ORDER BY created_at DESC LIMIT 1`,
    [input.rideId, bookingType, scheduledDateIso, journeySlot]
  );

  let row = otpRes.rows[0];

  // Lazily issue OTP if trip or daily pass ride exists with an assigned rider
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
        const rp = await query<{ assigned_rider_id: string | null; status: string }>(
          'SELECT assigned_rider_id, status FROM route_passes WHERE id = $1',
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

export async function verifyRiderRideOtp(input: {
  rideId: string;
  otp: string;
  riderId: string;
  bookingType?: BookingType;
  passId?: string;
  scheduledDateIso?: string;
  journeySlot?: JourneySlot;
}) {
  const bookingType: BookingType = input.bookingType ?? (input.passId ? 'route_pass' : 'standard');
  const scheduledDateIso = input.scheduledDateIso ?? '';
  const journeySlot = input.journeySlot ?? '';

  return withTransaction(async (client) => {
    // 1. Validate underlying ride status
    if (bookingType === 'route_pass') {
      const dr = await client.query<{ id: string; status: string; scheduled_date_iso: string }>(
        `SELECT id, status, scheduled_date_iso FROM route_pass_daily_rides
         WHERE id = $1 ${forUpdateClause()}`,
        [input.rideId]
      );
      if (dr.rows[0]) {
        if (dr.rows[0].status === 'cancelled') {
          throw new ConflictError('Cannot verify OTP: this pass ride was cancelled.', {
            verified: false,
            status: 'cancelled',
          });
        }
        if (dr.rows[0].status === 'in_progress' || dr.rows[0].status === 'completed') {
          throw new ConflictError('Ride has already started or completed.', {
            verified: false,
            status: 'already_started',
          });
        }
      }
      const dateToCheck = scheduledDateIso || dr.rows[0]?.scheduled_date_iso;
      if (dateToCheck && dateToCheck < getTodayLocalDateIso()) {
        throw new GoneError('Daily Route Pass OTP has expired.', {
          verified: false,
          status: 'expired',
        });
      }
    } else {
      const tr = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM trips WHERE id = $1 ${forUpdateClause()}`,
        [input.rideId]
      );
      if (tr.rows[0]) {
        if (tr.rows[0].status === 'cancelled') {
          throw new ConflictError('Cannot verify OTP: trip was cancelled.', {
            verified: false,
            status: 'cancelled',
          });
        }
        if (tr.rows[0].status === 'in_progress' || tr.rows[0].status === 'completed') {
          throw new ConflictError('Trip has already started or completed.', {
            verified: false,
            status: 'already_started',
          });
        }
      }
    }

    // 2. Fetch active OTP
    const otpRes = await client.query<RideOtpRow>(
      `SELECT * FROM ride_otps
       WHERE ride_id = $1 AND booking_type = $2 AND scheduled_date_iso = $3 AND journey_slot = $4
         AND status <> 'invalidated'
       ORDER BY created_at DESC LIMIT 1 ${forUpdateClause()}`,
      [input.rideId, bookingType, scheduledDateIso, journeySlot]
    );
    const otpRow = otpRes.rows[0];
    if (!otpRow) {
      throw new NotFoundError('No active ride OTP found for this ride.');
    }

    if (otpRow.assigned_rider_id !== input.riderId) {
      throw new ForbiddenError('This ride is not assigned to your captain account.', 'UNAUTHORIZED_RIDER');
    }

    if (otpRow.status === 'expired' || new Date(otpRow.expires_at).getTime() < Date.now()) {
      await client.query(`UPDATE ride_otps SET status = 'expired' WHERE id = $1`, [otpRow.id]);
      throw new GoneError('Ride OTP has expired.', { verified: false, status: 'expired' });
    }

    if (otpRow.status === 'locked' || otpRow.attempts_used >= otpRow.max_attempts) {
      throw new TooManyRequestsError('Maximum OTP attempts exceeded. OTP is locked.', {
        verified: false,
        status: 'locked',
        attemptsRemaining: 0,
      });
    }

    if (otpRow.status === 'verified') {
      throw new ConflictError('Ride OTP has already been verified.', {
        verified: false,
        status: 'already_started',
      });
    }

    if (otpRow.otp_code !== input.otp.trim()) {
      const nextAttempts = otpRow.attempts_used + 1;
      const attemptsRemaining = Math.max(0, otpRow.max_attempts - nextAttempts);
      const nextStatus = attemptsRemaining === 0 ? 'locked' : 'active';

      await client.query(
        'UPDATE ride_otps SET attempts_used = $1, status = $2 WHERE id = $3',
        [nextAttempts, nextStatus, otpRow.id]
      );

      if (attemptsRemaining === 0) {
        return {
          httpStatus: 429,
          body: {
            verified: false,
            status: 'locked' as const,
            attemptsRemaining: 0,
            message: 'Maximum invalid OTP attempts reached. OTP locked.',
          },
        };
      }

      return {
        httpStatus: 422,
        body: {
          verified: false,
          status: 'incorrect' as const,
          attemptsRemaining,
          message: `Incorrect OTP. ${attemptsRemaining} attempt(s) remaining.`,
        },
      };
    }

    const verifiedAtIso = new Date().toISOString();
    await client.query(
      `UPDATE ride_otps SET status = 'verified', verified_at = $1 WHERE id = $2`,
      [verifiedAtIso, otpRow.id]
    );

    if (bookingType === 'route_pass') {
      await client.query(
        `UPDATE route_pass_daily_rides SET status = 'in_progress', updated_at = NOW() WHERE id = $1`,
        [input.rideId]
      );
    } else {
      await client.query(
        `UPDATE trips SET status = 'in_progress', started_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [input.rideId]
      );
    }

    return {
      httpStatus: 200,
      body: {
        verified: true,
        status: 'verified' as const,
        verifiedAtIso,
        rideStatus: 'in_progress' as const,
        attemptsRemaining: Math.max(0, otpRow.max_attempts - otpRow.attempts_used),
        message: 'OTP verified. Ride started.',
      },
    };
  });
}
