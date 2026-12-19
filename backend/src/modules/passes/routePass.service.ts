import { forUpdateClause, query, withTransaction } from '../../config/db.js';
import type { PassTier, VehicleId } from '../../config/catalog.js';
import { generateFourDigitOtp, generatePrefixedId } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';

export type JourneySlot = 'morning' | 'evening' | 'single';

export interface RoutePassRow {
  id: string;
  customer_id: string;
  plan_id: string;
  tier: PassTier;
  vehicle_id: VehicleId;
  status: 'active' | 'expiring_soon' | 'expired' | 'exhausted' | 'cancelled';
  source_label: string;
  destination_label: string;
  scheduled_time_label: string | null;
  commute_preference: 'self' | 'shared';
  daily_ride_limit: 1 | 2;
  rides_remaining: number;
  total_rides: number;
  assigned_rider_id: string | null;
  valid_until_iso: string;
  savings_inr: string;
  price_paid_inr: string;
}

export function getTodayLocalDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(dateIso: string, deltaDays: number): string {
  const base = new Date(`${dateIso}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function deriveRoutePassStatus(row: RoutePassRow): RoutePassRow['status'] {
  if (row.status === 'cancelled') return 'cancelled';
  if (row.rides_remaining <= 0) return 'exhausted';
  const exp = new Date(`${row.valid_until_iso}T23:59:59Z`).getTime();
  const now = Date.now();
  if (exp < now) return 'expired';
  if (exp - now <= 2 * 24 * 60 * 60 * 1000) return 'expiring_soon';
  return 'active';
}

export function toActivePassDto(row: RoutePassRow, captainName?: string | null) {
  return {
    id: row.id,
    planId: row.plan_id,
    tier: row.tier,
    vehicleId: row.vehicle_id,
    passType: 'route' as const,
    status: deriveRoutePassStatus(row),
    sourceLabel: row.source_label,
    destinationLabel: row.destination_label,
    scheduledTimeLabel: row.scheduled_time_label ?? undefined,
    commutePreference: row.commute_preference,
    dailyRideLimit: row.daily_ride_limit,
    ridesRemaining: row.rides_remaining,
    totalRides: row.total_rides,
    validUntilIso: row.valid_until_iso,
    savingsInr: Number(row.savings_inr),
    assignedRiderId: row.assigned_rider_id ?? undefined,
    assignedRiderName: captainName ?? undefined,
  };
}

export async function listPassCatalog() {
  const res = await query('SELECT * FROM pass_plans ORDER BY price_inr ASC');
  return res.rows.map((r) => ({
    id: r.id,
    passType: r.pass_type,
    tier: r.tier,
    title: r.title,
    subtitle: r.subtitle,
    badgeLabel: r.badge_label,
    durationDays: r.duration_days,
    vehicleId: r.vehicle_id,
    priceInr: Number(r.price_inr),
    maxRides: r.max_rides,
    isMultiRide: r.is_multi_ride,
    isShared: r.is_shared,
  }));
}

export async function listActiveRoutePasses(customerId: string) {
  const res = await query<RoutePassRow & { captain_name: string | null }>(
    `SELECT rp.*, u.full_name AS captain_name
     FROM route_passes rp
     LEFT JOIN users u ON u.id = rp.assigned_rider_id
     WHERE rp.customer_id = $1 AND rp.status <> 'cancelled'
     ORDER BY rp.created_at DESC`,
    [customerId]
  );

  return res.rows
    .map((r) => toActivePassDto(r, r.captain_name))
    .filter((p) => p.status === 'active' || p.status === 'expiring_soon');
}

export async function purchaseRoutePass(
  customerId: string,
  input: {
    planId: string;
    tier: PassTier;
    vehicleId: VehicleId;
    paymentMethodId: string;
    pickupAddress?: string;
    dropAddress?: string;
    scheduledTimeLabel?: string;
    commutePreference?: 'self' | 'shared';
    dailyRideLimit?: 1 | 2;
    assignedRiderId?: string;
  }
) {
  const planRes = await query<{
    id: string;
    tier: PassTier;
    duration_days: number;
    vehicle_id: VehicleId;
    price_inr: string;
    max_rides: number;
    is_shared: boolean;
  }>('SELECT * FROM pass_plans WHERE id = $1', [input.planId]);

  const plan = planRes.rows[0];
  const durationDays = plan?.duration_days ?? (input.tier === 'daily' ? 1 : input.tier === 'weekly' ? 7 : 30);
  const totalRides = plan?.max_rides ?? (input.tier === 'daily' ? 2 : input.tier === 'weekly' ? 14 : 50);
  const pricePaidInr = plan ? Number(plan.price_inr) : input.tier === 'daily' ? 79 : input.tier === 'weekly' ? 299 : 899;

  const todayIso = getTodayLocalDateIso();
  const validUntilIso = addDaysIso(todayIso, durationDays);
  const passId = generatePrefixedId('act-pass');
  const assignedRiderId = input.assignedRiderId ?? 'cap-1';
  const dailyLimit: 1 | 2 = input.dailyRideLimit ?? 2;

  const row = await withTransaction(async (client) => {
    if (input.paymentMethodId === 'pm-wallet' || input.paymentMethodId === 'wallet') {
      const wal = await client.query<{ id: string; balance_inr: string }>(
        `SELECT id, balance_inr FROM wallet_accounts
         WHERE user_id = $1 AND account_scope = 'customer' ${forUpdateClause()}`,
        [customerId]
      );
      const wallet = wal.rows[0];
      if (!wallet || Number(wallet.balance_inr) < pricePaidInr) {
        throw new BadRequestError('Insufficient Ultra Wallet balance for Route Pass purchase.');
      }
      await client.query(
        'UPDATE wallet_accounts SET balance_inr = balance_inr - $1, updated_at = NOW() WHERE id = $2',
        [pricePaidInr, wallet.id]
      );
      await client.query(
        `INSERT INTO wallet_transactions (id, wallet_id, tx_type, category, title, amount_inr, reference_id)
         VALUES ($1, $2, 'debit', 'pass', $3, $4, $5)`,
        [
          generatePrefixedId('TX'),
          wallet.id,
          `Route Pass (${input.tier} • ${input.vehicleId})`,
          pricePaidInr,
          passId,
        ]
      );
    }

    const inserted = await client.query<RoutePassRow>(
      `INSERT INTO route_passes (
        id, customer_id, plan_id, tier, vehicle_id, status, source_label, destination_label,
        scheduled_time_label, commute_preference, daily_ride_limit, rides_remaining, total_rides,
        assigned_rider_id, valid_until_iso, savings_inr, price_paid_inr
      ) VALUES ($1, $2, $3, $4, $5, 'active', $6, $7, $8, $9, $10, $11, $11, $12, $13, $14, $15)
      RETURNING *`,
      [
        passId,
        customerId,
        plan?.id ?? input.planId,
        input.tier,
        input.vehicleId,
        input.pickupAddress ?? 'A.P.H.B. Colony',
        input.dropAddress ?? 'RTC Complex / Collectorate',
        input.scheduledTimeLabel ?? '09:00 AM',
        input.commutePreference ?? (plan?.is_shared ? 'shared' : 'self'),
        dailyLimit,
        totalRides,
        assignedRiderId,
        validUntilIso,
        0,
        pricePaidInr,
      ]
    );

    // Pre-generate daily ride schedule instances + independent daily OTPs for upcoming days (up to 7 days ahead)
    const daysToSeed = Math.min(durationDays, 7);
    for (let offset = 0; offset < daysToSeed; offset++) {
      const dateIso = addDaysIso(todayIso, offset);
      const slots: { slot: JourneySlot; timeLabel: string }[] =
        dailyLimit === 2
          ? [
              { slot: 'morning', timeLabel: input.scheduledTimeLabel ?? '09:00 AM' },
              { slot: 'evening', timeLabel: '06:30 PM' },
            ]
          : [{ slot: 'single', timeLabel: input.scheduledTimeLabel ?? '09:00 AM' }];

      for (const s of slots) {
        const rideId = `RP-${passId}-${dateIso}-${s.slot}`;
        await client.query(
          `INSERT INTO route_pass_daily_rides (
            id, pass_id, scheduled_date_iso, scheduled_time_label, journey_slot, assigned_rider_id, status
          ) VALUES ($1, $2, $3, $4, $5, $6, 'upcoming')
          ON CONFLICT (pass_id, scheduled_date_iso, journey_slot) DO NOTHING`,
          [rideId, passId, dateIso, s.timeLabel, s.slot, assignedRiderId]
        );

        const otpExpiry = new Date(`${dateIso}T23:59:59.999Z`);
        await client.query(
          `INSERT INTO ride_otps (
            id, ride_id, booking_type, pass_id, scheduled_date_iso, journey_slot, assigned_rider_id,
            otp_code, status, attempts_used, max_attempts, expires_at
          ) VALUES ($1, $2, 'route_pass', $3, $4, $5, $6, $7, 'active', 0, 5, $8)`,
          [
            generatePrefixedId('ROTP'),
            rideId,
            passId,
            dateIso,
            s.slot,
            assignedRiderId,
            generateFourDigitOtp(),
            otpExpiry.toISOString(),
          ]
        );
      }
    }

    return inserted.rows[0];
  });

  const capRes = await query<{ full_name: string }>('SELECT full_name FROM users WHERE id = $1', [
    assignedRiderId,
  ]);

  return toActivePassDto(row, capRes.rows[0]?.full_name ?? 'Vikram Singh');
}

export async function listRoutePassDailyRides(
  passId: string,
  scheduledDateIso?: string
) {
  const passRes = await query<RoutePassRow>('SELECT * FROM route_passes WHERE id = $1', [passId]);
  const pass = passRes.rows[0];
  if (!pass) {
    throw new NotFoundError('Route Pass not found.');
  }

  const targetDate = scheduledDateIso ?? getTodayLocalDateIso();
  const ridesRes = await query<{
    id: string;
    pass_id: string;
    scheduled_date_iso: string;
    scheduled_time_label: string;
    journey_slot: JourneySlot;
    assigned_rider_id: string | null;
    status: 'upcoming' | 'in_progress' | 'completed' | 'cancelled';
    rider_name: string | null;
  }>(
    `SELECT dr.*, u.full_name AS rider_name
     FROM route_pass_daily_rides dr
     LEFT JOIN users u ON u.id = dr.assigned_rider_id
     WHERE dr.pass_id = $1 AND dr.scheduled_date_iso = $2
     ORDER BY dr.scheduled_time_label ASC`,
    [passId, targetDate]
  );

  // If no daily rides exist yet for a valid date within pass window, synthesize on-demand
  if (ridesRes.rowCount === 0 && targetDate <= pass.valid_until_iso) {
    const slots: { slot: JourneySlot; timeLabel: string }[] =
      pass.daily_ride_limit === 2
        ? [
            { slot: 'morning', timeLabel: pass.scheduled_time_label ?? '09:00 AM' },
            { slot: 'evening', timeLabel: '06:30 PM' },
          ]
        : [{ slot: 'single', timeLabel: pass.scheduled_time_label ?? '09:00 AM' }];

    for (const s of slots) {
      const rideId = `RP-${passId}-${targetDate}-${s.slot}`;
      await query(
        `INSERT INTO route_pass_daily_rides (
          id, pass_id, scheduled_date_iso, scheduled_time_label, journey_slot, assigned_rider_id, status
        ) VALUES ($1, $2, $3, $4, $5, $6, 'upcoming')
        ON CONFLICT (pass_id, scheduled_date_iso, journey_slot) DO NOTHING`,
        [rideId, passId, targetDate, s.timeLabel, s.slot, pass.assigned_rider_id ?? 'cap-1']
      );
    }

    const reloaded = await query<{
      id: string;
      pass_id: string;
      scheduled_date_iso: string;
      scheduled_time_label: string;
      journey_slot: JourneySlot;
      assigned_rider_id: string | null;
      status: 'upcoming' | 'in_progress' | 'completed' | 'cancelled';
      rider_name: string | null;
    }>(
      `SELECT dr.*, u.full_name AS rider_name
       FROM route_pass_daily_rides dr
       LEFT JOIN users u ON u.id = dr.assigned_rider_id
       WHERE dr.pass_id = $1 AND dr.scheduled_date_iso = $2
       ORDER BY dr.scheduled_time_label ASC`,
      [passId, targetDate]
    );
    return reloaded.rows.map((r) => ({
      id: r.id,
      passId: r.pass_id,
      scheduledDateIso: r.scheduled_date_iso,
      scheduledTimeLabel: r.scheduled_time_label,
      journeySlot: r.journey_slot,
      vehicleId: pass.vehicle_id,
      pickupAddress: pass.source_label,
      dropAddress: pass.destination_label,
      assignedRiderId: r.assigned_rider_id ?? undefined,
      assignedRiderName: r.rider_name ?? undefined,
      status: r.status,
    }));
  }

  return ridesRes.rows.map((r) => ({
    id: r.id,
    passId: r.pass_id,
    scheduledDateIso: r.scheduled_date_iso,
    scheduledTimeLabel: r.scheduled_time_label,
    journeySlot: r.journey_slot,
    vehicleId: pass.vehicle_id,
    pickupAddress: pass.source_label,
    dropAddress: pass.destination_label,
    assignedRiderId: r.assigned_rider_id ?? undefined,
    assignedRiderName: r.rider_name ?? undefined,
    status: r.status,
  }));
}

export async function updateRoutePassSchedule(
  customerId: string,
  passId: string,
  input: {
    rideId: string;
    action: 'reschedule' | 'cancel';
    newTimeLabel?: string;
    reason?: string;
  }
) {
  return withTransaction(async (client) => {
    const passRes = await client.query<RoutePassRow>(
      `SELECT * FROM route_passes WHERE id = $1 AND customer_id = $2 ${forUpdateClause()}`,
      [passId, customerId]
    );
    if (passRes.rowCount === 0) {
      throw new NotFoundError('Route Pass not found.');
    }

    const dailyRes = await client.query<{
      id: string;
      scheduled_time_label: string;
      status: string;
    }>(
      `SELECT id, scheduled_time_label, status FROM route_pass_daily_rides
       WHERE id = $1 AND pass_id = $2 ${forUpdateClause()}`,
      [input.rideId, passId]
    );
    const daily = dailyRes.rows[0];
    if (!daily) {
      throw new NotFoundError('Scheduled daily pass ride not found.');
    }

    if (input.action === 'cancel') {
      await client.query(
        `UPDATE route_pass_daily_rides SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [daily.id]
      );
      await client.query(
        `UPDATE ride_otps SET status = 'invalidated' WHERE ride_id = $1 AND status = 'active'`,
        [daily.id]
      );
      await client.query(
        `INSERT INTO ride_schedule_changes (
          id, pass_id, ride_id, change_type, previous_schedule_label, updated_schedule_label, reason
        ) VALUES ($1, $2, $3, 'cancelled', $4, 'Cancelled', $5)`,
        [
          generatePrefixedId('SCH'),
          passId,
          daily.id,
          daily.scheduled_time_label,
          input.reason ?? 'Customer cancelled commute slot',
        ]
      );
      return { rideId: daily.id, status: 'cancelled' };
    }

    if (!input.newTimeLabel) {
      throw new BadRequestError('newTimeLabel is required to reschedule a commute slot.');
    }

    await client.query(
      `UPDATE route_pass_daily_rides SET scheduled_time_label = $1, updated_at = NOW() WHERE id = $2`,
      [input.newTimeLabel, daily.id]
    );
    await client.query(
      `INSERT INTO ride_schedule_changes (
        id, pass_id, ride_id, change_type, previous_schedule_label, updated_schedule_label, reason
      ) VALUES ($1, $2, $3, 'rescheduled', $4, $5, $6)`,
      [
        generatePrefixedId('SCH'),
        passId,
        daily.id,
        daily.scheduled_time_label,
        input.newTimeLabel,
        input.reason ?? 'Customer rescheduled commute time',
      ]
    );

    return {
      rideId: daily.id,
      status: daily.status,
      scheduledTimeLabel: input.newTimeLabel,
    };
  });
}

export async function getRoutePassUsageAndBenefits(customerId: string, passId: string) {
  const passRes = await query<RoutePassRow>(
    'SELECT * FROM route_passes WHERE id = $1 AND customer_id = $2',
    [passId, customerId]
  );
  const pass = passRes.rows[0];
  if (!pass) throw new NotFoundError('Route Pass not found.');

  const ridesRes = await query(
    'SELECT * FROM route_pass_daily_rides WHERE pass_id = $1 ORDER BY scheduled_date_iso DESC, scheduled_time_label ASC',
    [passId]
  );
  const changesRes = await query(
    'SELECT * FROM ride_schedule_changes WHERE pass_id = $1 ORDER BY created_at DESC',
    [passId]
  );

  return {
    pass: toActivePassDto(pass),
    ridesUsed: Math.max(0, pass.total_rides - pass.rides_remaining),
    ridesRemaining: pass.rides_remaining,
    totalSavingsInr: Number(pass.savings_inr),
    dailyRides: ridesRes.rows,
    scheduleChanges: changesRes.rows,
  };
}
