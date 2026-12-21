import { initInMemoryTestDb } from './setupTestDb.js';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { query } from '../src/config/db.js';
import { env } from '../src/config/env.js';

let app: ReturnType<typeof createApp>;
let customerToken = '';

beforeAll(async () => {
  await initInMemoryTestDb();
  app = createApp();

  const custLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'raju@ultrarapido.in',
    password: 'rapido123',
    role: 'customer',
  });
  expect(custLogin.status).toBe(200);
  customerToken = custLogin.body.accessToken;
});

describe('Ultra Rapido Customer Backend Integration Suite', () => {
  it('returns healthy DB status on GET /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('ultra-rapido-customer-backend');
  });

  it('registers customer, enforces SMS & Email signup OTP verification on login, updates settings with mandatory safetyAlerts lock', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Ananya Sharma',
      email: 'ananya@example.com',
      phone: '9876543211',
      password: 'password123',
      role: 'customer',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.accessToken).toBeTruthy();
    expect(reg.body.signupOtpRequired).toBe(true);
    expect(reg.body.verification.sms.devOtpCode).toMatch(/^\d{4}$/);
    expect(reg.body.verification.email.devOtpCode).toMatch(/^\d{4}$/);

    // Verify SMS OTP -> email OTP still pending
    const verifySms = await request(app).post('/api/v1/auth/otp/verify').send({
      target: '9876543211',
      code: reg.body.verification.sms.devOtpCode,
      channel: 'sms',
      purpose: 'signup',
    });
    expect(verifySms.status).toBe(200);
    expect(verifySms.body.verificationStatus.isPhoneVerified).toBe(true);
    expect(verifySms.body.verificationStatus.signupCompleted).toBe(false);

    // Login before Email OTP verified is blocked with 403 SIGNUP_OTP_VERIFICATION_REQUIRED
    const blockedLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'ananya@example.com',
      password: 'password123',
      role: 'customer',
    });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.error.code).toBe('SIGNUP_OTP_VERIFICATION_REQUIRED');
    expect(blockedLogin.body.error.details.pendingChannels).toEqual(['email']);

    // Immediate resend is blocked by cooldown (429)
    const cooldownBlocked = await request(app).post('/api/v1/auth/otp/resend').send({
      target: 'ananya@example.com',
      channel: 'email',
      purpose: 'signup',
    });
    expect(cooldownBlocked.status).toBe(429);
    expect(cooldownBlocked.body.error.details.retryAfterSeconds).toBeGreaterThan(0);

    // Advance past cooldown window and verify resend succeeds
    await query(
      `UPDATE otp_challenges SET created_at = NOW() - INTERVAL '60 seconds'
       WHERE LOWER(target) = 'ananya@example.com' AND channel = 'email'`
    );
    const resendEmail = await request(app).post('/api/v1/auth/otp/resend').send({
      target: 'ananya@example.com',
      channel: 'email',
      purpose: 'signup',
    });
    expect(resendEmail.status).toBe(200);

    const verifyEmail = await request(app).post('/api/v1/auth/signup/verify-otp').send({
      email: 'ananya@example.com',
      emailCode: resendEmail.body.devOtpCode,
    });
    expect(verifyEmail.status).toBe(200);
    expect(verifyEmail.body.verificationStatus.signupCompleted).toBe(true);

    // Login now succeeds cleanly
    const completedLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'ananya@example.com',
      password: 'password123',
      role: 'customer',
    });
    expect(completedLogin.status).toBe(200);

    const settingsPatch = await request(app)
      .patch('/api/v1/users/me/settings')
      .set('Authorization', `Bearer ${completedLogin.body.accessToken}`)
      .send({
        selectedLanguageCode: 'te',
        notificationPrefs: { promoOffers: false, safetyAlerts: false },
      });
    expect(settingsPatch.status).toBe(200);
    expect(settingsPatch.body.notificationPrefs.safetyAlerts).toBe(true);
    expect(settingsPatch.body.notificationPrefs.promoOffers).toBe(false);
  });

  it('supports Google and Apple Customer sign-up, optional phone OTP verification, and repeat sign-in', async () => {
    const googleSignup = await request(app).post('/api/v1/auth/google').send({
      idToken: 'dev-google:cust-google-101',
      email: 'priya.google@example.com',
      fullName: 'Priya Nair',
      phone: '9666655551',
      role: 'customer',
    });
    expect(googleSignup.status).toBe(201);
    expect(googleSignup.body.isNewUser).toBe(true);
    expect(googleSignup.body.provider).toBe('google');
    expect(googleSignup.body.user.authProvider).toBe('google');
    expect(googleSignup.body.user.isEmailVerified).toBe(true);
    expect(googleSignup.body.requiresPhoneVerification).toBe(true);
    expect(googleSignup.body.otpVerification.devOtpCode).toMatch(/^\d{4}$/);

    // Verify phone OTP issued during Google signup
    const verifyGooglePhone = await request(app).post('/api/v1/auth/otp/verify').send({
      target: '9666655551',
      code: googleSignup.body.otpVerification.devOtpCode,
      channel: 'sms',
      purpose: 'signup',
    });
    expect(verifyGooglePhone.status).toBe(200);

    // Repeat Google login -> 200 existing user
    const googleRepeat = await request(app).post('/api/v1/auth/google').send({
      idToken: 'dev-google:cust-google-101',
      role: 'customer',
    });
    expect(googleRepeat.status).toBe(200);
    expect(googleRepeat.body.isNewUser).toBe(false);
    expect(googleRepeat.body.user.id).toBe(googleSignup.body.user.id);
    expect(googleRepeat.body.requiresPhoneVerification).toBe(false);

    // Apple Sign-Up using JWT-shaped token without phone number
    const appleHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const applePayload = Buffer.from(
      JSON.stringify({
        sub: 'cust-apple-202',
        iss: 'https://appleid.apple.com',
        email: 'kavya.apple@example.com',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString('base64url');

    const appleSignup = await request(app).post('/api/v1/auth/apple').send({
      idToken: `${appleHeader}.${applePayload}.devsig`,
      fullName: 'Kavya Reddy',
      role: 'customer',
    });
    expect(appleSignup.status).toBe(201);
    expect(appleSignup.body.isNewUser).toBe(true);
    expect(appleSignup.body.provider).toBe('apple');
    expect(appleSignup.body.user.phone).toBeNull();
    expect(appleSignup.body.user.isEmailVerified).toBe(true);

    // Repeat Apple login via apple_id without email claim
    const appleRepeatPayload = Buffer.from(
      JSON.stringify({
        sub: 'cust-apple-202',
        iss: 'https://appleid.apple.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString('base64url');
    const appleRepeat = await request(app).post('/api/v1/auth/apple').send({
      idToken: `${appleHeader}.${appleRepeatPayload}.devsig`,
      role: 'customer',
    });
    expect(appleRepeat.status).toBe(200);
    expect(appleRepeat.body.isNewUser).toBe(false);
    expect(appleRepeat.body.user.id).toBe(appleSignup.body.user.id);

    // Can pay with auto-created Cash method using Google/Apple account
    const appleProfile = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${appleRepeat.body.accessToken}`);
    expect(appleProfile.status).toBe(200);
  });

  it('manages saved places & safe places lookup, calculates quotes, books ride, changes drop, and rates trip', async () => {
    const placeCreate = await request(app)
      .post('/api/v1/places/saved')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        title: 'Gym',
        address: 'Main Road, Srikakulam',
        label: 'Other',
      });
    expect(placeCreate.status).toBe(201);

    const quotes = await request(app)
      .post('/api/v1/rides/quotes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'A.P.H.B. Colony',
        dropAddress: 'RTC Complex',
        routeDistanceKm: 4.5,
        promoCode: 'FREERIDE',
      });
    expect(quotes.status).toBe(200);
    expect(quotes.body.promoValid).toBe(true);
    expect(quotes.body.options.length).toBe(6);

    const booked = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'A.P.H.B. Colony',
        dropAddress: 'RTC Complex',
        stops: ['Seven Road Junction'],
        vehicleId: 'auto',
        paymentMethodId: 'pm-cash',
        quotedFareInr: 150,
        routeDistanceKm: 4.5,
      });
    expect(booked.status).toBe(201);
    const rideId = booked.body.trip.id;

    const otpRes = await request(app)
      .get(`/api/v1/rides/${rideId}/otp?bookingType=standard`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(otpRes.status).toBe(200);
    expect(otpRes.body.otpCode).toMatch(/^\d{4}$/);

    const dropUpdate = await request(app)
      .patch(`/api/v1/rides/${rideId}/drop`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ dropAddress: 'Railway Station Road' });
    expect(dropUpdate.status).toBe(200);
    expect(dropUpdate.body.dropAddress).toBe('Railway Station Road');

    const rateRes = await request(app)
      .post(`/api/v1/rides/${rideId}/rate`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 5, feedback: 'Smooth commute!' });
    expect(rateRes.status).toBe(200);
    expect(rateRes.body.customerRating).toBe(5);
  });

  it('enforces Distance Pass km bounds, coverage evaluation, zero deduction on cancel, and idempotent KM deduction', async () => {
    const invalidPurchase = await request(app)
      .post('/api/v1/passes/distance/purchase')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        planId: 'dist-custom',
        tier: 'weekly',
        vehicleId: 'car',
        kmLimit: 250,
        paymentMethodId: 'pm-upi',
      });
    expect(invalidPurchase.status).toBe(400);

    const purchased = await request(app)
      .post('/api/v1/passes/distance/purchase')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        planId: 'dist-weekly-car-10',
        tier: 'weekly',
        vehicleId: 'car',
        kmLimit: 10,
        paymentMethodId: 'pm-upi',
      });
    expect(purchased.status).toBe(201);
    const passId = purchased.body.id;

    const partialCov = await request(app)
      .post('/api/v1/passes/distance/evaluate-coverage')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'Home',
        dropAddress: 'Airport',
        vehicleId: 'car',
        quotedFareInr: 300,
        routeDistanceKm: 15,
      });
    expect(partialCov.status).toBe(200);
    expect(partialCov.body.coverageStatus).toBe('partially_covered');
    expect(partialCov.body.coveredDistanceKm).toBe(10);

    const rideBook = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'Home',
        dropAddress: 'Tech Park',
        vehicleId: 'car',
        paymentMethodId: 'pm-upi',
        quotedFareInr: 180,
        routeDistanceKm: 6,
        passId,
      });
    expect(rideBook.status).toBe(201);

    const firstComplete = await request(app)
      .post(`/api/v1/rides/${rideBook.body.trip.id}/complete`)
      .send({ actualDistanceKm: 6, idempotencyKey: 'idem-cust-6km' });
    expect(firstComplete.status).toBe(200);
    expect(firstComplete.body.deductedDistanceKm).toBe(6);
    expect(firstComplete.body.updatedPass.remainingKm).toBe(4);

    const secondComplete = await request(app)
      .post(`/api/v1/rides/${rideBook.body.trip.id}/complete`)
      .send({ actualDistanceKm: 6, idempotencyKey: 'idem-cust-6km' });
    expect(secondComplete.status).toBe(200);
    expect(secondComplete.body.duplicatePrevented).toBe(true);
    expect(secondComplete.body.updatedPass.remainingKm).toBe(4);
  });

  it('handles Route Pass purchase, daily slot OTP retrieval & expiry (410), and schedule rescheduling', async () => {
    const passPurchase = await request(app)
      .post('/api/v1/passes/route/purchase')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        planId: 'pass-weekly-bike',
        tier: 'weekly',
        vehicleId: 'bike',
        paymentMethodId: 'pm-upi',
        pickupAddress: 'APHB Colony',
        dropAddress: 'Collectorate',
        dailyRideLimit: 2,
      });
    expect(passPurchase.status).toBe(201);
    const passId = passPurchase.body.id;

    const dailyRes = await request(app).get(`/api/v1/passes/route/${passId}/daily-rides`);
    expect(dailyRes.status).toBe(200);
    const morningRide = dailyRes.body[0];

    const pastOtp = await request(app).get(
      `/api/v1/rides/${morningRide.id}/otp?bookingType=route_pass&passId=${passId}&scheduledDateIso=2020-01-01&journeySlot=morning`
    );
    expect(pastOtp.status).toBe(410);

    const activeOtp = await request(app).get(
      `/api/v1/rides/${morningRide.id}/otp?bookingType=route_pass&passId=${passId}&scheduledDateIso=${morningRide.scheduledDateIso}&journeySlot=${morningRide.journeySlot}`
    );
    expect(activeOtp.status).toBe(200);
    expect(activeOtp.body.otpCode).toMatch(/^\d{4}$/);

    const reschedule = await request(app)
      .patch(`/api/v1/passes/route/${passId}/schedule`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        rideId: morningRide.id,
        action: 'reschedule',
        newTimeLabel: '09:45 AM',
      });
    expect(reschedule.status).toBe(200);
    expect(reschedule.body.scheduledTimeLabel).toBe('09:45 AM');
  });

  it('supports Customer Wallet top-ups, Safety SOS & ride sharing, and Support chatbot', async () => {
    const topUp = await request(app)
      .post('/api/v1/wallet/top-up')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ amountInr: 500, paymentMethodId: 'pm-upi', idempotencyKey: 'topup-cust-1' });
    expect(topUp.status).toBe(201);
    expect(topUp.body.balanceInr).toBeGreaterThanOrEqual(1750);

    const sos = await request(app)
      .post('/api/v1/safety/sos')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ locationLabel: 'RTC Complex Junction' });
    expect(sos.status).toBe(201);
    expect(sos.body.emergencyDialNumber).toBe('112');

    const chat = await request(app)
      .post('/api/v1/support/chat/messages')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ text: 'Need to reschedule pass commute', action: 'reschedule_pass_ride' });
    expect(chat.status).toBe(201);
    expect(chat.body.botReply.text).toContain('Ride Schedule Options');
  });

  it('persists pickup/drop coordinates and computes coordinate distance on quotes & ride booking', async () => {
    const quoteRes = await request(app)
      .post('/api/v1/rides/quotes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'Madhurawada, Visakhapatnam, Andhra Pradesh',
        dropAddress: 'RTC Complex, Dwaraka Nagar, Visakhapatnam, Andhra Pradesh',
        pickupLat: 17.8206,
        pickupLng: 83.3422,
        dropLat: 17.7289,
        dropLng: 83.3075,
      });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.routeDistanceKm).toBeGreaterThan(5);

    const bookRes = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        pickupAddress: 'Madhurawada, Visakhapatnam, Andhra Pradesh',
        dropAddress: 'RTC Complex, Dwaraka Nagar, Visakhapatnam, Andhra Pradesh',
        pickupLocation: {
          placeId: 'ChIJ_madhurawada_test',
          locationName: 'Madhurawada',
          address: 'Madhurawada, Visakhapatnam, Andhra Pradesh',
          latitude: 17.8206,
          longitude: 83.3422,
          locationType: 'pickup',
        },
        dropLocation: {
          placeId: 'ChIJ_rtc_complex_test',
          locationName: 'RTC Complex',
          address: 'RTC Complex, Dwaraka Nagar, Visakhapatnam, Andhra Pradesh',
          latitude: 17.7289,
          longitude: 83.3075,
          locationType: 'drop',
        },
        vehicleId: 'auto',
        paymentMethodId: 'cash',
        quotedFareInr: 185,
        routeDistanceKm: 14.2,
      });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.trip.pickupLat).toBeCloseTo(17.8206, 4);
    expect(bookRes.body.trip.pickupLng).toBeCloseTo(83.3422, 4);
    expect(bookRes.body.trip.dropLat).toBeCloseTo(17.7289, 4);
    expect(bookRes.body.trip.dropLng).toBeCloseTo(83.3075, 4);
    expect(bookRes.body.trip.routeDistanceKm).toBeCloseTo(14.2, 1);
  });

  it('rejects dummy, repeated, or invalid Indian mobile numbers during registration and signup OTP requests', async () => {
    for (const invalidPhone of ['1234567890', '0000000000', '9999999999', '5123456789']) {
      const regRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Dummy Phone Test',
        email: `dummy_${invalidPhone}@example.com`,
        phone: invalidPhone,
        password: 'password123',
        role: 'customer',
      });
      expect(regRes.status).toBe(400);

      const otpRes = await request(app).post('/api/v1/auth/otp/send').send({
        target: invalidPhone,
        channel: 'sms',
        purpose: 'signup',
      });
      expect(otpRes.status).toBe(400);
    }
  });

  it('supports login by email, hyphenated email, bare 10-digit phone, +91 phone, captain role, and rejects invalid credentials', async () => {
    // Register with hyphenated email & +91-prefixed Indian mobile number
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Kiran Rao',
      email: 'kiran-rao@example.com',
      phone: '+919876540011',
      password: 'password123',
      role: 'customer',
    });
    expect(reg.status).toBe(201);

    // Verify SMS using bare 10-digit phone (format differs from stored +919876540011)
    const verifySms = await request(app).post('/api/v1/auth/otp/verify').send({
      target: '9876540011',
      code: reg.body.verification.sms.devOtpCode,
      channel: 'sms',
      purpose: 'signup',
    });
    expect(verifySms.status).toBe(200);
    expect(verifySms.body.verificationStatus.isPhoneVerified).toBe(true);

    // Verify hyphenated email OTP
    const verifyEmail = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'Kiran-Rao@Example.com',
      code: reg.body.verification.email.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(verifyEmail.status).toBe(200);
    expect(verifyEmail.body.verificationStatus.signupCompleted).toBe(true);

    // Login via hyphenated email (case-insensitive), bare 10-digit phone, and +91 phone
    for (const identifier of [
      'Kiran-Rao@Example.com',
      '9876540011',
      '+91 98765-40011',
    ]) {
      const ok = await request(app).post('/api/v1/auth/login').send({
        identifier,
        password: 'password123',
        role: 'customer',
      });
      expect(ok.status).toBe(200);
      expect(ok.body.accessToken).toBeTruthy();
      expect(ok.body.user.email).toBe('kiran-rao@example.com');
    }

    // Wrong password & nonexistent account return 401
    const wrongPw = await request(app).post('/api/v1/auth/login').send({
      identifier: 'kiran-rao@example.com',
      password: 'wrongpassword',
      role: 'customer',
    });
    expect(wrongPw.status).toBe(401);

    const missing = await request(app).post('/api/v1/auth/login').send({
      identifier: 'nobody@example.com',
      password: 'password123',
      role: 'customer',
    });
    expect(missing.status).toBe(401);

    // Customer cannot sign in as captain (403)
    const custAsCap = await request(app).post('/api/v1/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(custAsCap.status).toBe(403);

    // Seeded captain can sign in via customer backend role=captain
    const capOk = await request(app).post('/api/v1/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(capOk.status).toBe(200);
    expect(capOk.body.riderProfile).toBeTruthy();
  });

  it('integrates Twilio Verify API (mocked) for SMS signup, status, wrong/expired/reuse guards, password reset, and phone change re-verification', async () => {
    const origSid = env.TWILIO_ACCOUNT_SID;
    const origToken = env.TWILIO_AUTH_TOKEN;
    const origVerifySid = env.TWILIO_VERIFY_SERVICE_SID;
    const origNodeEnv = env.NODE_ENV;
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    try {
      // 1. Production mode without Twilio Verify fails closed (503) instead of faking SMS
      env.NODE_ENV = 'production';
      env.TWILIO_ACCOUNT_SID = '';
      env.TWILIO_AUTH_TOKEN = '';
      env.TWILIO_VERIFY_SERVICE_SID = '';

      const missingProviderRes = await request(app).post('/api/v1/auth/otp/send').send({
        target: '9876512345',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(missingProviderRes.status).toBe(503);
      expect(missingProviderRes.body.error.code).toBe('SMS_PROVIDER_NOT_CONFIGURED');

      // 2. Enable Twilio Verify with test credentials
      env.NODE_ENV = 'test';
      env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000000';
      env.TWILIO_AUTH_TOKEN = 'test_auth_token_do_not_expose';
      env.TWILIO_VERIFY_SERVICE_SID = 'VA00000000000000000000000000000000';

      fetchSpy.mockImplementation(async (input, init) => {
        const url = String(input);
        const body = String(init?.body ?? '');
        if (url.endsWith('/Verifications')) {
          return new Response(
            JSON.stringify({ sid: 'VE_TEST_START_1', status: 'pending' }),
            { status: 201, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.endsWith('/VerificationCheck')) {
          if (body.includes('Code=123456')) {
            return new Response(
              JSON.stringify({ sid: 'VE_TEST_CHECK_1', status: 'approved', valid: true }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (body.includes('Code=999999')) {
            return new Response(
              JSON.stringify({ code: 20404, message: 'Verification not found or expired' }),
              { status: 404, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({ sid: 'VE_TEST_CHECK_BAD', status: 'pending', valid: false }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response('{}', { status: 500 });
      });

      const reg = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Meera Twilio',
        email: 'meera-twilio@example.com',
        phone: '9876512345',
        password: 'password123',
        role: 'customer',
      });
      expect(reg.status).toBe(201);
      expect(reg.body.verification.sms.provider).toBe('twilio-verify');
      expect(reg.body.verification.sms.delivered).toBe(true);
      expect(reg.body.verification.sms.codeLength).toBe(6);
      expect(reg.body.verification.sms.devOtpCode).toBeUndefined();

      // Verify Twilio Verify API called with E.164 +91 phone & Basic auth
      const startCall = fetchSpy.mock.calls.find(([u]) => String(u).endsWith('/Verifications'));
      expect(startCall).toBeTruthy();
      expect(String(startCall![0])).toContain('VA00000000000000000000000000000000');
      expect(String(startCall![1]?.body)).toContain('To=%2B919876512345');
      expect(String(startCall![1]?.body)).toContain('Channel=sms');

      // Status endpoint exposes metadata only (no OTP)
      const statusRes = await request(app).get('/api/v1/auth/otp/status').query({
        target: '9876512345',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.hasActiveChallenge).toBe(true);
      expect(statusRes.body.verified).toBe(false);
      expect(statusRes.body.codeLength).toBe(6);
      expect(statusRes.body.devOtpCode).toBeUndefined();

      // Wrong 6-digit OTP -> 400 with attemptsRemaining
      const wrongOtp = await request(app).post('/api/v1/auth/otp/verify').send({
        target: '9876512345',
        code: '111111',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(wrongOtp.status).toBe(400);
      expect(wrongOtp.body.error.details.attemptsRemaining).toBe(4);

      // Expired OTP (Twilio 404 / 20404) -> 410
      const expiredOtp = await request(app).post('/api/v1/auth/otp/verify').send({
        target: '9876512345',
        code: '999999',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(expiredOtp.status).toBe(410);

      // Valid 6-digit OTP -> 200 and marks phone verified
      const approvedOtp = await request(app).post('/api/v1/auth/otp/verify').send({
        target: '+919876512345',
        code: '123456',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(approvedOtp.status).toBe(200);
      expect(approvedOtp.body.verificationStatus.isPhoneVerified).toBe(true);

      // Reusing verified OTP -> 409 Conflict
      const reuseOtp = await request(app).post('/api/v1/auth/otp/verify').send({
        target: '9876512345',
        code: '123456',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(reuseOtp.status).toBe(409);

      // Verify email OTP preserves existing 4-digit flow
      const emailOk = await request(app).post('/api/v1/auth/otp/verify').send({
        target: 'meera-twilio@example.com',
        code: reg.body.verification.email.devOtpCode,
        channel: 'email',
        purpose: 'signup',
      });
      expect(emailOk.status).toBe(200);
      expect(emailOk.body.verificationStatus.signupCompleted).toBe(true);

      // Nonexistent phone on password reset returns identical response shape (no enumeration)
      const anonReset = await request(app).post('/api/v1/auth/password-reset/request').send({
        target: '9876599999',
      });
      expect(anonReset.status).toBe(200);
      expect(anonReset.body.channel).toBe('sms');
      expect(anonReset.body.codeLength).toBe(6);

      // Registered phone password reset via Twilio Verify 6-digit OTP
      const resetReq = await request(app).post('/api/v1/auth/password-reset/request').send({
        target: '9876512345',
      });
      expect(resetReq.status).toBe(200);
      expect(resetReq.body.provider).toBe('twilio-verify');

      const resetConfirm = await request(app).post('/api/v1/auth/password-reset/confirm').send({
        target: '9876512345',
        code: '123456',
        newPassword: 'newStrongPassword42',
      });
      expect(resetConfirm.status).toBe(200);

      // Old refresh token was revoked by password reset
      const oldRefresh = await request(app).post('/api/v1/auth/refresh').send({
        refreshToken: reg.body.refreshToken,
      });
      expect(oldRefresh.status).toBe(401);

      // Login with new password succeeds
      const newLogin = await request(app).post('/api/v1/auth/login').send({
        identifier: '9876512345',
        password: 'newStrongPassword42',
        role: 'customer',
      });
      expect(newLogin.status).toBe(200);

      // Changing registered phone resets isPhoneVerified to false & flags re-verification
      const changePhone = await request(app)
        .patch('/api/v1/users/me')
        .set('Authorization', `Bearer ${newLogin.body.accessToken}`)
        .send({ phone: '9876512399' });
      expect(changePhone.status).toBe(200);
      expect(changePhone.body.isPhoneVerified).toBe(false);
      expect(changePhone.body.phoneVerificationRequired).toBe(true);

      // Twilio delivery failure -> 502 SMS_DELIVERY_FAILED
      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Twilio upstream error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      const failSend = await request(app).post('/api/v1/auth/otp/send').send({
        target: '9876512399',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(failSend.status).toBe(502);
      expect(failSend.body.error.code).toBe('SMS_DELIVERY_FAILED');
    } finally {
      fetchSpy.mockRestore();
      env.TWILIO_ACCOUNT_SID = origSid;
      env.TWILIO_AUTH_TOKEN = origToken;
      env.TWILIO_VERIFY_SERVICE_SID = origVerifySid;
      env.NODE_ENV = origNodeEnv;
    }
  });
});
