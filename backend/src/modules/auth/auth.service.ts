import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import { signAccessToken } from '../../middlewares/auth.js';
import type { AppRole } from '../../types/express.d.js';
import {
  generateFourDigitOtp,
  generateOpaqueToken,
  hashPassword,
  sha256,
  verifyPassword,
} from '../../utils/crypto.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../utils/errors.js';
import { authRepository } from './auth.repository.js';

function validateMinimumAge18(dob: string): boolean {
  const m = dob.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const day = Number(m[1]);
  const month = Number(m[2]) - 1;
  const year = Number(m[3]);
  const dt = new Date(year, month, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month || dt.getDate() !== day) {
    return false;
  }
  const now = new Date();
  let age = now.getFullYear() - dt.getFullYear();
  const mDiff = now.getMonth() - dt.getMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < dt.getDate())) {
    age--;
  }
  return age >= 18;
}

async function createSessionTokens(
  user: { id: string; role: string; email: string; phone: string },
  captainCode: string | null,
  meta?: { deviceId?: string; deviceName?: string; platform?: string; ipAddress?: string; userAgent?: string; rememberMe?: boolean }
) {
  const sessionId = crypto.randomUUID();
  const refreshToken = generateOpaqueToken(32);
  const days = meta?.rememberMe ? 60 : 30;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  await authRepository.createSession({
    id: sessionId,
    userId: user.id,
    refreshTokenHash: sha256(refreshToken),
    deviceId: meta?.deviceId,
    deviceName: meta?.deviceName,
    platform: meta?.platform,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
    expiresAt,
  });

  const accessToken = signAccessToken({
    userId: user.id,
    role: user.role as AppRole,
    email: user.email,
    phone: user.phone,
    sessionId,
    captainCode,
  });

  return {
    sessionId,
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  };
}

async function issueOtpChallenge(
  target: string,
  channel: 'sms' | 'email',
  purpose: 'signup' | 'login' | 'reset_password',
  userId?: string
) {
  const normalizedTarget = target.trim().toLowerCase().replace(/[\s-]/g, '');
  const windowStart = new Date(Date.now() - 15 * 60 * 1000);
  const recentCount = await authRepository.countRecentResends(
    normalizedTarget,
    channel,
    purpose,
    windowStart
  );
  if (recentCount >= env.OTP_MAX_RESENDS) {
    throw new TooManyRequestsError(
      'OTP resend limit reached. Please wait 15 minutes before requesting a new code.'
    );
  }

  const code = generateFourDigitOtp();
  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  await getPrisma().$transaction(async (tx) => {
    await tx.otpVerification.updateMany({
      where: { target: normalizedTarget, channel, purpose, status: 'active' },
      data: { status: 'invalidated' },
    });

    await tx.otpVerification.create({
      data: {
        userId: userId ?? null,
        target: normalizedTarget,
        channel,
        purpose,
        codeHash: sha256(code),
        maxAttempts: env.OTP_MAX_ATTEMPTS,
        resendCount: recentCount,
        status: 'active',
        expiresAt,
      },
    });
  });

  return {
    channel,
    target: normalizedTarget,
    expiresAtIso: expiresAt.toISOString(),
    ...(env.NODE_ENV !== 'production' ? { devOtpCode: code } : {}),
  };
}

export const authService = {
  async registerDriver(
    input: {
      firstName: string;
      lastName: string;
      dob: string;
      email: string;
      countryCode: string;
      phone: string;
      password?: string;
      city?: string;
      deviceId?: string;
      deviceName?: string;
      platform?: string;
    },
    reqMeta: { ipAddress?: string; userAgent?: string }
  ) {
    if (!validateMinimumAge18(input.dob)) {
      throw new BadRequestError('Driver applicant must be at least 18 years old.');
    }

    const existing = await authRepository.findUserByEmailOrPhone(input.email, input.phone);
    if (existing) {
      throw new ConflictError('An account with this email or mobile number already exists.');
    }

    const passwordHash = input.password ? await hashPassword(input.password) : null;
    const year = new Date().getFullYear();
    const rand = Math.floor(1000 + Math.random() * 9000);
    const captainCode = `UR-CAP-${rand}`;
    const applicationId = `UR-CAP-${year}-${rand}`;
    const referralCode = `${input.firstName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}${rand}`;
    const fullName = `${input.firstName.trim()} ${input.lastName.trim()}`;

    const created = await getPrisma().$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.toLowerCase(),
          countryCode: input.countryCode,
          phone: input.phone,
          passwordHash,
          role: 'captain',
        },
      });

      const driver = await tx.driver.create({
        data: {
          userId: user.id,
          captainCode,
          applicationId,
          dob: input.dob,
          city: input.city ?? 'Hyderabad',
          accountStatus: 'pending_verification',
          availabilityStatus: 'offline',
          referralCode,
          profileCompletionPct: 45,
        },
      });

      await tx.wallet.create({
        data: {
          driverId: user.id,
          balanceInr: '0.00',
          pendingBalanceInr: '0.00',
          currency: 'INR',
        },
      });

      await tx.driverService.createMany({
        data: [
          {
            driverId: user.id,
            serviceKey: 'svc-bike',
            name: 'Bike Taxi',
            description: 'Standard commuter rides in your operating zone',
            enabled: true,
            locked: false,
          },
          {
            driverId: user.id,
            serviceKey: 'svc-pass',
            name: 'Ultra Pass Commutes',
            description: 'Scheduled daily/weekly/monthly pass bookings',
            enabled: true,
            locked: false,
          },
          {
            driverId: user.id,
            serviceKey: 'svc-parcel',
            name: 'Parcel Delivery',
            description: 'Local package & document drop-offs up to 5 kg',
            enabled: true,
            locked: false,
          },
          {
            driverId: user.id,
            serviceKey: 'svc-auto',
            name: 'Auto / Cab Upgrades',
            description: 'Requires 3-wheeler or 4-wheeler RC verification',
            enabled: false,
            locked: true,
          },
        ],
      });

      return { user, driver };
    });

    const smsOtp = await issueOtpChallenge(created.user.phone, 'sms', 'signup', created.user.id);
    const tokens = await createSessionTokens(created.user, created.driver.captainCode, {
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      platform: input.platform,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
    });

    return {
      user: {
        id: created.user.id,
        fullName: created.user.fullName,
        email: created.user.email,
        phone: created.user.phone,
        role: created.user.role,
        passwordConfigured: Boolean(passwordHash),
      },
      driver: {
        captainCode: created.driver.captainCode,
        applicationId: created.driver.applicationId,
        accountStatus: created.driver.accountStatus,
      },
      otpVerification: smsOtp,
      ...tokens,
    };
  },

  async sendOtp(input: {
    target: string;
    channel: 'sms' | 'email';
    purpose: 'signup' | 'login' | 'reset_password';
  }) {
    const user = await authRepository.findUserByIdentifier(input.target);
    return issueOtpChallenge(input.target, input.channel, input.purpose, user?.id);
  },

  async verifyOtp(input: {
    target: string;
    code: string;
    channel: 'sms' | 'email';
    purpose: 'signup' | 'login' | 'reset_password';
  }) {
    const normalized = input.target.trim().toLowerCase().replace(/[\s-]/g, '');
    const record = await authRepository.findLatestOtp(normalized, input.channel, input.purpose);

    if (!record) {
      throw new NotFoundError('No active OTP challenge found for this target.');
    }
    if (record.expiresAt.getTime() < Date.now()) {
      await getPrisma().otpVerification.update({
        where: { id: record.id },
        data: { status: 'expired' },
      });
      throw new GoneError('Verification code has expired. Please request a new code.');
    }
    if (record.attempts >= record.maxAttempts) {
      await getPrisma().otpVerification.update({
        where: { id: record.id },
        data: { status: 'locked' },
      });
      throw new TooManyRequestsError('Maximum OTP verification attempts exceeded.');
    }

    if (sha256(input.code) !== record.codeHash) {
      const nextAttempts = record.attempts + 1;
      const locked = nextAttempts >= record.maxAttempts;
      await getPrisma().otpVerification.update({
        where: { id: record.id },
        data: { attempts: nextAttempts, status: locked ? 'locked' : 'active' },
      });
      throw new BadRequestError(
        locked
          ? 'OTP locked due to repeated invalid attempts.'
          : `Incorrect OTP. ${record.maxAttempts - nextAttempts} attempt(s) left.`,
        { attemptsRemaining: Math.max(0, record.maxAttempts - nextAttempts) }
      );
    }

    await getPrisma().$transaction(async (tx) => {
      await tx.otpVerification.update({
        where: { id: record.id },
        data: { status: 'verified', verifiedAt: new Date() },
      });

      if (input.channel === 'sms') {
        await tx.user.updateMany({
          where: { phone: normalized },
          data: { isPhoneVerified: true },
        });
      } else {
        await tx.user.updateMany({
          where: { email: normalized },
          data: { isEmailVerified: true },
        });
      }
    });

    return {
      verified: true,
      target: normalized,
      channel: input.channel,
      purpose: input.purpose,
    };
  },

  async login(
    input: {
      identifier: string;
      password: string;
      rememberMe: boolean;
      deviceId?: string;
      deviceName?: string;
      platform?: string;
    },
    reqMeta: { ipAddress?: string; userAgent?: string }
  ) {
    const user = await authRepository.findUserByIdentifier(input.identifier);
    if (!user) {
      throw new UnauthorizedError('Invalid phone/email or password.');
    }
    if (!user.passwordHash) {
      throw new UnauthorizedError(
        'Password has not been set for this account yet. Use Forgot Password / OTP verification to create a password.',
        'PASSWORD_NOT_SET'
      );
    }

    const matches = await verifyPassword(input.password, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedError('Invalid phone/email or password.');
    }

    if (user.role !== 'captain' && user.role !== 'admin') {
      throw new ForbiddenError('This endpoint only accepts Captain or Admin accounts.');
    }

    if (user.driver?.accountStatus === 'suspended') {
      throw new ForbiddenError('Driver account is suspended. Contact Captain support.');
    }

    const tokens = await createSessionTokens(user, user.driver?.captainCode ?? null, {
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      platform: input.platform,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      rememberMe: input.rememberMe,
    });

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatarUrl: user.avatarUrl,
      },
      driver: user.driver
        ? {
            captainCode: user.driver.captainCode,
            applicationId: user.driver.applicationId,
            accountStatus: user.driver.accountStatus,
            availabilityStatus: user.driver.availabilityStatus,
          }
        : null,
      ...tokens,
    };
  },

  async refreshToken(refreshToken: string, reqMeta: { ipAddress?: string; userAgent?: string }) {
    const session = await authRepository.findSessionByRefreshHash(sha256(refreshToken));
    if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedError('Refresh token is invalid or expired.');
    }

    await authRepository.revokeSession(session.id, session.userId);
    return createSessionTokens(
      session.user,
      session.user.driver?.captainCode ?? null,
      reqMeta
    );
  },

  async logout(sessionId: string, userId: string) {
    await authRepository.revokeSession(sessionId, userId);
    return { loggedOut: true };
  },

  async logoutAll(userId: string) {
    await authRepository.revokeAllSessions(userId);
    return { loggedOutAll: true };
  },

  async listSessions(userId: string) {
    return authRepository.listUserSessions(userId);
  },

  async revokeSessionById(userId: string, targetSessionId: string) {
    const res = await authRepository.revokeSession(targetSessionId, userId);
    if (res.count === 0) throw new NotFoundError('Active session not found.');
    return { revoked: true, sessionId: targetSessionId };
  },

  async forgotPassword(target: string) {
    const user = await authRepository.findUserByIdentifier(target);
    const channel: 'sms' | 'email' = target.includes('@') ? 'email' : 'sms';
    if (!user) {
      return {
        sent: true,
        channel,
        message: 'If an account matches this contact, a reset OTP has been sent.',
      };
    }

    const challenge = await issueOtpChallenge(
      channel === 'email' ? user.email : user.phone,
      channel,
      'reset_password',
      user.id
    );
    return {
      sent: true,
      ...challenge,
      message: `Password reset OTP dispatched via ${channel}.`,
    };
  },

  async resetPassword(input: { target: string; code: string; newPassword: string }) {
    const channel: 'sms' | 'email' = input.target.includes('@') ? 'email' : 'sms';
    await this.verifyOtp({
      target: input.target,
      code: input.code,
      channel,
      purpose: 'reset_password',
    });

    const user = await authRepository.findUserByIdentifier(input.target);
    if (!user) throw new NotFoundError('Account not found.');

    const nextHash = await hashPassword(input.newPassword);
    await getPrisma().$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: nextHash },
      });
      await tx.driverSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return { reset: true, message: 'Password updated and existing sessions invalidated.' };
  },

  async changePassword(userId: string, input: { currentPassword?: string; newPassword: string }) {
    const user = await getPrisma().user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError('User not found.');

    if (user.passwordHash) {
      if (!input.currentPassword) {
        throw new BadRequestError('Current password is required.');
      }
      const valid = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!valid) throw new UnauthorizedError('Current password is incorrect.');
    }

    const nextHash = await hashPassword(input.newPassword);
    await getPrisma().user.update({
      where: { id: userId },
      data: { passwordHash: nextHash },
    });

    return { changed: true, message: 'Password updated successfully.' };
  },
};
