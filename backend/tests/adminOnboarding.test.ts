import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';

let testDb: UnifiedTestDbHandle;
let app: ReturnType<typeof createApp>;

const ORIGINAL_INVITE = env.ADMIN_SIGNUP_INVITE_CODE;
const SAMPLE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();
  env.ADMIN_SIGNUP_INVITE_CODE = 'test-super-invite-2027';
});

afterAll(async () => {
  env.ADMIN_SIGNUP_INVITE_CODE = ORIGINAL_INVITE;
  await testDb.close();
});

describe('Driver Onboarding -> Admin Portal Auth & KYC Approval Flow', () => {
  it('routes a newly registered captain through documents, vehicle photos, admin notifications, and approval to go online', async () => {
    const captainPhone = '9876543219';
    const captainEmail = 'new.captain.flow@ultrarapido.in';

    const regRes = await request(app)
      .post('/api/driver/auth/register')
      .send({
        firstName: 'Kiran',
        lastName: 'Rao',
        dob: '15/05/1996',
        email: captainEmail,
        countryCode: '+91',
        phone: captainPhone,
        password: 'Password123!',
        city: 'Hyderabad',
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.accessToken).toBeTruthy();
    const captainToken = regRes.body.accessToken as string;
    const driverId = regRes.body.driver.id as string;

    const smsCode = regRes.body.otpVerifications?.sms?.devOtpCode as string;
    const emailCode = regRes.body.otpVerifications?.email?.devOtpCode as string;
    expect(smsCode).toMatch(/^\d{4,6}$/);
    expect(emailCode).toMatch(/^\d{4,6}$/);

    const otpVerifyRes = await request(app)
      .post('/api/driver/auth/signup/verify-otp')
      .send({
        phone: captainPhone,
        phoneOtp: smsCode,
        email: captainEmail,
        emailOtp: emailCode,
        role: 'captain',
      });
    expect(otpVerifyRes.status).toBe(200);
    expect(otpVerifyRes.body.verified).toBe(true);

    // Upload KYC docs + profile photo
    for (const docType of [
      'drivingLicense',
      'aadhaarCard',
      'vehicleRc',
      'insurance',
      'profilePhoto',
    ]) {
      const docRes = await request(app)
        .post('/api/driver/documents')
        .set('Authorization', `Bearer ${captainToken}`)
        .field('docType', docType)
        .attach('file', SAMPLE_JPEG, {
          filename: `${docType}.jpg`,
          contentType: 'image/jpeg',
        });
      expect(docRes.status).toBe(201);
    }

    // Create vehicle
    const vehRes = await request(app)
      .post('/api/driver/vehicles')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({
        vehicleCategory: 'auto',
        make: 'Bajaj',
        model: 'RE Compact',
        plateNumber: 'TS 09 CD 9012',
        color: 'Yellow',
        manufactureYear: 2024,
      });
    expect(vehRes.status).toBe(201);
    const vehicleId = vehRes.body.id as string;

    // Upload vehicle photos & confirm persistence on Vehicle record
    const vehImgRes = await request(app)
      .post(`/api/driver/vehicles/${vehicleId}/images`)
      .set('Authorization', `Bearer ${captainToken}`)
      .attach('frontView', SAMPLE_JPEG, { filename: 'front.jpg', contentType: 'image/jpeg' })
      .attach('sideView', SAMPLE_JPEG, { filename: 'side.jpg', contentType: 'image/jpeg' })
      .attach('rearView', SAMPLE_JPEG, { filename: 'rear.jpg', contentType: 'image/jpeg' });

    expect(vehImgRes.status).toBe(201);
    expect(vehImgRes.body.uploaded.frontView).toBeTruthy();
    expect(vehImgRes.body.uploaded.sideView).toBeTruthy();
    expect(vehImgRes.body.uploaded.rearView).toBeTruthy();

    const savedVehicle = await testDb.prisma.vehicle.findUnique({ where: { id: vehicleId } });
    expect(savedVehicle?.frontImageUrl).toBe(vehImgRes.body.uploaded.frontView);
    expect(savedVehicle?.sideImageUrl).toBe(vehImgRes.body.uploaded.sideView);
    expect(savedVehicle?.rearImageUrl).toBe(vehImgRes.body.uploaded.rearView);

    // Submit driver onboarding
    const submitRes = await request(app)
      .post('/api/driver/onboarding/submit')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({});
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.applicationId).toBe(driverId);
    expect(submitRes.body.status).toBe('pending_verification');

    // Cannot go online while pending admin approval
    const blockedOnline = await request(app)
      .patch('/api/driver/availability')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ isOnline: true });
    expect(blockedOnline.status).toBe(403);
    expect(blockedOnline.body.error?.code).toBe('DRIVER_NOT_VERIFIED');

    // Non-admin captain cannot log into Admin Portal /api/auth/login
    const nonAdminLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: captainEmail, password: 'Password123!' });
    expect(nonAdminLogin.status).toBe(403);
    expect(nonAdminLogin.body.ok).toBe(false);

    // Seeded admin logs into /api/auth/login (ultra-rapido-admin contract)
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({
        identifier: 'admin@ultrarapido.in',
        password: 'admin123',
        preferredRole: 'SUPER_ADMIN',
      });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.ok).toBe(true);
    expect(adminLogin.body.data.role).toBe('SUPER_ADMIN');
    expect(adminLogin.body.data.accountRole).toBe('SUPER_ADMIN');
    const adminToken = adminLogin.body.data.token as string;
    expect(adminToken).toBeTruthy();

    // Admin Notifications returns top-level array including rider_registration
    const notifRes = await request(app)
      .get('/api/admin/notifications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notifRes.status).toBe(200);
    expect(Array.isArray(notifRes.body)).toBe(true);
    const onboardingNotif = (notifRes.body as Record<string, any>[]).find(
      (n) => n.category === 'rider_registration' && n.targetEntityId === driverId
    );
    expect(onboardingNotif).toBeTruthy();
    expect(onboardingNotif?.read).toBe(false);
    expect(onboardingNotif?.targetRoute).toBe('/captains');

    // Mark single notification read
    const readOneRes = await request(app)
      .patch(`/api/admin/notifications/${onboardingNotif!.id}/read`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send();
    expect(readOneRes.status).toBe(200);
    expect(readOneRes.body.ok).toBe(true);

    // Admin GET /api/admin/riders returns CaptainRecord with documents & vehiclePhotos
    const ridersRes = await request(app)
      .get('/api/admin/riders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ridersRes.status).toBe(200);
    expect(ridersRes.body.ok).toBe(true);
    const newRider = (ridersRes.body.riders as Record<string, any>[]).find((r) => r.id === driverId);
    expect(newRider).toBeTruthy();
    expect(newRider?.kycStatus).toBe('Pending');
    expect(newRider?.vehicleType).toBe('Auto');
    expect(newRider?.vehicleNumber).toBe('TS 09 CD 9012');
    expect(newRider?.documents).toMatchObject({
      aadhaar: true,
      drivingLicense: true,
      profilePhoto: true,
      selfieWithId: true,
      rcValid: true,
      insuranceValid: true,
    });
    expect(newRider?.vehiclePhotos).toEqual({
      frontImageUrl: vehImgRes.body.uploaded.frontView,
      sideImageUrl: vehImgRes.body.uploaded.sideView,
      rearImageUrl: vehImgRes.body.uploaded.rearView,
    });

    // Reject first, verify status & Captain cannot go online
    const rejectRes = await request(app)
      .patch(`/api/admin/riders/${driverId}/kyc`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Rejected', rejectionReason: 'Blurry RC image' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.ok).toBe(true);
    expect(rejectRes.body.data.kycStatus).toBe('Rejected');
    expect(rejectRes.body.data.rejectionReason).toBe('Blurry RC image');

    // Captain re-submits onboarding
    const resubmitRes = await request(app)
      .post('/api/driver/onboarding/submit')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({});
    expect(resubmitRes.status).toBe(200);
    expect(resubmitRes.body.status).toBe('pending_verification');

    // Approve Captain KYC -> marks docs & vehicle verified, allows going online!
    const approveRes = await request(app)
      .patch(`/api/admin/riders/${driverId}/kyc`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.ok).toBe(true);
    expect(approveRes.body.data.kycStatus).toBe('Approved');

    const verifiedVehicle = await testDb.prisma.vehicle.findUnique({ where: { id: vehicleId } });
    expect(verifiedVehicle?.approvalStatus).toBe('verified');

    const goOnlineRes = await request(app)
      .patch('/api/driver/availability')
      .set('Authorization', `Bearer ${captainToken}`)
      .send({ isOnline: true });
    expect(goOnlineRes.status).toBe(200);
    expect(goOnlineRes.body.isOnline).toBe(true);

    // Suspend -> forces offline, Unsuspend -> restores Approved
    const suspendRes = await request(app)
      .patch(`/api/admin/riders/${driverId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Routine audit' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.kycStatus).toBe('Suspended');
    expect(suspendRes.body.data.onlineStatus).toBe('Offline');

    const unsuspendRes = await request(app)
      .patch(`/api/admin/riders/${driverId}/unsuspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send();
    expect(unsuspendRes.status).toBe(200);
    expect(unsuspendRes.body.data.kycStatus).toBe('Approved');

    // Read-all notifications
    const readAllRes = await request(app)
      .patch('/api/admin/notifications/read-all')
      .set('Authorization', `Bearer ${adminToken}`)
      .send();
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.readAll).toBe(true);
  });

  it('supports guarded admin signup and forgot-password -> verify-otp -> reset-password -> change-password', async () => {
    // Unauthenticated signup without inviteCode is blocked
    const blockedSignup = await request(app).post('/api/auth/admin/signup').send({
      name: 'Rogue Admin',
      email: 'rogue@ultrarapido.in',
      password: 'Password123!',
    });
    expect(blockedSignup.status).toBe(403);
    expect(blockedSignup.body.ok).toBe(false);

    // Invite-code signup creates ADMIN account cleanly
    const signupRes = await request(app).post('/api/auth/admin/signup').send({
      name: 'Ops Manager',
      email: 'ops.manager@ultrarapido.in',
      phone: '9123450001',
      password: 'InitialPass123!',
      zone: 'Madhapur',
      inviteCode: 'test-super-invite-2027',
    });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.ok).toBe(true);
    expect(signupRes.body.data.role).toBe('ADMIN');
    const opsToken = signupRes.body.data.token as string;

    // Profile update
    const profileRes = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ name: 'Ops Lead', zone: 'Hitech City' });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.name).toBe('Ops Lead');
    expect(profileRes.body.data.zone).toBe('Hitech City');

    // Change password
    const changePassRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ currentPassword: 'InitialPass123!', newPassword: 'ChangedPass123!' });
    expect(changePassRes.status).toBe(200);
    expect(changePassRes.body.ok).toBe(true);

    // Forgot password -> verify OTP -> reset password
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: 'ops.manager@ultrarapido.in' });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.ok).toBe(true);
    const resetOtp = forgotRes.body.data.devOtpPreview as string;
    expect(resetOtp).toMatch(/^\d{4,6}$/);

    const verifyResetOtpRes = await request(app)
      .post('/api/auth/verify-otp')
      .send({ identifier: 'ops.manager@ultrarapido.in', otp: resetOtp });
    expect(verifyResetOtpRes.status).toBe(200);
    expect(verifyResetOtpRes.body.ok).toBe(true);

    const resetPassRes = await request(app)
      .post('/api/auth/reset-password')
      .send({
        identifier: 'ops.manager@ultrarapido.in',
        otp: resetOtp,
        newPassword: 'ResetFinalPass123!',
      });
    expect(resetPassRes.status).toBe(200);
    expect(resetPassRes.body.ok).toBe(true);

    // Log in with final password
    const reloginRes = await request(app).post('/api/auth/login').send({
      identifier: 'ops.manager@ultrarapido.in',
      password: 'ResetFinalPass123!',
    });
    expect(reloginRes.status).toBe(200);
    expect(reloginRes.body.ok).toBe(true);
    expect(reloginRes.body.data.name).toBe('Ops Lead');
  });
});
