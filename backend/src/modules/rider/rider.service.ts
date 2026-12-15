import {
  RIDER_ZONE_HUBS,
  SUPPORTED_LANGUAGES,
  VEHICLE_PRICING_CATALOG,
  type VehicleId,
} from '../../config/catalog.js';
import { forUpdateClause, query, withTransaction } from '../../config/db.js';
import { signAccessToken } from '../../middlewares/auth.js';
import { generateFourDigitOtp, generatePrefixedId, hashPassword } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { deriveRoutePassStatus, type RoutePassRow } from '../passes/routePass.service.js';

function validateAgeAtLeast18(dobStr: string): boolean {
  const m = dobStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const day = Number(m[1]);
  const month = Number(m[2]) - 1;
  const year = Number(m[3]);
  const dob = new Date(year, month, day);
  if (dob.getFullYear() !== year || dob.getMonth() !== month || dob.getDate() !== day) {
    return false;
  }
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const mDiff = today.getMonth() - dob.getMonth();
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 18;
}

export async function submitRiderApplication(input: {
  firstName: string;
  lastName: string;
  dob: string;
  email: string;
  phone: string;
  password: string;
  city?: string;
  avatarUrl?: string;
}) {
  if (!validateAgeAtLeast18(input.dob)) {
    throw new BadRequestError('Captain applicant must be at least 18 years old (DD/MM/YYYY).');
  }

  const normalizedPhone = input.phone.replace(/[\s-]/g, '');
  const normalizedEmail = input.email.trim().toLowerCase();
  const fullName = `${input.firstName.trim()} ${input.lastName.trim()}`;

  const existing = await query<{ id: string }>(
    'SELECT id FROM users WHERE LOWER(email) = $1 OR phone = $2',
    [normalizedEmail, normalizedPhone]
  );
  if (existing.rowCount && existing.rowCount > 0) {
    throw new ConflictError('An account with this email or phone already exists.');
  }

  const userId = generatePrefixedId('cap');
  const captainCode = `RP-CAP-${Math.floor(1000 + Math.random() * 9000)}`;
  const referralCode = `${input.firstName.trim().toUpperCase().slice(0, 6)}${Math.floor(1000 + Math.random() * 9000)}`;
  const appId = generatePrefixedId('APP');
  const passwordHash = await hashPassword(input.password);

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO users (id, full_name, email, phone, password_hash, role_default, avatar_url)
       VALUES ($1, $2, $3, $4, $5, 'captain', $6)`,
      [userId, fullName, normalizedEmail, normalizedPhone, passwordHash, input.avatarUrl ?? null]
    );
    await client.query('INSERT INTO user_settings (user_id) VALUES ($1)', [userId]);
    await client.query(
      `INSERT INTO rider_profiles (user_id, captain_code, dob, city, kyc_status, is_online, referral_code)
       VALUES ($1, $2, $3, $4, 'pending_verification', FALSE, $5)`,
      [userId, captainCode, input.dob, input.city ?? 'Srikakulam, AP', referralCode]
    );
    await client.query(
      `INSERT INTO rider_applications (id, application_code, rider_user_id, status)
       VALUES ($1, $2, $3, 'pending_verification')`,
      [generatePrefixedId('RAP'), appId, userId]
    );
    await client.query(
      `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
       VALUES ($1, $2, 'captain', 0)`,
      [generatePrefixedId('wal'), userId]
    );
    for (const key of ['bike_taxi', 'ultra_pass_commutes', 'parcel_delivery', 'auto_cab_upgrades']) {
      await client.query(
        `INSERT INTO rider_services (id, rider_user_id, service_key, enabled)
         VALUES ($1, $2, $3, TRUE)`,
        [generatePrefixedId('svc'), userId, key]
      );
    }
  });

  const accessToken = signAccessToken({
    userId,
    role: 'captain',
    email: normalizedEmail,
    phone: normalizedPhone,
    captainCode,
  });

  return {
    applicationId: appId,
    riderUserId: userId,
    captainCode,
    kycStatus: 'pending_verification',
    accessToken,
  };
}

export async function upsertRiderDocument(
  riderUserId: string,
  input: {
    docType: 'drivingLicence' | 'vehicleRc' | 'aadhaarCard' | 'panCard' | 'profilePhoto';
    fileUrl: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  }
) {
  const existing = await query<{ id: string }>(
    'SELECT id FROM rider_documents WHERE rider_user_id = $1 AND doc_type = $2',
    [riderUserId, input.docType]
  );

  if (existing.rowCount && existing.rowCount > 0) {
    const updated = await query(
      `UPDATE rider_documents
       SET file_url = $1, file_name = $2, mime_type = $3, file_size_bytes = $4,
           verification_status = 'pending', uploaded_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [input.fileUrl, input.fileName, input.mimeType, input.fileSizeBytes, existing.rows[0].id]
    );
    return updated.rows[0];
  }

  const inserted = await query(
    `INSERT INTO rider_documents (
      id, rider_user_id, doc_type, file_url, file_name, mime_type, file_size_bytes
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *`,
    [
      generatePrefixedId('DOC'),
      riderUserId,
      input.docType,
      input.fileUrl,
      input.fileName,
      input.mimeType,
      input.fileSizeBytes,
    ]
  );
  return inserted.rows[0];
}

export async function upsertRiderVehicle(
  riderUserId: string,
  input: {
    vehicleCategory: VehicleId;
    make: string;
    model: string;
    plateNumber: string;
    color: string;
    manufactureYear: number;
    images?: { frontView?: string; sideView?: string; rearView?: string };
  }
) {
  const curYear = new Date().getFullYear();
  if (input.manufactureYear < 2008 || input.manufactureYear > curYear + 1) {
    throw new BadRequestError(`Vehicle manufacture year must be between 2008 and ${curYear + 1}.`);
  }

  const normalizedPlate = input.plateNumber.trim().toUpperCase();
  const existing = await query<{ id: string }>(
    'SELECT id FROM vehicles WHERE rider_user_id = $1 AND is_active = TRUE LIMIT 1',
    [riderUserId]
  );

  if (existing.rowCount && existing.rowCount > 0) {
    const updated = await query(
      `UPDATE vehicles
       SET vehicle_category = $1, make = $2, model = $3, plate_number = $4, color = $5,
           manufacture_year = $6, images_json = $7::jsonb, updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        input.vehicleCategory,
        input.make,
        input.model,
        normalizedPlate,
        input.color,
        input.manufactureYear,
        JSON.stringify(input.images ?? {}),
        existing.rows[0].id,
      ]
    );
    return updated.rows[0];
  }

  const inserted = await query(
    `INSERT INTO vehicles (
      id, rider_user_id, vehicle_category, make, model, plate_number, color, manufacture_year, is_active, images_json
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9::jsonb)
    RETURNING *`,
    [
      generatePrefixedId('veh'),
      riderUserId,
      input.vehicleCategory,
      input.make,
      input.model,
      normalizedPlate,
      input.color,
      input.manufactureYear,
      JSON.stringify(input.images ?? {}),
    ]
  );
  return inserted.rows[0];
}

export async function getApplicationStatus(applicationCode: string) {
  const appRes = await query(
    `SELECT ra.*, rp.captain_code, rp.kyc_status
     FROM rider_applications ra
     JOIN rider_profiles rp ON rp.user_id = ra.rider_user_id
     WHERE ra.application_code = $1 OR ra.id = $1`,
    [applicationCode]
  );
  const app = appRes.rows[0];
  if (!app) throw new NotFoundError('Rider application not found.');

  const docs = await query('SELECT doc_type, verification_status, uploaded_at FROM rider_documents WHERE rider_user_id = $1', [
    app.rider_user_id,
  ]);
  const veh = await query('SELECT vehicle_category, plate_number, make, model FROM vehicles WHERE rider_user_id = $1', [
    app.rider_user_id,
  ]);

  return {
    applicationId: app.application_code,
    captainCode: app.captain_code,
    kycStatus: app.kyc_status,
    submittedAtIso: app.submitted_at,
    uploadedDocuments: docs.rows,
    vehicle: veh.rows[0] ?? null,
  };
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '******';
  return `${digits.slice(0, 2)}****${digits.slice(-4)}`;
}

export async function getRiderDashboard(riderUserId: string) {
  const profileRes = await query(
    `SELECT rp.*, u.full_name, u.phone FROM rider_profiles rp
     JOIN users u ON u.id = rp.user_id
     WHERE rp.user_id = $1`,
    [riderUserId]
  );
  const profile = profileRes.rows[0];
  if (!profile) throw new NotFoundError('Captain profile not found.');

  const incomingRes = await query(
    `SELECT t.*, u.full_name AS customer_name, u.phone AS customer_phone, u.customer_rating
     FROM trips t
     JOIN users u ON u.id = t.customer_id
     WHERE t.status = 'searching'
     ORDER BY t.created_at DESC LIMIT 20`
  );

  const myRidesRes = await query(
    `SELECT t.*, u.full_name AS customer_name, u.phone AS customer_phone, u.customer_rating
     FROM trips t
     JOIN users u ON u.id = t.customer_id
     WHERE t.rider_id = $1
     ORDER BY t.created_at DESC LIMIT 50`,
    [riderUserId]
  );

  const walRes = await query<{ balance_inr: string }>(
    `SELECT balance_inr FROM wallet_accounts WHERE user_id = $1 AND account_scope = 'captain'`,
    [riderUserId]
  );

  const ordersRes = await query<{ net_earning_inr: string }>(
    `SELECT net_earning_inr FROM rider_orders_ledger
     WHERE rider_user_id = $1 AND settled_at >= CURRENT_DATE`,
    [riderUserId]
  );
  const todayEarningsInr = ordersRes.rows.reduce((sum, r) => sum + Number(r.net_earning_inr), 0);

  const formatRide = (r: Record<string, unknown>) => ({
    id: r.id,
    customerName: r.customer_name,
    customerRating: Number(r.customer_rating ?? 4.8),
    maskedPhone: maskPhone(String(r.customer_phone ?? '')),
    pickupAddress: r.pickup_address,
    dropAddress: r.drop_address,
    distanceKm: `${Number(r.route_distance_km ?? 5).toFixed(1)} km`,
    fareInr: Number(r.quoted_fare_inr ?? 0),
    paymentMode: r.booking_type === 'route_pass' || r.booking_type === 'distance_pass' ? 'Ultra Pass' : 'Cash',
    isPassRide: r.booking_type !== 'standard',
    vehicleId: r.vehicle_id,
    status: r.status,
    assignedRiderId: r.rider_id ?? undefined,
  });

  return {
    captain: {
      userId: riderUserId,
      fullName: profile.full_name,
      captainCode: profile.captain_code,
      isOnline: profile.is_online,
      currentHubId: profile.current_hub_id,
      rating: Number(profile.rating),
      totalTrips: profile.total_trips,
    },
    availableHubs: RIDER_ZONE_HUBS,
    walletBalanceInr: Number(walRes.rows[0]?.balance_inr ?? 0),
    todayEarningsInr,
    incomingRequests: incomingRes.rows.map(formatRide),
    assignedRides: myRidesRes.rows.map(formatRide),
  };
}

export async function updateRiderAvailability(
  riderUserId: string,
  input: { isOnline?: boolean; currentHubId?: string }
) {
  const existing = await query('SELECT is_online, current_hub_id FROM rider_profiles WHERE user_id = $1', [
    riderUserId,
  ]);
  if (existing.rowCount === 0) throw new NotFoundError('Captain profile not found.');

  const cur = existing.rows[0];
  const updated = await query(
    `UPDATE rider_profiles
     SET is_online = $1, current_hub_id = $2, updated_at = NOW()
     WHERE user_id = $3
     RETURNING is_online, current_hub_id`,
    [
      input.isOnline ?? cur.is_online,
      input.currentHubId ?? cur.current_hub_id,
      riderUserId,
    ]
  );

  return {
    isOnline: updated.rows[0].is_online,
    currentHubId: updated.rows[0].current_hub_id,
  };
}

export async function acceptRideRequest(riderUserId: string, rideId: string) {
  return withTransaction(async (client) => {
    const capRes = await client.query<{
      full_name: string;
      phone: string;
      rating: string;
      plate_number: string | null;
      kyc_status: string;
    }>(
      `SELECT u.full_name, u.phone, rp.rating, rp.kyc_status, v.plate_number
       FROM rider_profiles rp
       JOIN users u ON u.id = rp.user_id
       LEFT JOIN vehicles v ON v.rider_user_id = rp.user_id AND v.is_active = TRUE
       WHERE rp.user_id = $1 LIMIT 1`,
      [riderUserId]
    );
    const cap = capRes.rows[0];
    if (!cap) throw new NotFoundError('Captain profile not found.');
    if (cap.kyc_status !== 'approved') {
      throw new ForbiddenError('KYC must be approved before accepting ride requests.');
    }

    const tripRes = await client.query<{ id: string; status: string; booking_type: string; pass_id: string | null }>(
      `SELECT id, status, booking_type, pass_id FROM trips WHERE id = $1 ${forUpdateClause()}`,
      [rideId]
    );
    const trip = tripRes.rows[0];
    if (!trip) throw new NotFoundError('Ride request not found.');
    if (trip.status !== 'searching') {
      throw new ConflictError('Ride has already been accepted or closed.');
    }

    await client.query(
      `UPDATE trips
       SET rider_id = $1,
           status = 'accepted',
           captain_name_snapshot = $2,
           captain_phone_snapshot = $3,
           captain_rating_snapshot = $4,
           vehicle_plate_snapshot = $5,
           updated_at = NOW()
       WHERE id = $6`,
      [riderUserId, cap.full_name, cap.phone, cap.rating, cap.plate_number ?? 'AP 30 AB 4821', rideId]
    );

    await client.query(
      `UPDATE ride_otps SET status = 'invalidated' WHERE ride_id = $1 AND status = 'active'`,
      [rideId]
    );
    await client.query(
      `INSERT INTO ride_otps (
        id, ride_id, booking_type, pass_id, scheduled_date_iso, journey_slot, assigned_rider_id,
        otp_code, status, attempts_used, max_attempts, expires_at
      ) VALUES ($1, $2, $3, $4, '', '', $5, $6, 'active', 0, 5, $7)`,
      [
        generatePrefixedId('OTP'),
        rideId,
        trip.booking_type,
        trip.pass_id,
        riderUserId,
        generateFourDigitOtp(),
        new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      ]
    );

    return { accepted: true, rideId, status: 'accepted', assignedRiderId: riderUserId };
  });
}

export async function listRiderPassesAndColleagues(riderUserId: string) {
  const passesRes = await query<RoutePassRow & { customer_name: string }>(
    `SELECT rp.*, u.full_name AS customer_name
     FROM route_passes rp
     JOIN users u ON u.id = rp.customer_id
     WHERE rp.assigned_rider_id = $1 AND rp.status <> 'cancelled'
     ORDER BY rp.created_at DESC`,
    [riderUserId]
  );

  const dailyRidesRes = await query(
    `SELECT dr.*, rp.source_label, rp.destination_label, rp.vehicle_id, u.full_name AS customer_name
     FROM route_pass_daily_rides dr
     JOIN route_passes rp ON rp.id = dr.pass_id
     JOIN users u ON u.id = rp.customer_id
     WHERE dr.assigned_rider_id = $1 AND dr.status IN ('upcoming', 'in_progress')
     ORDER BY dr.scheduled_date_iso ASC, dr.scheduled_time_label ASC`,
    [riderUserId]
  );

  const colleaguesRes = await query(
    `SELECT rp.user_id AS id, u.full_name AS name, rp.rating,
            CONCAT(v.make, ' ', v.model, ' • ', v.plate_number) AS vehicle,
            rp.is_online
     FROM rider_profiles rp
     JOIN users u ON u.id = rp.user_id
     LEFT JOIN vehicles v ON v.rider_user_id = rp.user_id AND v.is_active = TRUE
     WHERE rp.user_id <> $1 AND rp.kyc_status = 'approved'
     ORDER BY rp.is_online DESC, rp.rating DESC
     LIMIT 10`,
    [riderUserId]
  );

  return {
    assignedPasses: passesRes.rows.map((p) => ({
      id: p.id,
      customerName: p.customer_name,
      tier: p.tier,
      vehicleId: p.vehicle_id,
      sourceLabel: p.source_label,
      destinationLabel: p.destination_label,
      ridesRemaining: p.rides_remaining,
      totalRides: p.total_rides,
      validUntilIso: p.valid_until_iso,
      passValidity: deriveRoutePassStatus(p),
    })),
    scheduledPassRides: dailyRidesRes.rows,
    eligibleColleagues: colleaguesRes.rows.map((c, i) => ({
      id: c.id,
      name: c.name,
      rating: Number(c.rating),
      vehicle: c.vehicle,
      distanceKm: Number((1.1 + i * 0.6).toFixed(1)),
      status: c.is_online ? 'Online nearby' : 'Available for pass',
    })),
  };
}

export async function requestPassReassignment(
  currentRiderId: string,
  input: {
    rideId: string;
    passId?: string;
    mode: 'colleague' | 'dispatcher';
    targetRiderId?: string;
    reason: string;
  }
) {
  return withTransaction(async (client) => {
    const drRes = await client.query<{
      id: string;
      pass_id: string;
      scheduled_date_iso: string;
      journey_slot: string;
      assigned_rider_id: string | null;
      status: string;
    }>(
      `SELECT id, pass_id, scheduled_date_iso, journey_slot, assigned_rider_id, status
       FROM route_pass_daily_rides
       WHERE id = $1 ${forUpdateClause()}`,
      [input.rideId]
    );
    const dailyRide = drRes.rows[0];
    if (!dailyRide) {
      throw new NotFoundError('Scheduled pass ride not found.');
    }
    if (dailyRide.assigned_rider_id && dailyRide.assigned_rider_id !== currentRiderId) {
      throw new ForbiddenError('Only the currently assigned captain can request reassignment.');
    }

    let nextRiderId: string | null = input.targetRiderId ?? null;
    if (!nextRiderId && input.mode === 'dispatcher') {
      const fallbackCap = await client.query<{ user_id: string }>(
        `SELECT user_id FROM rider_profiles
         WHERE user_id <> $1 AND kyc_status = 'approved'
         ORDER BY is_online DESC, rating DESC LIMIT 1`,
        [currentRiderId]
      );
      nextRiderId = fallbackCap.rows[0]?.user_id ?? null;
    }

    if (input.mode === 'colleague' && !nextRiderId) {
      throw new BadRequestError('targetRiderId is required for colleague handover.');
    }

    // Invalidate old rider's OTP so it can never be reused after reassignment
    await client.query(
      `UPDATE ride_otps SET status = 'invalidated'
       WHERE ride_id = $1 AND status = 'active'`,
      [dailyRide.id]
    );

    if (nextRiderId) {
      await client.query(
        `UPDATE route_pass_daily_rides SET assigned_rider_id = $1, updated_at = NOW() WHERE id = $2`,
        [nextRiderId, dailyRide.id]
      );

      await client.query(
        `INSERT INTO ride_otps (
          id, ride_id, booking_type, pass_id, scheduled_date_iso, journey_slot, assigned_rider_id,
          otp_code, status, attempts_used, max_attempts, expires_at
        ) VALUES ($1, $2, 'route_pass', $3, $4, $5, $6, $7, 'active', 0, 5, $8)`,
        [
          generatePrefixedId('OTP'),
          dailyRide.id,
          dailyRide.pass_id,
          dailyRide.scheduled_date_iso,
          dailyRide.journey_slot,
          nextRiderId,
          generateFourDigitOtp(),
          new Date(`${dailyRide.scheduled_date_iso}T23:59:59.999Z`).toISOString(),
        ]
      );
    }

    const assignmentStatus = nextRiderId ? 'reassigned' : 'reassignment_in_progress';
    await client.query(
      `INSERT INTO ride_assignment_history (
        id, ride_id, pass_id, from_rider_id, to_rider_id, mode, reason, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        generatePrefixedId('ASG'),
        dailyRide.id,
        dailyRide.pass_id,
        currentRiderId,
        nextRiderId,
        input.mode,
        input.reason,
        assignmentStatus,
      ]
    );

    const nextRiderRes = nextRiderId
      ? await client.query<{ full_name: string }>('SELECT full_name FROM users WHERE id = $1', [
          nextRiderId,
        ])
      : null;

    return {
      rideId: dailyRide.id,
      passId: dailyRide.pass_id,
      assignmentStatus,
      previousRiderId: currentRiderId,
      newAssignedRiderId: nextRiderId,
      newAssignedRiderName: nextRiderRes?.rows[0]?.full_name ?? null,
      customerPassPreserved: true,
      oldOtpInvalidated: true,
    };
  });
}

export async function getRiderEarningsAndOrders(riderUserId: string, period = 'today') {
  const walRes = await query<{ balance_inr: string }>(
    `SELECT balance_inr FROM wallet_accounts WHERE user_id = $1 AND account_scope = 'captain'`,
    [riderUserId]
  );

  const accessRes = await query<{ expires_at: string }>(
    `SELECT expires_at FROM rider_access_passes WHERE rider_user_id = $1 AND expires_at > NOW() ORDER BY expires_at DESC LIMIT 1`,
    [riderUserId]
  );

  const ordersRes = await query(
    `SELECT o.*, t.pickup_address, t.drop_address, t.vehicle_id, t.payment_method_type, t.booking_type
     FROM rider_orders_ledger o
     JOIN trips t ON t.id = o.trip_id
     WHERE o.rider_user_id = $1
     ORDER BY o.settled_at DESC LIMIT 100`,
    [riderUserId]
  );

  const totalNet = ordersRes.rows.reduce((sum, o) => sum + Number(o.net_earning_inr), 0);
  const totalFee = ordersRes.rows.reduce((sum, o) => sum + Number(o.platform_fee_inr), 0);

  return {
    period,
    walletBalanceInr: Number(walRes.rows[0]?.balance_inr ?? 0),
    accessPassActive: (accessRes.rowCount ?? 0) > 0,
    accessPassExpiresAtIso: accessRes.rows[0]?.expires_at ?? null,
    summary: {
      totalRides: ordersRes.rowCount ?? 0,
      netEarningsInr: Math.round(totalNet * 100) / 100,
      platformFeeInr: Math.round(totalFee * 100) / 100,
      dailyAccessFeeInr: 29,
      standardCommissionPercent: 10,
    },
    orders: ordersRes.rows.map((o) => ({
      id: o.id,
      tripId: o.trip_id,
      pickupAddress: o.pickup_address,
      dropAddress: o.drop_address,
      vehicleId: o.vehicle_id,
      baseFareInr: Number(o.base_fare_inr),
      bonusInr: Number(o.bonus_inr),
      platformFeeInr: Number(o.platform_fee_inr),
      netEarningInr: Number(o.net_earning_inr),
      accessPassApplied: o.access_pass_applied,
      settledAtIso: o.settled_at,
    })),
  };
}

export async function activateDailyZeroCommissionAccessPass(riderUserId: string) {
  const FEE = 29;
  return withTransaction(async (client) => {
    const walRes = await client.query<{ id: string; balance_inr: string }>(
      `SELECT id, balance_inr FROM wallet_accounts
       WHERE user_id = $1 AND account_scope = 'captain' ${forUpdateClause()}`,
      [riderUserId]
    );
    const wallet = walRes.rows[0];
    if (!wallet || Number(wallet.balance_inr) < FEE) {
      throw new BadRequestError('Insufficient captain wallet balance (₹29 required).');
    }

    await client.query(
      'UPDATE wallet_accounts SET balance_inr = balance_inr - $1, updated_at = NOW() WHERE id = $2',
      [FEE, wallet.id]
    );
    await client.query(
      `INSERT INTO wallet_transactions (id, wallet_id, tx_type, category, title, amount_inr)
       VALUES ($1, $2, 'debit', 'access_fee', '₹0 Commission Daily Access Pass', $3)`,
      [generatePrefixedId('TX'), wallet.id, FEE]
    );

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const passId = generatePrefixedId('ACC');
    await client.query(
      `INSERT INTO rider_access_passes (id, rider_user_id, fee_paid_inr, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [passId, riderUserId, FEE, expiresAt]
    );

    return {
      accessPassId: passId,
      feePaidInr: FEE,
      active: true,
      expiresAtIso: expiresAt,
    };
  });
}

export async function withdrawCaptainWallet(
  riderUserId: string,
  input: { amountInr: number; payoutMethod: 'upi' | 'bank'; destinationLabel: string }
) {
  if (input.amountInr < 100) {
    throw new BadRequestError('Minimum withdrawal amount is ₹100.');
  }

  return withTransaction(async (client) => {
    const walRes = await client.query<{ id: string; balance_inr: string }>(
      `SELECT id, balance_inr FROM wallet_accounts
       WHERE user_id = $1 AND account_scope = 'captain' ${forUpdateClause()}`,
      [riderUserId]
    );
    const wallet = walRes.rows[0];
    if (!wallet || Number(wallet.balance_inr) < input.amountInr) {
      throw new BadRequestError('Insufficient captain wallet balance for withdrawal.');
    }

    const updatedWal = await client.query<{ balance_inr: string }>(
      `UPDATE wallet_accounts
       SET balance_inr = balance_inr - $1, updated_at = NOW()
       WHERE id = $2
       RETURNING balance_inr`,
      [input.amountInr, wallet.id]
    );

    const withdrawalId = generatePrefixedId('WDR');
    await client.query(
      `INSERT INTO rider_withdrawals (id, rider_user_id, wallet_id, amount_inr, payout_method, destination_label, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'processed')`,
      [withdrawalId, riderUserId, wallet.id, input.amountInr, input.payoutMethod, input.destinationLabel]
    );

    await client.query(
      `INSERT INTO wallet_transactions (id, wallet_id, tx_type, category, title, amount_inr, reference_id)
       VALUES ($1, $2, 'debit', 'payout', $3, $4, $5)`,
      [
        generatePrefixedId('TX'),
        wallet.id,
        `Payout to ${input.payoutMethod.toUpperCase()} (${input.destinationLabel})`,
        input.amountInr,
        withdrawalId,
      ]
    );

    return {
      withdrawalId,
      amountInr: input.amountInr,
      status: 'processed',
      remainingBalanceInr: Number(updatedWal.rows[0].balance_inr),
    };
  });
}

export async function getRiderRateCardAndIncentives(riderUserId: string) {
  const rp = await query<{ total_trips: number; referral_code: string }>(
    'SELECT total_trips, referral_code FROM rider_profiles WHERE user_id = $1',
    [riderUserId]
  );
  const trips = rp.rows[0]?.total_trips ?? 0;

  return {
    rateCard: Object.values(VEHICLE_PRICING_CATALOG),
    referralCode: rp.rows[0]?.referral_code ?? 'CAPTAIN100',
    incentives: [
      {
        id: 'inc-daily-10',
        title: 'Daily Sprint Bonus',
        targetRides: 10,
        completedRides: Math.min(10, trips),
        rewardInr: 150,
      },
      {
        id: 'inc-weekly-50',
        title: 'Weekly Pro Streak',
        targetRides: 50,
        completedRides: Math.min(50, trips),
        rewardInr: 800,
      },
    ],
    supportedLanguages: SUPPORTED_LANGUAGES,
  };
}
