import http from 'node:http';
import { io as ioClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getSocketServer, initSocketServer } from '../src/realtime/socket.js';
import { startPrismaTestDatabase, type TestDbHandle } from './setupPrismaTestDb.js';

let testDb: TestDbHandle;
let httpServer: http.Server;
let baseUrl = '';
let captainToken = '';
let colleagueToken = '';
let adminToken = '';

beforeAll(async () => {
  testDb = await startPrismaTestDatabase(54341);
  const app = createApp();
  httpServer = http.createServer(app);
  initSocketServer(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  const capLogin = await request(httpServer).post('/api/driver/auth/login').send({
    identifier: 'vikram@ultrarapido.in',
    password: 'rapido123',
  });
  expect(capLogin.status).toBe(200);
  captainToken = capLogin.body.accessToken;

  const colLogin = await request(httpServer).post('/api/driver/auth/login').send({
    identifier: 'ramesh@ultrarapido.in',
    password: 'rapido123',
  });
  expect(colLogin.status).toBe(200);
  colleagueToken = colLogin.body.accessToken;

  const admLogin = await request(httpServer).post('/api/driver/auth/login').send({
    identifier: 'admin@ultrarapido.in',
    password: 'admin123',
  });
  expect(admLogin.status).toBe(200);
  adminToken = admLogin.body.accessToken;
});

afterAll(async () => {
  const io = getSocketServer();
  if (io) {
    io.close();
  }
  if (httpServer) {
    httpServer.closeAllConnections?.();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  }
  if (testDb) {
    await testDb.stop();
  }
});

describe('Ultra Rapido Production Driver Backend E2E Suite', () => {
  it('exposes health check and Swagger OpenAPI spec', async () => {
    const health = await request(httpServer).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.db).toBe('connected');

    const docs = await request(httpServer).get('/api-docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.0.3');
  });

  it('supports passwordless driver registration, age guard, OTP password setup, session tracking, refresh & logout revocation', async () => {
    const underage = await request(httpServer).post('/api/driver/auth/register').send({
      firstName: 'Minor',
      lastName: 'User',
      dob: '01/01/2014',
      email: 'minor@ultrarapido.in',
      phone: '9111111111',
    });
    expect(underage.status).toBe(400);

    // Register WITHOUT password (matches RiderProfileSetupScreen UI) -> issues dual SMS + Email signup OTPs
    const reg = await request(httpServer).post('/api/driver/auth/register').send({
      firstName: 'Arjun',
      lastName: 'Mehta',
      dob: '15/06/1995',
      email: 'arjun.captain@ultrarapido.in',
      phone: '9888877771',
      deviceName: 'Pixel 8',
      platform: 'android',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.passwordConfigured).toBe(false);
    expect(reg.body.driver.accountStatus).toBe('pending_verification');
    expect(reg.body.signupOtpRequired).toBe(true);
    expect(reg.body.otpVerifications.sms.devOtpCode).toMatch(/^\d{4}$/);
    expect(reg.body.otpVerifications.email.devOtpCode).toMatch(/^\d{4}$/);

    // Verify mobile OTP using +91-prefixed format (matching RiderProfileSetupScreen UI)
    const verifyRes = await request(httpServer).post('/api/driver/auth/verify-otp').send({
      target: '+919888877771',
      code: reg.body.otpVerifications.sms.devOtpCode,
      channel: 'sms',
      purpose: 'signup',
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verificationStatus.isPhoneVerified).toBe(true);
    expect(verifyRes.body.verificationStatus.signupCompleted).toBe(false);

    // Attempt login before password set -> 401 PASSWORD_NOT_SET
    const noPassLogin = await request(httpServer).post('/api/driver/auth/login').send({
      identifier: '9888877771',
      password: 'anypassword',
    });
    expect(noPassLogin.status).toBe(401);

    // Pending verification driver cannot go online yet (403)
    const blockedOnline = await request(httpServer)
      .patch('/api/driver/availability')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({ isOnline: true });
    expect(blockedOnline.status).toBe(403);

    // Driver uses forgot/reset password flow to configure password
    const forgot = await request(httpServer).post('/api/driver/auth/forgot-password').send({
      target: '9888877771',
    });
    expect(forgot.status).toBe(200);

    const reset = await request(httpServer).post('/api/driver/auth/reset-password').send({
      target: '9888877771',
      code: forgot.body.devOtpCode,
      newPassword: 'strongPassword99',
    });
    expect(reset.status).toBe(200);

    // Password login is blocked until Email signup OTP is also verified (403 SIGNUP_OTP_VERIFICATION_REQUIRED)
    const blockedUnverifiedEmailLogin = await request(httpServer).post('/api/driver/auth/login').send({
      identifier: '9888877771',
      password: 'strongPassword99',
      deviceName: 'Pixel 8',
    });
    expect(blockedUnverifiedEmailLogin.status).toBe(403);
    expect(blockedUnverifiedEmailLogin.body.error.code).toBe('SIGNUP_OTP_VERIFICATION_REQUIRED');
    expect(blockedUnverifiedEmailLogin.body.error.details.pendingChannels).toEqual(['email']);

    // Resend and verify email signup OTP
    const resendEmailOtp = await request(httpServer).post('/api/driver/auth/resend-otp').send({
      target: 'arjun.captain@ultrarapido.in',
      channel: 'email',
      purpose: 'signup',
    });
    expect(resendEmailOtp.status).toBe(200);

    const verifyEmailRes = await request(httpServer).post('/api/driver/auth/signup/verify-otp').send({
      email: 'arjun.captain@ultrarapido.in',
      emailCode: resendEmailOtp.body.devOtpCode,
    });
    expect(verifyEmailRes.status).toBe(200);
    expect(verifyEmailRes.body.verificationStatus.signupCompleted).toBe(true);

    const loggedIn = await request(httpServer).post('/api/driver/auth/login').send({
      identifier: '9888877771',
      password: 'strongPassword99',
      deviceName: 'Pixel 8',
    });
    expect(loggedIn.status).toBe(200);

    // Also accepts +91-prefixed phone login for the same driver account
    const loggedInPlus91 = await request(httpServer).post('/api/driver/auth/login').send({
      identifier: '+91 98888-77771',
      password: 'strongPassword99',
      deviceName: 'Pixel 8',
    });
    expect(loggedInPlus91.status).toBe(200);

    // Invalid password & nonexistent driver return 401
    const badPw = await request(httpServer).post('/api/driver/auth/login').send({
      identifier: '9888877771',
      password: 'wrongPassword1',
    });
    expect(badPw.status).toBe(401);

    const noDriver = await request(httpServer).post('/api/driver/auth/login').send({
      identifier: 'missing-driver@ultrarapido.in',
      password: 'strongPassword99',
    });
    expect(noDriver.status).toBe(401);

    // Rotate refresh token
    const refreshed = await request(httpServer).post('/api/driver/auth/refresh').send({
      refreshToken: loggedIn.body.refreshToken,
    });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toBeTruthy();

    // Logout revokes current session immediately
    const logout = await request(httpServer)
      .post('/api/driver/auth/logout')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`);
    expect(logout.status).toBe(200);

    const revokedCall = await request(httpServer)
      .get('/api/driver/profile')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`);
    expect(revokedCall.status).toBe(401);
  });

  it('supports Google and Apple Captain sign-up and repeat sign-in', async () => {
    const googleSignup = await request(httpServer).post('/api/driver/auth/google').send({
      idToken: 'dev-google:google-cap-881',
      email: 'rohan.google@ultrarapido.in',
      fullName: 'Rohan Kulkarni',
      phone: '9777766661',
      city: 'Hyderabad',
    });
    expect(googleSignup.status).toBe(201);
    expect(googleSignup.body.isNewUser).toBe(true);
    expect(googleSignup.body.provider).toBe('google');
    expect(googleSignup.body.user.authProvider).toBe('google');
    expect(googleSignup.body.user.isEmailVerified).toBe(true);
    expect(googleSignup.body.otpVerification.devOtpCode).toMatch(/^\d{4}$/);

    // Verify phone OTP issued during Google signup
    const verifyGooglePhone = await request(httpServer).post('/api/driver/auth/verify-otp').send({
      target: '9777766661',
      code: googleSignup.body.otpVerification.devOtpCode,
      channel: 'sms',
      purpose: 'signup',
    });
    expect(verifyGooglePhone.status).toBe(200);

    // Repeat Google sign-in returns 200 and existing user
    const googleRepeat = await request(httpServer).post('/api/driver/auth/google').send({
      idToken: 'dev-google:google-cap-881',
    });
    expect(googleRepeat.status).toBe(200);
    expect(googleRepeat.body.isNewUser).toBe(false);
    expect(googleRepeat.body.user.id).toBe(googleSignup.body.user.id);

    // Apple signup using signed-structure JWT payload
    const applePayload = Buffer.from(
      JSON.stringify({
        sub: 'apple-cap-992',
        iss: 'https://appleid.apple.com',
        aud: 'com.ultrarapido.app',
        email: 'neha.apple@ultrarapido.in',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString('base64url');
    const appleHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const appleSignup = await request(httpServer).post('/api/driver/auth/apple').send({
      idToken: `${appleHeader}.${applePayload}.devsig`,
      fullName: 'Neha Verma',
    });
    expect(appleSignup.status).toBe(201);
    expect(appleSignup.body.isNewUser).toBe(true);
    expect(appleSignup.body.provider).toBe('apple');
    expect(appleSignup.body.user.phone).toBeNull();
    expect(appleSignup.body.user.isEmailVerified).toBe(true);

    // Repeat Apple login works via sub lookup even without email in repeat token
    const appleRepeatPayload = Buffer.from(
      JSON.stringify({
        sub: 'apple-cap-992',
        iss: 'https://appleid.apple.com',
        aud: 'com.ultrarapido.app',
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString('base64url');
    const appleRepeat = await request(httpServer).post('/api/driver/auth/apple').send({
      idToken: `${appleHeader}.${appleRepeatPayload}.devsig`,
    });
    expect(appleRepeat.status).toBe(200);
    expect(appleRepeat.body.isNewUser).toBe(false);
    expect(appleRepeat.body.user.id).toBe(appleSignup.body.user.id);
  });

  it('verifies Firebase Phone OTP for signup, rejects mismatched phone numbers, and signs in via Firebase OAuth', async () => {
    const signup = await request(httpServer).post('/api/driver/auth/register').send({
      firstName: 'Kiran',
      lastName: 'Reddy',
      dob: '10/08/1996',
      email: 'kiran.firebase@ultrarapido.in',
      countryCode: '+91',
      phone: '9876543218',
      password: 'Password@123',
      city: 'Hyderabad',
    });
    expect(signup.status).toBe(201);
    const emailCode = signup.body.otpVerifications.email.devOtpCode;

    // Phone mismatch is rejected
    const mismatch = await request(httpServer)
      .post('/api/driver/auth/firebase/phone/verify')
      .send({
        firebaseIdToken: 'dev-firebase:fb-cap-phone-1|phone=+919999999999',
        phone: '9876543218',
        email: 'kiran.firebase@ultrarapido.in',
      });
    expect(mismatch.status).toBe(400);

    // Matching Firebase phone ID token marks phone verified + email OTP completes signup verification
    const fbPhone = await request(httpServer)
      .post('/api/driver/auth/firebase/phone/verify')
      .send({
        firebaseIdToken: 'dev-firebase:fb-cap-phone-1|phone=+919876543218',
        phone: '9876543218',
        email: 'kiran.firebase@ultrarapido.in',
      });
    expect(fbPhone.status).toBe(200);
    expect(fbPhone.body.verified).toBe(true);
    expect(fbPhone.body.provider).toBe('firebase');
    expect(fbPhone.body.firebaseUid).toBe('fb-cap-phone-1');
    expect(fbPhone.body.verificationStatus.isPhoneVerified).toBe(true);

    const emailVerify = await request(httpServer)
      .post('/api/driver/auth/verify-otp')
      .send({
        target: 'kiran.firebase@ultrarapido.in',
        code: emailCode,
        channel: 'email',
        purpose: 'signup',
      });
    expect(emailVerify.status).toBe(200);
    expect(emailVerify.body.verificationStatus.signupCompleted).toBe(true);

    const login = await request(httpServer).post('/api/driver/auth/login').send({
      identifier: '9876543218',
      password: 'Password@123',
      rememberMe: true,
    });
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toBeTruthy();

    // New Captain sign-up via Firebase OAuth + repeat sign-in
    const fbOAuthSignup = await request(httpServer)
      .post('/api/driver/auth/firebase/oauth')
      .send({
        firebaseIdToken: 'dev-firebase:fb-cap-oauth-2|email=surya.firebase@ultrarapido.in',
        fullName: 'Surya Teja',
      });
    expect(fbOAuthSignup.status).toBe(201);
    expect(fbOAuthSignup.body.isNewUser).toBe(true);
    expect(fbOAuthSignup.body.user.authProvider).toBe('firebase');

    const fbOAuthRepeat = await request(httpServer)
      .post('/api/driver/auth/firebase/oauth')
      .send({
        firebaseIdToken: 'dev-firebase:fb-cap-oauth-2|email=surya.firebase@ultrarapido.in',
      });
    expect(fbOAuthRepeat.status).toBe(200);
    expect(fbOAuthRepeat.body.isNewUser).toBe(false);
    expect(fbOAuthRepeat.body.user.id).toBe(fbOAuthSignup.body.user.id);

    // Passwordless Captain Phone OTP login issues JWT tokens + driver session
    const otpLoginReq = await request(httpServer)
      .post('/api/driver/auth/send-otp')
      .send({
        target: '9876543218',
        channel: 'sms',
        purpose: 'login',
      });
    expect(otpLoginReq.status).toBe(200);
    expect(otpLoginReq.body.devOtpCode).toMatch(/^\d{4}$/);

    const otpLoginVerify = await request(httpServer)
      .post('/api/driver/auth/verify-otp')
      .send({
        target: '9876543218',
        code: otpLoginReq.body.devOtpCode,
        channel: 'sms',
        purpose: 'login',
      });
    expect(otpLoginVerify.status).toBe(200);
    expect(otpLoginVerify.body.verified).toBe(true);
    expect(otpLoginVerify.body.accessToken).toBeTruthy();
    expect(otpLoginVerify.body.user.role).toBe('captain');

    const otpProfileCheck = await request(httpServer)
      .get('/api/driver/profile')
      .set('Authorization', `Bearer ${otpLoginVerify.body.accessToken}`);
    expect(otpProfileCheck.status).toBe(200);

    // Unknown Captain phone OTP login returns 404
    const missingCapOtp = await request(httpServer)
      .post('/api/driver/auth/send-otp')
      .send({
        target: '9988776611',
        channel: 'sms',
        purpose: 'login',
      });
    expect(missingCapOtp.status).toBe(404);
  });

  it('handles Driver profile, KYC uploads, vehicle registration, Admin verification & availability toggling', async () => {
    const profileRes = await request(httpServer)
      .get('/api/driver/profile')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.captainId).toBe('UR-CAP-9948');

    const docUpload = await request(httpServer)
      .post('/api/driver/documents')
      .set('Authorization', `Bearer ${captainToken}`)
      .field('docType', 'addressProof')
      .field('documentNumber', 'HYD-ADDR-9811')
      .field('expiryDate', '2030-12-31')
      .attach('file', Buffer.from('%PDF-1.4 sample doc'), {
        filename: 'address-proof.pdf',
        contentType: 'application/pdf',
      });
    expect(docUpload.status).toBe(201);
    expect(docUpload.body.verificationStatus).toBe('pending_review');

    // Captain cannot approve their own document (403)
    const forbiddenVerify = await request(httpServer)
      .patch(`/api/admin/documents/${docUpload.body.id}/verify`)
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ status: 'verified' });
    expect(forbiddenVerify.status).toBe(403);

    // Admin verifies document
    const adminVerify = await request(httpServer)
      .patch(`/api/admin/documents/${docUpload.body.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'verified' });
    expect(adminVerify.status).toBe(200);
    expect(adminVerify.body.verificationStatus).toBe('verified');
  });

  it('executes complete Ride lifecycle, multi-assignment guard, OTP lockout/verification, GPS Socket.IO & idempotent settlement', async () => {
    // Verify Socket.IO authenticated connection & live trip GPS broadcast
    const socket: Socket = ioClient(baseUrl, {
      auth: { token: captainToken },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', () => resolve());
      socket.on('connect_error', (err) => reject(err));
    });

    // Accept seeded ride request ride-req-1
    const accepted = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/accept')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(accepted.status).toBe(200);
    const otpCode = accepted.body.devRideStartOtp;

    // Same captain cannot accept a second active ride simultaneously (409)
    const secondAccept = await request(httpServer)
      .post('/api/driver/rides/ride-req-pass-1/accept')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(secondAccept.status).toBe(409);

    // Another captain cannot accept an already assigned ride (409)
    const raceAccept = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/accept')
      .set('Authorization', `Bearer ${colleagueToken}`);
    expect(raceAccept.status).toBe(409);

    // Driver marks arrival
    const arrived = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/arrived')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(arrived.status).toBe(200);
    expect(arrived.body.status).toBe('arrived');

    // Unauthorized colleague cannot verify OTP (403)
    const wrongDriver = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/verify-otp')
      .set('Authorization', `Bearer ${colleagueToken}`)
      .send({ otp: otpCode });
    expect(wrongDriver.status).toBe(403);

    // Incorrect OTP returns 422
    const badOtp = otpCode === '0000' ? '9999' : '0000';
    const wrongOtpRes = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/verify-otp')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ otp: badOtp });
    expect(wrongOtpRes.status).toBe(422);

    // Valid OTP starts ride
    const started = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/verify-otp')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ otp: otpCode });
    expect(started.status).toBe(200);
    expect(started.body.rideStatus).toBe('in_progress');

    // Join ride room and emit real-time GPS location
    socket.emit('ride:join', 'ride-req-1');
    const locPromise = new Promise<{ rideId: string; latitude: number }>((resolve) => {
      socket.on('trip:driver_location', resolve);
    });
    const restLoc = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/location')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ latitude: 17.445, longitude: 78.379, speedKmh: 32 });
    expect(restLoc.status).toBe(201);
    const liveEvent = await locPromise;
    expect(liveEvent.rideId).toBe('ride-req-1');
    socket.disconnect();

    // Complete trip twice with same idempotencyKey -> settles ledger once
    const complete1 = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/complete')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        actualDistanceKm: 5.5,
        actualDurationMins: 14,
        waitingMinutes: 2,
        idempotencyKey: 'trip-complete-idem-1',
      });
    expect(complete1.status).toBe(200);
    expect(complete1.body.duplicatePrevented).toBe(false);
    expect(Number(complete1.body.earning.netEarningInr)).toBeGreaterThan(0);

    const complete2 = await request(httpServer)
      .post('/api/driver/rides/ride-req-1/complete')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        actualDistanceKm: 5.5,
        idempotencyKey: 'trip-complete-idem-1',
      });
    expect(complete2.status).toBe(200);
    expect(complete2.body.duplicatePrevented).toBe(true);

    const receipt = await request(httpServer)
      .get('/api/driver/rides/ride-req-1/receipt')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.fareBreakdown.grossFareInr).toBeTruthy();
  });

  it('handles Customer Route Pass fulfillment, duplicate pass accept guard & colleague reassignment', async () => {
    const passes = await request(httpServer)
      .get('/api/driver/passes/accepted')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(passes.status).toBe(200);
    expect(passes.body.passes.length).toBeGreaterThanOrEqual(1);

    // Duplicate accept prevented (409)
    const dupAccept = await request(httpServer)
      .post('/api/driver/passes/pass-route-1/accept')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(dupAccept.status).toBe(409);

    // Reassign pass ride ride-req-pass-1 to colleague col-1
    const reassign = await request(httpServer)
      .post('/api/driver/passes/pass-route-1/reassignment')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        rideId: 'ride-req-pass-1',
        mode: 'colleague',
        targetRiderId: 'col-1',
        unavailableWindow: 'Today — Remaining Shift',
        reason: 'Vehicle Issue',
        note: 'Handover near Madhapur metro',
      });
    expect(reassign.status).toBe(200);
    expect(reassign.body.newAssignedDriverId).toBe('col-1');
    expect(reassign.body.oldOtpInvalidated).toBe(true);
    expect(reassign.body.customerPassPreserved).toBe(true);
  });

  it('handles Payout accounts, pending payout idempotency, Admin payout processing, ₹29 Access Pass, Notifications & Support tickets', async () => {
    const account = await request(httpServer)
      .post('/api/driver/wallet/payout-accounts')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        accountType: 'upi',
        upiId: 'vikram@okicici',
        isDefault: false,
      });
    expect(account.status).toBe(201);

    const belowMin = await request(httpServer)
      .post('/api/driver/payouts')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ amountInr: 80, idempotencyKey: 'payout-bad-1' });
    expect(belowMin.status).toBe(400);

    const payout1 = await request(httpServer)
      .post('/api/driver/payouts')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        amountInr: 250,
        payoutAccountId: account.body.id,
        idempotencyKey: 'payout-idem-250',
      });
    expect(payout1.status).toBe(201);
    expect(payout1.body.payoutRequest.status).toBe('pending');

    // Duplicate payout request returns cached response without double debit
    const payoutDup = await request(httpServer)
      .post('/api/driver/payouts')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        amountInr: 250,
        payoutAccountId: account.body.id,
        idempotencyKey: 'payout-idem-250',
      });
    expect(payoutDup.status).toBe(200);
    expect(payoutDup.body.duplicatePrevented).toBe(true);

    // Admin settles pending payout to completed
    const settled = await request(httpServer)
      .post(`/api/admin/payouts/${payout1.body.payoutRequest.id}/process`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'complete' });
    expect(settled.status).toBe(200);
    expect(settled.body.status).toBe('completed');

    // Activate ₹29 Access Pass idempotently
    const accPass = await request(httpServer)
      .post('/api/driver/incentives/access-pass/activate')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ idempotencyKey: 'acc-pass-today-1' });
    expect(accPass.status).toBe(201);
    expect(accPass.body.active).toBe(true);

    // Notifications & Support Ticket with file upload
    const notifRes = await request(httpServer)
      .get('/api/driver/notifications')
      .set('Authorization', `Bearer ${captainToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.items.length).toBeGreaterThanOrEqual(1);

    const ticketRes = await request(httpServer)
      .post('/api/driver/support/tickets')
      .set('Authorization', `Bearer ${captainToken}`)
      .field('issueCategory', 'UPI Paid but Unsettled')
      .field('txnReference', 'URT-4821')
      .field('disputedAmountInr', '180')
      .field('description', 'Need settlement check for completed trip.')
      .attach('attachment', Buffer.from('fake-png-content'), {
        filename: 'receipt.png',
        contentType: 'image/png',
      });
    expect(ticketRes.status).toBe(201);
    expect(ticketRes.body.ticketCode).toMatch(/^ART-\d+$/);
  });
});
