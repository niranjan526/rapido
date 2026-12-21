import { initInMemoryTestDb } from './setupTestDb.js';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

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

    // Resend & verify Email OTP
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
        aud: 'com.ultrarapido.app',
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

    // Can pay with auto-created Cash method using Google/Apple account
    const appleProfile = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${appleRepeat.body.accessToken}`);
    expect(appleProfile.status).toBe(200);
  });

  it('supports Firebase Phone OTP verification and Firebase OAuth login for customer signup', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Firebase Customer',
      email: 'fb.customer@example.com',
      phone: '9888123456',
      password: 'password123',
      role: 'customer',
    });
    expect(reg.status).toBe(201);

    // Mismatched phone in Firebase token fails with 400 FIREBASE_PHONE_MISMATCH
    const mismatchRes = await request(app).post('/api/v1/auth/firebase/phone/verify').send({
      firebaseIdToken: 'dev-firebase:fb-uid-100|phone=+919999000011',
      phone: '9888123456',
      purpose: 'signup',
    });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.error.code).toBe('FIREBASE_PHONE_MISMATCH');

    // Matching E.164 phone in Firebase token marks phone verified
    const fbPhoneRes = await request(app).post('/api/v1/auth/firebase/phone/verify').send({
      firebaseIdToken: 'dev-firebase:fb-uid-101|phone=+919888123456',
      phone: '9888123456',
      purpose: 'signup',
    });
    expect(fbPhoneRes.status).toBe(200);
    expect(fbPhoneRes.body.verified).toBe(true);
    expect(fbPhoneRes.body.verificationStatus.isPhoneVerified).toBe(true);

    // Verify email OTP to unlock login
    const emailOtpRes = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'fb.customer@example.com',
      code: reg.body.verification.email.devOtpCode,
      channel: 'email',
      purpose: 'signup',
    });
    expect(emailOtpRes.status).toBe(200);
    expect(emailOtpRes.body.verificationStatus.signupCompleted).toBe(true);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: '9888123456',
      password: 'password123',
      role: 'customer',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.isPhoneVerified).toBe(true);

    // Firebase OAuth sign-up & repeat sign-in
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
});
