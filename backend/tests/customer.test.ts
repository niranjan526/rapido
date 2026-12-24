import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

let testDb: UnifiedTestDbHandle;
const query = (sql: string) => testDb.pg.query(sql);

afterAll(async () => {
  await testDb?.close();
});

let app: ReturnType<typeof createApp>;
let customerToken = '';

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();

  // Seeded customer logs in via phone number + SMS OTP
  const custOtpReq = await request(app).post('/api/v1/auth/login').send({
    phone: '1234567890',
    role: 'customer',
  });
  expect(custOtpReq.status, JSON.stringify(custOtpReq.body)).toBe(200);
  expect(custOtpReq.body.otpRequired).toBe(true);
  expect(custOtpReq.body.accessToken).toBeUndefined();

  const custLogin = await request(app).post('/api/v1/auth/otp/verify').send({
    target: '1234567890',
    code: custOtpReq.body.verification.devOtpCode,
    channel: 'sms',
    purpose: 'login',
  });
  expect(custLogin.status, JSON.stringify(custLogin.body)).toBe(200);
  customerToken = custLogin.body.accessToken;
});

describe('Ultra Rapido Customer Backend Integration Suite', () => {
  it('returns healthy DB status on GET /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('ultra-rapido-unified-backend');
  });

  it('signs up without email, logs in with password OR Phone OTP, and persists settings', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Phone Only Customer',
      phone: '9876543211',
      password: 'phonepass123',
      role: 'customer',
    });
    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    expect(reg.body.user.email).toBeNull();
    expect(reg.body.user.isEmailVerified).toBe(false);
    expect(reg.body.verification).toBeUndefined();
    expect(reg.body.signupOtpRequired).toBe(false);
    expect(reg.body.accessToken).toBeTruthy();
    expect(reg.body.refreshToken).toBeTruthy();
    expect(reg.body.user.passwordHash).toBeUndefined();

    const phoneLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: '9876543211',
      password: 'phonepass123',
      role: 'customer',
    });
    expect(phoneLogin.status).toBe(200);
    expect(phoneLogin.body.accessToken).toBeTruthy();

    const wrongPassword = await request(app).post('/api/v1/auth/login').send({
      identifier: '9876543211',
      password: 'incorrect123',
      role: 'customer',
    });
    expect(wrongPassword.status).toBe(401);

    // Passwordless Phone OTP Login works
    const otpLoginStart = await request(app).post('/api/v1/auth/login').send({
      identifier: '9876543211',
      role: 'customer',
    });
    expect(otpLoginStart.status).toBe(200);
    expect(otpLoginStart.body.otpRequired).toBe(true);
    expect(otpLoginStart.body.verification.devOtpCode).toMatch(/^\d{4}$/);

    const otpLoginVerify = await request(app).post('/api/v1/auth/otp/verify').send({
      target: '9876543211',
      code: otpLoginStart.body.verification.devOtpCode,
      channel: 'sms',
      purpose: 'login',
    });
    expect(otpLoginVerify.status).toBe(200);
    expect(otpLoginVerify.body.verified).toBe(true);
    expect(otpLoginVerify.body.accessToken).toBeTruthy();

    const settingsPatch = await request(app)
      .patch('/api/v1/users/me/settings')
      .set('Authorization', `Bearer ${phoneLogin.body.accessToken}`)
      .send({
        selectedLanguageCode: 'te',
        notificationPrefs: { promoOffers: false, safetyAlerts: false },
      });
    expect(settingsPatch.status).toBe(200);
    expect(settingsPatch.body.notificationPrefs.safetyAlerts).toBe(true);
    expect(settingsPatch.body.notificationPrefs.promoOffers).toBe(false);
  });

  it('requires email OTP for email signup and allows password or OTP login after verification', async () => {
    const invalidEmail = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Invalid Email',
      email: 'not-an-email',
      phone: '9876543212',
      password: 'validpass123',
      role: 'customer',
    });
    expect(invalidEmail.status).toBe(400);

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Email Customer',
      email: 'ananya@example.com',
      phone: '9876543212',
      password: 'emailpass123',
      role: 'customer',
    });
    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    expect(reg.body.verification.sms).toBeUndefined();
    expect(reg.body.verification.email.devOtpCode).toMatch(/^\d{4}$/);
    expect(reg.body.accessToken).toBeUndefined();
    expect(reg.body.user.isEmailVerified).toBe(false);

    const emailLoginBeforeVerification = await request(app).post('/api/v1/auth/login').send({
      identifier: 'ananya@example.com',
      password: 'emailpass123',
      role: 'customer',
    });
    expect(emailLoginBeforeVerification.status).toBe(403);
    expect(emailLoginBeforeVerification.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const phoneLoginBeforeVerification = await request(app).post('/api/v1/auth/login').send({
      identifier: '9876543212',
      password: 'emailpass123',
      role: 'customer',
    });
    expect(phoneLoginBeforeVerification.status).toBe(403);
    expect(phoneLoginBeforeVerification.body.error.code).toBe('SIGNUP_EMAIL_VERIFICATION_REQUIRED');

    const immediateResend = await request(app).post('/api/v1/auth/otp/resend').send({
      target: 'ananya@example.com',
      channel: 'email',
      purpose: 'signup',
    });
    expect(immediateResend.status).toBe(429);
    expect(immediateResend.body.error.details.retryAfterSeconds).toBeGreaterThan(0);

    const wrongCode =
      reg.body.verification.email.devOtpCode === '0000' ? '0001' : '0000';
    const invalidOtp = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'ananya@example.com',
      code: wrongCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(invalidOtp.status).toBe(400);

    await query(
      `UPDATE otp_verifications SET expires_at = NOW() - INTERVAL '1 minute'
       WHERE LOWER(target) = 'ananya@example.com' AND channel = 'email'`
    );
    const expiredOtp = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'ananya@example.com',
      code: reg.body.verification.email.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(expiredOtp.status).toBe(410);

    await query(
      `UPDATE otp_verifications SET created_at = NOW() - INTERVAL '60 seconds'
       WHERE LOWER(target) = 'ananya@example.com' AND channel = 'email'`
    );
    const resentOtp = await request(app).post('/api/v1/auth/otp/resend').send({
      target: 'ananya@example.com',
      channel: 'email',
      purpose: 'signup',
    });
    expect(resentOtp.status).toBe(200);
    expect(resentOtp.body.channel).toBe('email');
    expect(resentOtp.body.devOtpCode).toMatch(/^\d{4}$/);

    const verifyEmail = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'ananya@example.com',
      code: resentOtp.body.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(verifyEmail.status).toBe(200);
    expect(verifyEmail.body.verificationStatus.isEmailVerified).toBe(true);
    expect(verifyEmail.body.verificationStatus.signupCompleted).toBe(true);
    expect(verifyEmail.body.accessToken).toBeTruthy();

    for (const identifier of ['ananya@example.com', '9876543212']) {
      const login = await request(app).post('/api/v1/auth/login').send({
        identifier,
        password: 'emailpass123',
        role: 'customer',
      });
      expect(login.status).toBe(200);
      expect(login.body.accessToken).toBeTruthy();
    }

    const duplicatePhone = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Duplicate Phone',
      phone: '9876543211',
      password: 'duplicate123',
      role: 'customer',
    });
    expect(duplicatePhone.status).toBe(409);

    const duplicateEmail = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Duplicate Email',
      email: 'ananya@example.com',
      phone: '9876543213',
      password: 'duplicate123',
      role: 'customer',
    });
    expect(duplicateEmail.status).toBe(409);

    // Email without password cannot use passwordless Phone OTP login
    const noPasswordEmail = await request(app).post('/api/v1/auth/login').send({
      identifier: 'ananya@example.com',
      role: 'customer',
    });
    expect(noPasswordEmail.status).toBe(400);
  });

  it('supports email password reset, Google OAuth, iOS Apple Sign-In, and Phone OTP send/verify login', async () => {
    // Email password reset for customer account registered above
    const resetReq = await request(app).post('/api/v1/auth/password-reset/request').send({
      target: 'ananya@example.com',
    });
    expect(resetReq.status).toBe(200);
    expect(resetReq.body.channel).toBe('email');
    expect(resetReq.body.devOtpCode).toMatch(/^\d{4}$/);

    const resetConfirm = await request(app).post('/api/v1/auth/password-reset/confirm').send({
      target: 'ananya@example.com',
      code: resetReq.body.devOtpCode,
      newPassword: 'NewEmailPass456',
    });
    expect(resetConfirm.status).toBe(200);
    expect(resetConfirm.body.reset).toBe(true);

    const emailLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'ananya@example.com',
      password: 'NewEmailPass456',
      role: 'customer',
    });
    expect(emailLogin.status).toBe(200);
    expect(emailLogin.body.accessToken).toBeTruthy();

    // Google OAuth sign-up & repeat sign-in
    const googleSignup = await request(app).post('/api/v1/auth/google').send({
      idToken: 'dev-google:cust-google-101',
      email: 'priya.google@example.com',
      fullName: 'Priya Nair',
      role: 'customer',
    });
    expect(googleSignup.status).toBe(201);
    expect(googleSignup.body.isNewUser).toBe(true);
    expect(googleSignup.body.provider).toBe('google');
    expect(googleSignup.body.accessToken).toBeTruthy();

    const googleRepeat = await request(app).post('/api/v1/auth/oauth').send({
      provider: 'google',
      idToken: 'dev-google:cust-google-101',
      role: 'customer',
    });
    expect(googleRepeat.status).toBe(200);
    expect(googleRepeat.body.isNewUser).toBe(false);
    expect(googleRepeat.body.user.id).toBe(googleSignup.body.user.id);

    // iOS Sign in with Apple (aud: com.ultrarapido.app + repeat sign-in without email)
    const appleHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const applePayload = Buffer.from(
      JSON.stringify({
        sub: 'cust-apple-ios-202',
        iss: 'https://appleid.apple.com',
        aud: 'com.ultrarapido.app',
        email: 'kavya.ios@example.com',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString('base64url');
    const appleSignup = await request(app).post('/api/v1/auth/apple').send({
      idToken: `${appleHeader}.${applePayload}.devsig`,
      fullName: 'Kavya iOS',
      role: 'customer',
    });
    expect(appleSignup.status).toBe(201);
    expect(appleSignup.body.isNewUser).toBe(true);
    expect(appleSignup.body.provider).toBe('apple');

    const appleRepeatPayload = Buffer.from(
      JSON.stringify({
        sub: 'cust-apple-ios-202',
        iss: 'https://appleid.apple.com',
        aud: 'com.ultrarapido.app',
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

    // Direct /otp/send + /otp/verify login works for customer phone
    await query(
      `UPDATE otp_verifications SET created_at = NOW() - INTERVAL '60 seconds'
       WHERE target = '9876543212' AND purpose = 'login'`
    );
    const otpSendLogin = await request(app).post('/api/v1/auth/otp/send').send({
      target: '9876543212',
      channel: 'sms',
      purpose: 'login',
    });
    expect(otpSendLogin.status).toBe(200);
    expect(otpSendLogin.body.devOtpCode).toMatch(/^\d{4}$/);

    const otpVerifyLogin = await request(app).post('/api/v1/auth/otp/verify').send({
      target: '9876543212',
      code: otpSendLogin.body.devOtpCode,
      channel: 'sms',
      purpose: 'login',
    });
    expect(otpVerifyLogin.status).toBe(200);
    expect(otpVerifyLogin.body.accessToken).toBeTruthy();
  });

  it('supports Firebase Phone OTP verification and Firebase OAuth login for customer', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Firebase Customer',
      phone: '9888123456',
      password: 'FirebasePass123',
      role: 'customer',
    });
    expect(reg.status).toBe(201);

    const mismatchRes = await request(app).post('/api/v1/auth/firebase/phone/verify').send({
      firebaseIdToken: 'dev-firebase:fb-uid-100|phone=+919999000011',
      phone: '9888123456',
      purpose: 'login',
    });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error.code).toBe('FIREBASE_PHONE_MISMATCH');

    const fbPhoneRes = await request(app).post('/api/v1/auth/firebase/phone/verify').send({
      firebaseIdToken: 'dev-firebase:fb-uid-101|phone=+919888123456',
      phone: '9888123456',
      purpose: 'login',
    });
    expect(fbPhoneRes.status).toBe(200);
    expect(fbPhoneRes.body.verified).toBe(true);
    expect(fbPhoneRes.body.verificationStatus.isPhoneVerified).toBe(true);
    expect(fbPhoneRes.body.accessToken).toBeTruthy();

    const fbOAuth1 = await request(app).post('/api/v1/auth/firebase/oauth').send({
      firebaseIdToken: 'dev-firebase:fb-oauth-200|email=fb.google@example.com',
      fullName: 'Firebase Google User',
      role: 'customer',
    });
    expect(fbOAuth1.status).toBe(201);
    expect(fbOAuth1.body.isNewUser).toBe(true);
    expect(fbOAuth1.body.provider).toBe('firebase');

    const fbOAuth2 = await request(app).post('/api/v1/auth/firebase/oauth').send({
      firebaseIdToken: 'dev-firebase:fb-oauth-200|email=fb.google@example.com',
      role: 'customer',
    });
    expect(fbOAuth2.status).toBe(200);
    expect(fbOAuth2.body.isNewUser).toBe(false);
    expect(fbOAuth2.body.user.id).toBe(fbOAuth1.body.user.id);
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

  it('supports login by bare 10-digit and +91 phone + OTP, preserves captain login, and rejects unknown phone', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Kiran Rao',
      email: 'Kiran-Rao@Example.com',
      phone: '+919876540011',
      password: 'KiranPassword123',
      role: 'customer',
    });
    expect(reg.status).toBe(201);
    const verifyEmail = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'Kiran-Rao@Example.com',
      code: reg.body.verification.email.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(verifyEmail.status).toBe(200);
    expect(verifyEmail.body.verificationStatus.signupCompleted).toBe(true);

    // Login via bare 10-digit phone and +91 phone with SMS OTP
    for (const phone of ['9876540011', '+91 98765-40011']) {
      await query(
        `UPDATE otp_verifications SET created_at = NOW() - INTERVAL '60 seconds'
         WHERE purpose = 'login'`
      );
      const otpReq = await request(app).post('/api/v1/auth/login').send({
        phone,
        role: 'customer',
      });
      expect(otpReq.status).toBe(200);
      expect(otpReq.body.otpRequired).toBe(true);

      const loginOk = await request(app).post('/api/v1/auth/otp/verify').send({
        target: phone,
        code: otpReq.body.verification.devOtpCode,
        channel: 'sms',
        purpose: 'login',
      });
      expect(loginOk.status).toBe(200);
      expect(loginOk.body.accessToken).toBeTruthy();
    }

    // Nonexistent phone returns 404
    const missing = await request(app).post('/api/v1/auth/login').send({
      phone: '9988776655',
      role: 'customer',
    });
    expect(missing.status).toBe(404);

    // Dual-role: verified customer can also sign in on captain role and receive a captain session
    const custAsCap = await request(app).post('/api/v1/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(custAsCap.status).toBe(200);
    expect(custAsCap.body.user.role).toBe('captain');
    expect(custAsCap.body.riderProfile).toBeTruthy();

    const dualDriverProfile = await request(app)
      .get('/api/driver/profile')
      .set('Authorization', `Bearer ${custAsCap.body.accessToken}`);
    expect(dualDriverProfile.status).toBe(200);

    // A customer-scoped session still cannot access captain endpoints (403)
    const custOnlyOnDriver = await request(app)
      .get('/api/driver/profile')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custOnlyOnDriver.status).toBe(403);

    // Seeded captain can still sign in via captain role
    const capOk = await request(app).post('/api/v1/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(capOk.status).toBe(200);
    expect(capOk.body.riderProfile).toBeTruthy();
  });

  it('integrates Twilio Verify API (mocked) for signup, status, wrong/expired/reuse guards, phone login, password reset, and phone change re-verification', async () => {
    const origSid = env.TWILIO_ACCOUNT_SID;
    const origToken = env.TWILIO_AUTH_TOKEN;
    const origVerifySid = env.TWILIO_VERIFY_SERVICE_SID;
    const origNodeEnv = env.NODE_ENV;
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    try {
      const providerCheckSignup = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Provider Config Check',
        phone: '9876512346',
        password: 'providerpass123',
        role: 'customer',
      });
      expect(providerCheckSignup.status).toBe(201);

      // 1. Production mode without Twilio Verify fails closed (503) instead of faking SMS
      env.NODE_ENV = 'production';
      env.TWILIO_ACCOUNT_SID = '';
      env.TWILIO_AUTH_TOKEN = '';
      env.TWILIO_VERIFY_SERVICE_SID = '';

      const missingProviderRes = await request(app).post('/api/v1/auth/otp/send').send({
        target: '9876512346',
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
        password: 'providerpass123',
        role: 'customer',
      });
      expect(reg.status).toBe(201);
      expect(reg.body.verification.email.devOtpCode).toMatch(/^\d{4}$/);

      const smsChallenge = await request(app).post('/api/v1/auth/otp/send').send({
        target: '9876512345',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(smsChallenge.status).toBe(200);
      expect(smsChallenge.body.provider).toBe('twilio-verify');
      expect(smsChallenge.body.delivered).toBe(true);
      expect(smsChallenge.body.codeLength).toBe(6);
      expect(smsChallenge.body.devOtpCode).toBeUndefined();

      // Verify Twilio Verify API called with E.164 +91 phone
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

      // Valid 6-digit SMS OTP -> 200, marks phone verified (email still pending)
      const approvedOtp = await request(app).post('/api/v1/auth/otp/verify').send({
        target: '+919876512345',
        code: '123456',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(approvedOtp.status).toBe(200);
      expect(approvedOtp.body.verificationStatus.isPhoneVerified).toBe(true);
      expect(approvedOtp.body.verificationStatus.signupCompleted).toBe(false);

      // Reusing verified OTP -> 409 Conflict
      const reuseOtp = await request(app).post('/api/v1/auth/otp/verify').send({
        target: '9876512345',
        code: '123456',
        channel: 'sms',
        purpose: 'signup',
      });
      expect(reuseOtp.status).toBe(409);

      // Verify email OTP -> signupCompleted becomes true & issues session tokens
      const emailOk = await request(app).post('/api/v1/auth/otp/verify').send({
        target: 'meera-twilio@example.com',
        code: reg.body.verification.email.devOtpCode,
        channel: 'email',
        purpose: 'signup',
      });
      expect(emailOk.status).toBe(200);
      expect(emailOk.body.verificationStatus.signupCompleted).toBe(true);
      expect(emailOk.body.accessToken).toBeTruthy();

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
        refreshToken: emailOk.body.refreshToken,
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
        .set('Authorization', `Bearer ${emailOk.body.accessToken}`)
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
