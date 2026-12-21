import { forUpdateClause, query, withTransaction } from '../../config/db.js';
import { VEHICLE_PRICING_CATALOG, type VehicleId } from '../../config/catalog.js';
import { generateFourDigitOtp, generatePrefixedId } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import {
  applyDistancePassDeductionInTx,
  evaluateDistanceCoverage,
  listDistancePasses,
  type PassCoverageStatus,
} from '../passes/distancePass.service.js';

interface TripRow {
  id: string;
  customer_id: string;
  rider_id: string | null;
  vehicle_id: VehicleId;
  booking_type: 'standard' | 'route_pass' | 'distance_pass';
  booking_for: 'self' | 'someone_else';
  pickup_address: string;
  drop_address: string;
  pickup_lat: string | null;
  pickup_lng: string | null;
  drop_lat: string | null;
  drop_lng: string | null;
  status: 'searching' | 'upcoming' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
  payment_method_type: 'cash' | 'wallet' | 'card' | 'upi';
  quoted_fare_inr: string;
  final_fare_inr: string;
  promo_code: string | null;
  discount_inr: string;
  route_distance_km: string;
  actual_distance_km: string | null;
  pass_id: string | null;
  pass_coverage_status: PassCoverageStatus;
  covered_distance_km: string;
  deducted_distance_km: string;
  uncovered_fare_inr: string;
  scheduled_date_iso: string | null;
  scheduled_time_label: string | null;
  journey_slot: 'morning' | 'evening' | 'single' | null;
  cancel_reason: string | null;
  customer_rating: number | null;
  customer_feedback: string | null;
  captain_name_snapshot: string | null;
  captain_phone_snapshot: string | null;
  captain_rating_snapshot: string | null;
  vehicle_plate_snapshot: string | null;
  created_at: string;
  completed_at: string | null;
}

function toTripDto(row: TripRow, stops: string[] = []) {
  return {
    id: row.id,
    pickupAddress: row.pickup_address,
    dropAddress: row.drop_address,
    pickupLat: row.pickup_lat !== null ? Number(row.pickup_lat) : undefined,
    pickupLng: row.pickup_lng !== null ? Number(row.pickup_lng) : undefined,
    dropLat: row.drop_lat !== null ? Number(row.drop_lat) : undefined,
    dropLng: row.drop_lng !== null ? Number(row.drop_lng) : undefined,
    stops,
    vehicleId: row.vehicle_id,
    bookingType: row.booking_type,
    bookingFor: row.booking_for,
    status: row.status,
    dateLabel: new Date(row.created_at).toLocaleString('en-IN'),
    fareInr: Number(row.final_fare_inr),
    quotedFareInr: Number(row.quoted_fare_inr),
    discountInr: Number(row.discount_inr),
    promoCode: row.promo_code ?? undefined,
    paymentMethodType: row.payment_method_type,
    routeDistanceKm: Number(row.route_distance_km),
    actualDistanceKm: row.actual_distance_km ? Number(row.actual_distance_km) : undefined,
    passId: row.pass_id ?? undefined,
    passCoverageStatus: row.pass_coverage_status,
    coveredDistanceKm: Number(row.covered_distance_km),
    deductedDistanceKm: Number(row.deducted_distance_km),
    uncoveredFareInr: Number(row.uncovered_fare_inr),
    scheduledDateIso: row.scheduled_date_iso ?? undefined,
    scheduledTimeLabel: row.scheduled_time_label ?? undefined,
    journeySlot: row.journey_slot ?? undefined,
    captainId: row.rider_id ?? undefined,
    captainName: row.captain_name_snapshot ?? 'Vikram Singh',
    captainPhone: row.captain_phone_snapshot ?? undefined,
    captainRating: row.captain_rating_snapshot ? Number(row.captain_rating_snapshot) : 4.9,
    vehicleNumber: row.vehicle_plate_snapshot ?? 'AP 30 AB 4821',
    cancelReason: row.cancel_reason ?? undefined,
    customerRating: row.customer_rating ?? undefined,
    customerFeedback: row.customer_feedback ?? undefined,
  };
}

function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

export async function generateVehicleQuotes(
  customerId: string | undefined,
  input: {
    pickupAddress: string;
    dropAddress: string;
    pickupLat?: number;
    pickupLng?: number;
    dropLat?: number;
    dropLng?: number;
    stops?: string[];
    routeDistanceKm?: number;
    promoCode?: string;
  }
) {
  const derivedDistance =
    typeof input.routeDistanceKm === 'number'
      ? input.routeDistanceKm
      : typeof input.pickupLat === 'number' &&
          typeof input.pickupLng === 'number' &&
          typeof input.dropLat === 'number' &&
          typeof input.dropLng === 'number'
        ? haversineDistanceKm(
            input.pickupLat,
            input.pickupLng,
            input.dropLat,
            input.dropLng
          )
        : 4.8;
  const distanceKm = Math.max(0.5, derivedDistance);
  const stopPenaltyInr = (input.stops?.length ?? 0) * 10;

  let promo: { code: string; discount_inr: string; vehicle_id: VehicleId | null } | null = null;
  if (input.promoCode) {
    const pRes = await query<{ code: string; discount_inr: string; vehicle_id: VehicleId | null }>(
      `SELECT code, discount_inr, vehicle_id FROM promo_codes
       WHERE UPPER(code) = $1 AND is_active = TRUE`,
      [input.promoCode.trim().toUpperCase()]
    );
    promo = pRes.rows[0] ?? null;
  }

  const options = await Promise.all(
    Object.values(VEHICLE_PRICING_CATALOG).map(async (v) => {
      const computedFare =
        distanceKm <= 3
          ? v.defaultFareInr + stopPenaltyInr
          : Math.round(v.baseFareInr + distanceKm * v.perKmRateInr + stopPenaltyInr);
      const promoApplies =
        promo && (!promo.vehicle_id || promo.vehicle_id === v.id);
      const promoDiscount = promoApplies ? Math.min(computedFare, Number(promo!.discount_inr)) : 0;
      const fareAfterPromo = Math.max(0, computedFare - promoDiscount);

      const passCoverage = customerId
        ? await evaluateDistanceCoverage(customerId, {
            vehicleId: v.id,
            quotedFareInr: fareAfterPromo,
            routeDistanceKm: distanceKm,
          })
        : null;

      return {
        id: v.id,
        name: v.name,
        capacity: v.capacity,
        etaMinutes: v.etaMinutes,
        fareInr: fareAfterPromo,
        originalFareInr:
          promoDiscount > 0 ? computedFare : v.originalFareInr,
        promoApplied: promoApplies ? promo!.code : undefined,
        passCoverage,
      };
    })
  );

  return {
    pickupAddress: input.pickupAddress,
    dropAddress: input.dropAddress,
    routeDistanceKm: distanceKm,
    promoValid: Boolean(promo),
    options,
  };
}

export async function bookRide(
  customerId: string,
  input: {
    pickupAddress: string;
    dropAddress: string;
    pickupLat?: number;
    pickupLng?: number;
    dropLat?: number;
    dropLng?: number;
    pickupLocation?: {
      placeId?: string;
      locationName: string;
      address: string;
      latitude: number;
      longitude: number;
      locationType?: 'pickup' | 'drop';
    };
    dropLocation?: {
      placeId?: string;
      locationName: string;
      address: string;
      latitude: number;
      longitude: number;
      locationType?: 'pickup' | 'drop';
    };
    stops?: string[];
    vehicleId: VehicleId;
    paymentMethodId: string;
    quotedFareInr: number;
    routeDistanceKm?: number;
    passId?: string;
    promoCode?: string;
    bookingFor?: 'self' | 'someone_else';
    scheduledDateIso?: string;
    scheduledTimeLabel?: string;
  }
) {
  const pickupLat = input.pickupLat ?? input.pickupLocation?.latitude ?? null;
  const pickupLng = input.pickupLng ?? input.pickupLocation?.longitude ?? null;
  const dropLat = input.dropLat ?? input.dropLocation?.latitude ?? null;
  const dropLng = input.dropLng ?? input.dropLocation?.longitude ?? null;
  const computedDistance =
    typeof input.routeDistanceKm === 'number'
      ? input.routeDistanceKm
      : pickupLat !== null && pickupLng !== null && dropLat !== null && dropLng !== null
        ? haversineDistanceKm(pickupLat, pickupLng, dropLat, dropLng)
        : 5;
  const distanceKm = Math.max(0.5, computedDistance);
  const tripId = generatePrefixedId('TRP');

  // Determine payment method type from paymentMethodId or user's stored payment methods
  const pmRes = await query<{ method_type: 'cash' | 'wallet' | 'card' | 'upi' }>(
    `SELECT method_type FROM payment_methods WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [input.paymentMethodId, customerId]
  );
  const inferredMethod: 'cash' | 'wallet' | 'card' | 'upi' =
    pmRes.rows[0]?.method_type ??
    (input.paymentMethodId.includes('wallet')
      ? 'wallet'
      : input.paymentMethodId.includes('upi')
        ? 'upi'
        : input.paymentMethodId.includes('card')
          ? 'card'
          : 'cash');

  // Evaluate Distance Pass coverage if applicable
  const coverage = await evaluateDistanceCoverage(customerId, {
    vehicleId: input.vehicleId,
    quotedFareInr: input.quotedFareInr,
    routeDistanceKm: distanceKm,
  });

  const appliedPassId = input.passId ?? coverage?.passId ?? null;
  const coverageStatus: PassCoverageStatus = coverage?.coverageStatus ?? 'none';
  const coveredKm = coverage?.coveredDistanceKm ?? 0;
  const uncoveredFareInr = coverage ? coverage.uncoveredFareInr : input.quotedFareInr;
  const bookingType = appliedPassId ? 'distance_pass' : 'standard';

  // Auto-match an online captain with matching vehicle if available, fallback to demo cap-1
  const capRes = await query<{
    user_id: string;
    full_name: string;
    phone: string;
    rating: string;
    plate_number: string | null;
  }>(
    `SELECT rp.user_id, u.full_name, u.phone, rp.rating, v.plate_number
     FROM rider_profiles rp
     JOIN users u ON u.id = rp.user_id
     LEFT JOIN vehicles v ON v.rider_user_id = rp.user_id AND v.is_active = TRUE
     WHERE rp.kyc_status = 'approved' AND rp.is_online = TRUE
     ORDER BY CASE WHEN v.vehicle_category = $1 THEN 0 ELSE 1 END, rp.rating DESC
     LIMIT 1`,
    [input.vehicleId]
  );
  const assignedCap = capRes.rows[0];
  const initialStatus = input.scheduledTimeLabel ? 'upcoming' : assignedCap ? 'accepted' : 'searching';

  const tripRow = await withTransaction(async (client) => {
    const inserted = await client.query<TripRow>(
      `INSERT INTO trips (
        id, customer_id, rider_id, vehicle_id, booking_type, booking_for,
        pickup_address, drop_address, pickup_lat, pickup_lng, drop_lat, drop_lng,
        status, payment_method_type,
        quoted_fare_inr, final_fare_inr, promo_code, route_distance_km,
        pass_id, pass_coverage_status, covered_distance_km, deducted_distance_km, uncovered_fare_inr,
        scheduled_date_iso, scheduled_time_label,
        captain_name_snapshot, captain_phone_snapshot, captain_rating_snapshot, vehicle_plate_snapshot
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12,
        $13, $14,
        $15, $16, $17, $18,
        $19, $20, $21, 0, $22,
        $23, $24,
        $25, $26, $27, $28
      ) RETURNING *`,
      [
        tripId,
        customerId,
        assignedCap?.user_id ?? null,
        input.vehicleId,
        bookingType,
        input.bookingFor ?? 'self',
        input.pickupAddress,
        input.dropAddress,
        pickupLat,
        pickupLng,
        dropLat,
        dropLng,
        initialStatus,
        inferredMethod,
        input.quotedFareInr,
        uncoveredFareInr,
        input.promoCode ?? null,
        distanceKm,
        appliedPassId,
        coverageStatus,
        coveredKm,
        uncoveredFareInr,
        input.scheduledDateIso ?? null,
        input.scheduledTimeLabel ?? null,
        assignedCap?.full_name ?? null,
        assignedCap?.phone ?? null,
        assignedCap?.rating ?? null,
        assignedCap?.plate_number ?? null,
      ]
    );

    if (input.stops?.length) {
      for (let i = 0; i < Math.min(2, input.stops.length); i++) {
        await client.query(
          `INSERT INTO trip_stops (id, trip_id, stop_order, address) VALUES ($1, $2, $3, $4)`,
          [generatePrefixedId('STP'), tripId, i + 1, input.stops[i]]
        );
      }
    }

    if (assignedCap) {
      await client.query(
        `INSERT INTO ride_otps (
          id, ride_id, booking_type, pass_id, scheduled_date_iso, journey_slot, assigned_rider_id,
          otp_code, status, attempts_used, max_attempts, expires_at
        ) VALUES ($1, $2, $3, $4, '', '', $5, $6, 'active', 0, 5, $7)`,
        [
          generatePrefixedId('OTP'),
          tripId,
          bookingType,
          appliedPassId,
          assignedCap.user_id,
          generateFourDigitOtp(),
          new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        ]
      );
    }

    return inserted.rows[0];
  });

  const passes = appliedPassId ? await listDistancePasses(customerId) : [];
  const updatedPass = appliedPassId ? passes.find((p) => p.id === appliedPassId) ?? null : null;

  return {
    trip: toTripDto(tripRow, input.stops ?? []),
    updatedPass,
  };
}

export async function listCustomerTrips(customerId: string, statusFilter?: string) {
  const res = await query<TripRow>(
    statusFilter
      ? 'SELECT * FROM trips WHERE customer_id = $1 AND status = $2 ORDER BY created_at DESC'
      : 'SELECT * FROM trips WHERE customer_id = $1 ORDER BY created_at DESC',
    statusFilter ? [customerId, statusFilter] : [customerId]
  );

  return res.rows.map((r) => toTripDto(r));
}

export async function getTripById(customerId: string, tripId: string) {
  const res = await query<TripRow>('SELECT * FROM trips WHERE id = $1 AND customer_id = $2', [
    tripId,
    customerId,
  ]);
  const trip = res.rows[0];
  if (!trip) throw new NotFoundError('Trip not found.');

  const stopsRes = await query<{ address: string }>(
    'SELECT address FROM trip_stops WHERE trip_id = $1 ORDER BY stop_order ASC',
    [tripId]
  );

  return toTripDto(
    trip,
    stopsRes.rows.map((s) => s.address)
  );
}

export async function completeRide(
  rideId: string,
  input: { actualDistanceKm?: number; idempotencyKey: string }
) {
  return withTransaction(async (client) => {
    const tripRes = await client.query<TripRow>(
      `SELECT * FROM trips WHERE id = $1 ${forUpdateClause()}`,
      [rideId]
    );
    const trip = tripRes.rows[0];
    if (!trip) {
      throw new NotFoundError('Trip not found.');
    }
    if (trip.status === 'cancelled') {
      throw new ConflictError('Cancelled trips cannot be completed.');
    }

    const actualDistanceKm = Math.max(
      0.5,
      input.actualDistanceKm ?? Number(trip.route_distance_km)
    );

    let updatedPass = null;
    let deductedDistanceKm = Number(trip.deducted_distance_km ?? 0);
    let duplicatePrevented = false;

    if (trip.booking_type === 'distance_pass' && trip.pass_id) {
      const deduction = await applyDistancePassDeductionInTx(client, {
        tripId: trip.id,
        passId: trip.pass_id,
        actualDistanceKm,
        idempotencyKey: input.idempotencyKey,
      });
      updatedPass = deduction.updatedPass;
      deductedDistanceKm = deduction.deductedDistanceKm;
      duplicatePrevented = deduction.duplicatePrevented;
    }

    if (trip.status !== 'completed') {
      // Settle customer wallet debit if paying remaining fare with wallet
      const payableInr = Number(trip.final_fare_inr);
      if (trip.payment_method_type === 'wallet' && payableInr > 0) {
        const wal = await client.query<{ id: string; balance_inr: string }>(
          `SELECT id, balance_inr FROM wallet_accounts
           WHERE user_id = $1 AND account_scope = 'customer' ${forUpdateClause()}`,
          [trip.customer_id]
        );
        const wallet = wal.rows[0];
        if (wallet && Number(wallet.balance_inr) >= payableInr) {
          await client.query(
            'UPDATE wallet_accounts SET balance_inr = balance_inr - $1, updated_at = NOW() WHERE id = $2',
            [payableInr, wallet.id]
          );
          await client.query(
            `INSERT INTO wallet_transactions (id, wallet_id, tx_type, category, title, amount_inr, reference_id, idempotency_key)
             VALUES ($1, $2, 'debit', 'ride', $3, $4, $5, $6)
             ON CONFLICT (idempotency_key) DO NOTHING`,
            [
              generatePrefixedId('TX'),
              wallet.id,
              `Ride ${trip.pickup_address} -> ${trip.drop_address}`,
              payableInr,
              trip.id,
              `cust-${input.idempotencyKey}`,
            ]
          );
        }
      }

      // Settle Captain earning ledger (10% fee unless ₹29 daily ₹0-commission Access Pass active)
      if (trip.rider_id) {
        const passRes = await client.query<{ id: string }>(
          `SELECT id FROM rider_access_passes
           WHERE rider_user_id = $1 AND expires_at > NOW() LIMIT 1`,
          [trip.rider_id]
        );
        const accessPassApplied = (passRes.rowCount ?? 0) > 0;
        const baseFare = Number(trip.quoted_fare_inr);
        const bonusInr = 0;
        const platformFee = accessPassApplied ? 0 : Math.round(baseFare * 0.1 * 100) / 100;
        const netEarning = Math.max(0, baseFare + bonusInr - platformFee);

        await client.query(
          `INSERT INTO rider_orders_ledger (
            id, rider_user_id, trip_id, base_fare_inr, bonus_inr, platform_fee_inr, net_earning_inr, access_pass_applied
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (trip_id) DO NOTHING`,
          [
            generatePrefixedId('ORD'),
            trip.rider_id,
            trip.id,
            baseFare,
            bonusInr,
            platformFee,
            netEarning,
            accessPassApplied,
          ]
        );

        const capWal = await client.query<{ id: string }>(
          `SELECT id FROM wallet_accounts WHERE user_id = $1 AND account_scope = 'captain' ${forUpdateClause()}`,
          [trip.rider_id]
        );
        if (capWal.rows[0]) {
          await client.query(
            'UPDATE wallet_accounts SET balance_inr = balance_inr + $1, updated_at = NOW() WHERE id = $2',
            [netEarning, capWal.rows[0].id]
          );
          await client.query(
            `INSERT INTO wallet_transactions (id, wallet_id, tx_type, category, title, amount_inr, reference_id, idempotency_key)
             VALUES ($1, $2, 'credit', 'earning', $3, $4, $5, $6)
             ON CONFLICT (idempotency_key) DO NOTHING`,
            [
              generatePrefixedId('TX'),
              capWal.rows[0].id,
              `Trip Payout (${trip.id})`,
              netEarning,
              trip.id,
              `cap-${input.idempotencyKey}`,
            ]
          );
        }

        await client.query(
          'UPDATE rider_profiles SET total_trips = total_trips + 1, updated_at = NOW() WHERE user_id = $1',
          [trip.rider_id]
        );
      }

      await client.query(
        'UPDATE users SET total_rides = total_rides + 1, updated_at = NOW() WHERE id = $1',
        [trip.customer_id]
      );
    }

    const updatedTripRes = await client.query<TripRow>(
      `UPDATE trips
       SET status = 'completed',
           actual_distance_km = $1,
           deducted_distance_km = $2,
           completed_at = COALESCE(completed_at, NOW()),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [actualDistanceKm, deductedDistanceKm, trip.id]
    );

    return {
      trip: toTripDto(updatedTripRes.rows[0]),
      updatedPass,
      deductedDistanceKm,
      duplicatePrevented,
    };
  });
}

export async function cancelRideWithoutDeduction(rideId: string, reason: string) {
  return withTransaction(async (client) => {
    const tripRes = await client.query<TripRow>(
      `SELECT * FROM trips WHERE id = $1 ${forUpdateClause()}`,
      [rideId]
    );
    const trip = tripRes.rows[0];
    if (!trip) {
      throw new NotFoundError('Trip not found.');
    }
    if (trip.status === 'completed') {
      throw new ConflictError('Completed rides cannot be cancelled.');
    }

    await client.query(
      `UPDATE trips
       SET status = 'cancelled', cancel_reason = $1, deducted_distance_km = 0, cancelled_at = NOW(), updated_at = NOW()
       WHERE id = $2`,
      [reason, rideId]
    );

    await client.query(
      `UPDATE ride_otps SET status = 'invalidated' WHERE ride_id = $1 AND status = 'active'`,
      [rideId]
    );

    return {
      tripId: rideId,
      status: 'cancelled' as const,
      deductedDistanceKm: 0 as const,
    };
  });
}

export async function updateTripDrop(customerId: string, rideId: string, dropAddress: string) {
  const res = await query<TripRow>(
    `UPDATE trips SET drop_address = $1, updated_at = NOW()
     WHERE id = $2 AND customer_id = $3 AND status IN ('searching', 'accepted', 'in_progress')
     RETURNING *`,
    [dropAddress, rideId, customerId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError('Active trip not found or cannot change destination.');
  }
  return toTripDto(res.rows[0]);
}

export async function rateTrip(
  customerId: string,
  rideId: string,
  input: { rating: number; feedback?: string }
) {
  if (input.rating < 1 || input.rating > 5) {
    throw new BadRequestError('Rating must be between 1 and 5.');
  }
  const res = await query<TripRow>(
    `UPDATE trips
     SET customer_rating = $1, customer_feedback = $2, updated_at = NOW()
     WHERE id = $3 AND customer_id = $4
     RETURNING *`,
    [input.rating, input.feedback ?? null, rideId, customerId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError('Trip not found.');
  }
  return toTripDto(res.rows[0]);
}
