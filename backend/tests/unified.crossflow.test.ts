import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';

let testDb: UnifiedTestDbHandle;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();
});

afterAll(async () => {
  await testDb?.close();
});

describe('Unified Customer <-> Driver Cross-Flow Integration (Single ultra_rapido DB)', () => {
  it('connects Customer ride booking -> Driver discovery & OTP trip lifecycle -> Unified settlement & ratings', async () => {
    const custLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'customer',
    });
    expect(custLogin.status).toBe(200);
    const customerToken = custLogin.body.accessToken as string;

    const drvLogin = await request(app).post('/api/driver/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(drvLogin.status).toBe(200);
    const driverToken = drvLogin.body.accessToken as string;

    const bookingRes = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'Madhapur Pillar 1750, Hyderabad',
        dropAddress: 'IKEA Mindspace, Hitech City',
        pickupLat: 17.4486,
        pickupLng: 78.3908,
        dropLat: 17.439,
        dropLng: 78.374,
        vehicleId: 'bike',
        paymentMethodId: 'pm-wallet',
        quotedFareInr: 72,
      });
    expect(bookingRes.status).toBe(201);
    const rideId = bookingRes.body.id as string;
    expect(bookingRes.body.otpCode).toMatch(/^\d{4}$/);

    // Captain sees the live Customer booking directly from unified rides table
    const requestsRes = await request(app)
      .get('/api/driver/rides/requests')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(requestsRes.status).toBe(200);
    expect(
      (requestsRes.body.requests as Array<{ id: string }>).some((r) => r.id === rideId)
    ).toBe(true);

    // Captain accepts & marks arrived
    const acceptRes = await request(app)
      .post(`/api/driver/rides/${rideId}/accept`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.status).toBe('accepted');

    // Customer sees Captain details and retrieves encrypted boarding OTP
    const custTripRes = await request(app)
      .get(`/api/v1/rides/${rideId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custTripRes.status).toBe(200);
    expect(custTripRes.body.captainName).toBe('Vikram Singh');

    const custOtpRes = await request(app)
      .get(`/api/v1/rides/${rideId}/otp`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custOtpRes.status).toBe(200);
    expect(custOtpRes.body.otpCode).toBe(bookingRes.body.otpCode);

    const arrivedRes = await request(app)
      .post(`/api/driver/rides/${rideId}/arrived`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(arrivedRes.status).toBe(200);

    // Captain verifies OTP & streams GPS
    const verifyOtpRes = await request(app)
      .post(`/api/driver/rides/${rideId}/verify-otp`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ otp: custOtpRes.body.otpCode });
    expect(verifyOtpRes.status).toBe(200);
    expect(verifyOtpRes.body.ride.status).toBe('in_progress');

    const gpsRes = await request(app)
      .post(`/api/driver/rides/${rideId}/location`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ latitude: 17.445, longitude: 78.382, heading: 90, speedKmh: 34 });
    expect(gpsRes.status).toBe(201);

    // Captain completes ride -> Customer & Driver wallets + ledger settled in one transaction
    const completeRes = await request(app)
      .post(`/api/driver/rides/${rideId}/complete`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        actualDistanceKm: 4.5,
        actualDurationMins: 14,
        waitingMinutes: 1,
        idempotencyKey: `cross-complete-${rideId}`,
      });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.ride.status).toBe('completed');
    expect(completeRes.body.driverEarning).toBeTruthy();

    // Customer rates Captain -> immediately reflected in Captain ratings summary
    const rateRes = await request(app)
      .post(`/api/v1/rides/${rideId}/rate`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 5, feedback: 'Super punctual and safe Captain!' });
    expect(rateRes.status).toBe(200);

    const drvRatingsRes = await request(app)
      .get('/api/driver/ratings')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(drvRatingsRes.status).toBe(200);
    expect(
      (drvRatingsRes.body.reviews as Array<{ rideId: string }>).some(
        (r) => r.rideId === rideId
      )
    ).toBe(true);
  });

  it('prevents cross-role portal abuse between Customer and Driver accounts', async () => {
    const drvOnCustPortal = await request(app).post('/api/v1/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'captain123',
      role: 'customer',
    });
    expect(drvOnCustPortal.status).toBe(403);

    const custOnDrvPortal = await request(app).post('/api/driver/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(custOnDrvPortal.status).toBe(403);
  });
});
