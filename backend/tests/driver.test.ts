import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { query } from '../src/config/db.js';
import { initInMemoryTestDb } from './setupTestDb.js';

let app: ReturnType<typeof createApp>;
let captainToken = '';
let colleagueToken = '';

beforeAll(async () => {
  await initInMemoryTestDb();
  app = createApp();

  const capLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'vikram@ultrarapido.in',
    password: 'rapido123',
    role: 'captain',
  });
  expect(capLogin.status).toBe(200);
  captainToken = capLogin.body.accessToken;

  const colLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'ramesh@ultrarapido.in',
    password: 'rapido123',
    role: 'captain',
  });
  expect(colLogin.status).toBe(200);
  colleagueToken = colLogin.body.accessToken;
});

describe('Ultra Rapido Driver / Captain Backend Integration Suite', () => {
  it('returns healthy DB status on GET /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('ultra-rapido-driver-backend');
  });

  it('handles 3-step Captain KYC onboarding validation, vehicle registration, and status tracking', async () => {
    const underage = await request(app).post('/api/v1/rider/onboarding/applications').send({
      firstName: 'Young',
      lastName: 'Rider',
      dob: '01/01/2015',
      email: 'young.driver@example.com',
      phone: '9988776655',
    });
    expect(underage.status).toBe(400);

    const appRes = await request(app).post('/api/v1/rider/onboarding/applications').send({
      firstName: 'Mahesh',
      lastName: 'Kumar',
      dob: '14/05/1995',
      email: 'mahesh.captain@example.com',
      phone: '9988776644',
      city: 'Srikakulam, AP',
    });
    expect(appRes.status).toBe(201);
    expect(appRes.body.kycStatus).toBe('pending_verification');

    const vehRes = await request(app)
      .post('/api/v1/rider/onboarding/vehicle')
      .set('Authorization', `Bearer ${appRes.body.accessToken}`)
      .send({
        vehicleCategory: 'bike',
        make: 'Honda',
        model: 'Unicorn',
        plateNumber: 'AP30XY9988',
        color: 'Black',
        manufactureYear: 2022,
      });
    expect(vehRes.status).toBe(201);

    const statusRes = await request(app).get(
      `/api/v1/rider/onboarding/status/${appRes.body.applicationId}`
    );
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.vehicle.plate_number).toBe('AP30XY9988');
  });

  it('manages captain dashboard availability, atomic ride acceptance race protection, OTP start & completion', async () => {
    const avail = await request(app)
      .patch('/api/v1/rider/availability')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ isOnline: true, currentHubId: 'hub-1' });
    expect(avail.status).toBe(200);
    expect(avail.body.currentHubId).toBe('hub-1');

    // Insert a searching ride request in DB for driver dispatch verification
    await query(
      `INSERT INTO trips (
        id, customer_id, vehicle_id, booking_type, pickup_address, drop_address,
        status, payment_method_type, quoted_fare_inr, final_fare_inr, route_distance_km
      ) VALUES (
        'TRP-DISPATCH-1', 'usr-101', 'bike', 'standard', 'APHB Colony', 'RTC Complex',
        'searching', 'cash', 120, 120, 4.5
      )`
    );

    const accept1 = await request(app)
      .post('/api/v1/rider/requests/TRP-DISPATCH-1/accept')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(accept1.status).toBe(200);
    expect(accept1.body.accepted).toBe(true);

    // Second captain attempting to accept the same ride must receive 409 conflict
    const accept2 = await request(app)
      .post('/api/v1/rider/requests/TRP-DISPATCH-1/accept')
      .set('Authorization', `Bearer ${colleagueToken}`);
    expect(accept2.status).toBe(409);

    // Fetch generated OTP from DB and verify wrong captain -> 403, valid captain -> 200
    const otpRow = await query<{ otp_code: string }>(
      `SELECT otp_code FROM ride_otps WHERE ride_id = 'TRP-DISPATCH-1' AND status = 'active' LIMIT 1`
    );
    const otpCode = otpRow.rows[0].otp_code;

    const wrongCap = await request(app).post('/api/v1/rides/TRP-DISPATCH-1/verify-otp').send({
      otp: otpCode,
      riderId: 'col-1',
      bookingType: 'standard',
    });
    expect(wrongCap.status).toBe(403);

    const okStart = await request(app).post('/api/v1/rides/TRP-DISPATCH-1/verify-otp').send({
      otp: otpCode,
      riderId: 'cap-1',
      bookingType: 'standard',
    });
    expect(okStart.status).toBe(200);
    expect(okStart.body.verified).toBe(true);
    expect(okStart.body.rideStatus).toBe('in_progress');

    // Re-verifying started ride returns 409
    const duplicateStart = await request(app).post('/api/v1/rides/TRP-DISPATCH-1/verify-otp').send({
      otp: otpCode,
      riderId: 'cap-1',
      bookingType: 'standard',
    });
    expect(duplicateStart.status).toBe(409);

    const complete = await request(app)
      .post('/api/v1/rider/rides/TRP-DISPATCH-1/complete')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ actualDistanceKm: 4.5, idempotencyKey: 'drv-complete-1' });
    expect(complete.status).toBe(200);
    expect(complete.body.trip.status).toBe('completed');
  });

  it('handles OTP retry lockout (422 -> 429) and Route Pass substitute handover invalidating old rider OTP', async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const dailyRideId = `RP-act-pass-1-${todayIso}-morning`;

    await query(
      `INSERT INTO route_pass_daily_rides (
        id, pass_id, scheduled_date_iso, scheduled_time_label, journey_slot, assigned_rider_id, status
      ) VALUES ($1, 'act-pass-1', $2, '09:00 AM', 'morning', 'cap-1', 'upcoming')
      ON CONFLICT (id) DO NOTHING`,
      [dailyRideId, todayIso]
    );
    await query(
      `INSERT INTO ride_otps (
        id, ride_id, booking_type, pass_id, scheduled_date_iso, journey_slot, assigned_rider_id,
        otp_code, status, attempts_used, max_attempts, expires_at
      ) VALUES ($1, $2, 'route_pass', 'act-pass-1', $3, 'morning', 'cap-1', '4321', 'active', 0, 5, $4)`,
      ['OTP-DRV-RP-1', dailyRideId, todayIso, new Date(Date.now() + 86400000).toISOString()]
    );

    const reassign = await request(app)
      .post('/api/v1/rider/passes/reassignment')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        rideId: dailyRideId,
        passId: 'act-pass-1',
        mode: 'colleague',
        targetRiderId: 'col-1',
        reason: 'Scheduled bike maintenance',
      });
    expect(reassign.status).toBe(200);
    expect(reassign.body.newAssignedRiderId).toBe('col-1');
    expect(reassign.body.oldOtpInvalidated).toBe(true);

    // Old captain cap-1 must fail with 403
    const oldCap = await request(app).post(`/api/v1/rides/${dailyRideId}/verify-otp`).send({
      otp: '4321',
      riderId: 'cap-1',
      bookingType: 'route_pass',
      passId: 'act-pass-1',
      scheduledDateIso: todayIso,
      journeySlot: 'morning',
    });
    expect(oldCap.status).toBe(403);

    // Colleague tries 5 bad OTPs -> locks with 429
    const freshOtpRes = await query<{ otp_code: string }>(
      `SELECT otp_code FROM ride_otps WHERE ride_id = $1 AND assigned_rider_id = 'col-1' AND status = 'active' LIMIT 1`,
      [dailyRideId]
    );
    const badOtp = freshOtpRes.rows[0].otp_code === '0000' ? '9999' : '0000';
    for (let i = 1; i <= 4; i++) {
      const attempt = await request(app).post(`/api/v1/rides/${dailyRideId}/verify-otp`).send({
        otp: badOtp,
        riderId: 'col-1',
        bookingType: 'route_pass',
        passId: 'act-pass-1',
        scheduledDateIso: todayIso,
        journeySlot: 'morning',
      });
      expect(attempt.status).toBe(422);
    }
    const locked = await request(app).post(`/api/v1/rides/${dailyRideId}/verify-otp`).send({
      otp: badOtp,
      riderId: 'col-1',
      bookingType: 'route_pass',
      passId: 'act-pass-1',
      scheduledDateIso: todayIso,
      journeySlot: 'morning',
    });
    expect(locked.status).toBe(429);
    expect(locked.body.status).toBe('locked');
  });

  it('supports Captain ₹29 Access Pass, earnings orders, min-₹100 withdrawals, profile, ID card, notifications & tickets', async () => {
    const accessPass = await request(app)
      .post('/api/v1/rider/access-pass/activate')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(accessPass.status).toBe(201);
    expect(accessPass.body.active).toBe(true);

    const earnings = await request(app)
      .get('/api/v1/rider/earnings?period=today')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(earnings.status).toBe(200);
    expect(earnings.body.accessPassActive).toBe(true);

    const badWithdraw = await request(app)
      .post('/api/v1/rider/wallet/withdraw')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ amountInr: 75, payoutMethod: 'upi', destinationLabel: 'vikram@upi' });
    expect(badWithdraw.status).toBe(400);

    const okWithdraw = await request(app)
      .post('/api/v1/rider/wallet/withdraw')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ amountInr: 200, payoutMethod: 'upi', destinationLabel: 'vikram@upi' });
    expect(okWithdraw.status).toBe(201);
    expect(okWithdraw.body.status).toBe('processed');

    const idCard = await request(app)
      .get('/api/v1/rider/id-card')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(idCard.status).toBe(200);
    expect(idCard.body.captainCode).toBe('RP-CAP-8942');

    const ticket = await request(app)
      .post('/api/v1/rider/tickets')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ topic: 'Payout timing inquiry', description: 'Checking UPI settlement timeline' });
    expect(ticket.status).toBe(201);
    expect(ticket.body.role_scope).toBe('captain');
  });
});
