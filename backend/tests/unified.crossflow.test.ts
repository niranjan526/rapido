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

  it('allows same-email Customer and Captain dual-role login while enforcing session RBAC, refresh isolation & self-ride guard', async () => {
    // Wrong password still rejected with 401
    const wrongPass = await request(app).post('/api/v1/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'captain123',
      role: 'customer',
    });
    expect(wrongPass.status).toBe(401);

    // Seeded Captain signs into Customer portal with same email -> receives customer session
    const drvOnCustPortal = await request(app).post('/api/v1/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'rapido123',
      role: 'customer',
    });
    expect(drvOnCustPortal.status).toBe(200);
    expect(drvOnCustPortal.body.user.role).toBe('customer');
    const vikramCustToken = drvOnCustPortal.body.accessToken as string;
    const vikramCustRefresh = drvOnCustPortal.body.refreshToken as string;

    const custMe = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${vikramCustToken}`);
    expect(custMe.status).toBe(200);
    expect(custMe.body.role).toBe('customer');

    // Customer-scoped token cannot hit captain endpoints
    const custForbiddenOnDriver = await request(app)
      .get('/api/driver/profile')
      .set('Authorization', `Bearer ${vikramCustToken}`);
    expect(custForbiddenOnDriver.status).toBe(403);

    // Same user also holds an independent Captain session concurrently
    const drvOnDrvPortal = await request(app).post('/api/driver/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(drvOnDrvPortal.status).toBe(200);
    expect(drvOnDrvPortal.body.user.role).toBe('captain');
    expect(drvOnDrvPortal.body.driver).toBeTruthy();

    // Refresh tokens preserve each session's role independently
    const refreshedCust = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: vikramCustRefresh });
    expect(refreshedCust.status).toBe(200);
    expect(refreshedCust.body.user.role).toBe('customer');

    const refreshedDrv = await request(app)
      .post('/api/driver/auth/refresh')
      .send({ refreshToken: drvOnDrvPortal.body.refreshToken });
    expect(refreshedDrv.status).toBe(200);
    expect(refreshedDrv.body.user.role).toBe('captain');
    expect(refreshedDrv.body.driver).toBeTruthy();

    // Self-ride guard: dual-role user booking a ride cannot see or accept their own ride as Captain
    const selfBook = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${refreshedCust.body.accessToken}`)
      .send({
        pickupAddress: 'Jubilee Hills Checkpost, Hyderabad',
        dropAddress: 'Banjara Hills Road 12, Hyderabad',
        pickupLat: 17.429,
        pickupLng: 78.412,
        dropLat: 17.415,
        dropLng: 78.435,
        vehicleId: 'bike',
        paymentMethodId: `pm-cash-${drvOnCustPortal.body.user.id}`,
        quotedFareInr: 65,
      });
    expect(selfBook.status).toBe(201);
    const selfRideId = selfBook.body.id as string;

    const drvRequests = await request(app)
      .get('/api/driver/rides/requests')
      .set('Authorization', `Bearer ${refreshedDrv.body.accessToken}`);
    expect(drvRequests.status).toBe(200);
    expect(
      (drvRequests.body.requests as Array<{ id: string }>).some((r) => r.id === selfRideId)
    ).toBe(false);

    const selfAccept = await request(app)
      .post(`/api/driver/rides/${selfRideId}/accept`)
      .set('Authorization', `Bearer ${refreshedDrv.body.accessToken}`);
    expect(selfAccept.status).toBe(403);
    expect(selfAccept.body.error.code).toBe('SELF_RIDE_FORBIDDEN');

    // Clean up self-booked ride so active rides stay empty
    await request(app)
      .post(`/api/v1/rides/${selfRideId}/cancel`)
      .set('Authorization', `Bearer ${refreshedCust.body.accessToken}`)
      .send({ reason: 'Test cleanup' });

    // Seeded Customer signs into Driver portal with same email -> provisions Captain profile
    const custOnDrvPortal = await request(app).post('/api/driver/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(custOnDrvPortal.status).toBe(200);
    expect(custOnDrvPortal.body.user.role).toBe('captain');
    expect(custOnDrvPortal.body.driver).toBeTruthy();

    // Non-admin user still blocked from requesting admin role
    const nonAdminEscalation = await request(app).post('/api/driver/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'admin',
    });
    expect(nonAdminEscalation.status).toBe(403);
  });

  it('supports same-email Google OAuth, Firebase OAuth, OTP login, and Become Captain registration upgrade', async () => {
    // 1. Google Customer signup -> same email Google Captain login
    const googleCust = await request(app).post('/api/v1/auth/google').send({
      idToken: 'dev-google:dual-google-uid-1',
      email: 'dual.oauth@ultrarapido.in',
      fullName: 'Dual Google User',
      role: 'customer',
    });
    expect(googleCust.status).toBe(201);
    expect(googleCust.body.user.role).toBe('customer');

    const googleCap = await request(app).post('/api/driver/auth/google').send({
      idToken: 'dev-google:dual-google-uid-1',
      email: 'dual.oauth@ultrarapido.in',
    });
    expect(googleCap.status).toBe(200);
    expect(googleCap.body.isNewUser).toBe(false);
    expect(googleCap.body.user.id).toBe(googleCust.body.user.id);
    expect(googleCap.body.user.role).toBe('captain');
    expect(googleCap.body.driver).toBeTruthy();

    // 2. Firebase OAuth same-email Captain -> Customer -> Captain
    const fbCap = await request(app).post('/api/driver/auth/firebase/oauth').send({
      firebaseIdToken: 'dev-firebase:dual-fb-uid-2|email=dual.fb@ultrarapido.in',
      fullName: 'Dual Firebase User',
    });
    expect(fbCap.status).toBe(201);
    expect(fbCap.body.user.role).toBe('captain');

    const fbCust = await request(app).post('/api/v1/auth/firebase/oauth').send({
      firebaseIdToken: 'dev-firebase:dual-fb-uid-2|email=dual.fb@ultrarapido.in',
      role: 'customer',
    });
    expect(fbCust.status).toBe(200);
    expect(fbCust.body.user.id).toBe(fbCap.body.user.id);
    expect(fbCust.body.user.role).toBe('customer');

    // 3. Verified Customer -> OTP Captain login + verified Become-Captain registration upgrade
    const custReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Dual Upgrade User',
      email: 'dual.upgrade@ultrarapido.in',
      phone: '9888811223',
      password: 'Password@123',
      role: 'customer',
    });
    expect(custReg.status).toBe(201);

    const custVerifyEmail = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'dual.upgrade@ultrarapido.in',
      code: custReg.body.verification.email.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(custVerifyEmail.status).toBe(200);

    // Unverified Become-Captain registration with same email/phone is blocked (409)
    const unverifiedUpgrade = await request(app).post('/api/driver/auth/register').send({
      firstName: 'Dual',
      lastName: 'Upgrade',
      dob: '15/06/1995',
      email: 'dual.upgrade@ultrarapido.in',
      phone: '9888811223',
    });
    expect(unverifiedUpgrade.status).toBe(409);

    // Verify phone + email OTPs on driver portal, then register attaches Captain profile
    const drvSmsOtp = await request(app).post('/api/driver/auth/send-otp').send({
      target: '9888811223',
      channel: 'sms',
      purpose: 'signup',
    });
    expect(drvSmsOtp.status).toBe(200);
    const drvVerifySms = await request(app).post('/api/driver/auth/verify-otp').send({
      target: '9888811223',
      code: drvSmsOtp.body.devOtpCode,
      channel: 'sms',
      purpose: 'signup',
    });
    expect(drvVerifySms.status).toBe(200);

    const drvEmailOtp = await request(app).post('/api/driver/auth/send-otp').send({
      target: 'dual.upgrade@ultrarapido.in',
      channel: 'email',
      purpose: 'signup',
    });
    expect(drvEmailOtp.status).toBe(200);
    const drvVerifyEmail = await request(app).post('/api/driver/auth/verify-otp').send({
      target: 'dual.upgrade@ultrarapido.in',
      code: drvEmailOtp.body.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(drvVerifyEmail.status).toBe(200);

    // OTP login via /api/driver/auth/send-otp -> /api/driver/auth/verify-otp also works directly
    const drvLoginOtpSend = await request(app).post('/api/driver/auth/send-otp').send({
      target: 'dual.upgrade@ultrarapido.in',
      channel: 'email',
      purpose: 'login',
    });
    expect(drvLoginOtpSend.status).toBe(200);
    const drvLoginOtpVerify = await request(app).post('/api/driver/auth/verify-otp').send({
      target: 'dual.upgrade@ultrarapido.in',
      code: drvLoginOtpSend.body.devOtpCode,
      channel: 'email',
      purpose: 'login',
    });
    expect(drvLoginOtpVerify.status).toBe(200);
    expect(drvLoginOtpVerify.body.user.id).toBe(custReg.body.user.id);
    expect(drvLoginOtpVerify.body.user.role).toBe('captain');
    expect(drvLoginOtpVerify.body.driver).toBeTruthy();

    // And a fresh Customer completing Become-Captain /register after OTPs upgrades cleanly
    const cust2 = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Dual Register Upgrade',
      email: 'dual.reg2@ultrarapido.in',
      phone: '9888811224',
      password: 'Password@123',
      role: 'customer',
    });
    expect(cust2.status).toBe(201);
    const cust2Verify = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'dual.reg2@ultrarapido.in',
      code: cust2.body.verification.email.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(cust2Verify.status).toBe(200);

    const sms2 = await request(app).post('/api/driver/auth/send-otp').send({
      target: '9888811224',
      channel: 'sms',
      purpose: 'signup',
    });
    await request(app).post('/api/driver/auth/verify-otp').send({
      target: '9888811224',
      code: sms2.body.devOtpCode,
      channel: 'sms',
      purpose: 'signup',
    });
    const email2 = await request(app).post('/api/driver/auth/send-otp').send({
      target: 'dual.reg2@ultrarapido.in',
      channel: 'email',
      purpose: 'signup',
    });
    await request(app).post('/api/driver/auth/verify-otp').send({
      target: 'dual.reg2@ultrarapido.in',
      code: email2.body.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });

    const verifiedUpgrade = await request(app).post('/api/driver/auth/register').send({
      firstName: 'Dual',
      lastName: 'RegTwo',
      dob: '15/06/1995',
      email: 'dual.reg2@ultrarapido.in',
      phone: '9888811224',
    });
    expect(verifiedUpgrade.status).toBe(201);
    expect(verifiedUpgrade.body.isNewUser).toBe(false);
    expect(verifiedUpgrade.body.user.id).toBe(cust2.body.user.id);
    expect(verifiedUpgrade.body.user.role).toBe('captain');
    expect(verifiedUpgrade.body.driver).toBeTruthy();
  });
});
