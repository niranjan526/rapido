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
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../utils/errors.js';
import { verifyFirebaseIdToken } from '../../utils/firebaseAuth.js';
import { verifyOAuthIdToken, type OAuthProvider } from '../../utils/oauth.js';
import {
  authRepository,
  getPhoneLookupCandidates,
  normalizeAuthIdentifier,
} from './auth.repository.js';

function phonesMatch(actualPhone: string, expectedPhone: string): boolean {
  const actualClean = actualPhone.trim().replace(/[\s-]/g, '');
  const expectedClean = expectedPhone.trim().replace(/[\s-]/g, '');
  if (!actualClean || !expectedClean) return false;
  if (expectedClean.startsWith('+') && actualClean.startsWith('+')) {
    return actualClean === expectedClean;
  }
  const actualCandidates = getPhoneLookupCandidates(actualClean);
  return getPhoneLookupCandidates(expectedClean).some((cand) =>
    actualCandidates.includes(cand)
  );
}

async function provisionCaptainOnboarding(params: {
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  countryCode: string;
  phone: string | null;
  passwordHash: string | null;
  authProvider: 'local' | 'google' | 'apple' | 'firebase';
  googleId?: string | null;
  appleId?: string | null;
  firebaseUid?: string | null;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  avatarUrl?: string | null;
  dob?: string;
  city?: string;
  profileCompletionPct: number;
}) {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const captainCode = `UR-CAP-${rand}`;
  const applicationId = `UR-CAP-${year}-${rand}`;
  const referralCode = `${params.firstName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'CAP'}${rand}`;

  return getPrisma().$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: params.fullName,
        firstName: params.firstName,
        lastName: params.lastName,
        email: params.email,
        countryCode: params.countryCode,
        phone: params.phone,
        passwordHash: params.passwordHash,
        authProvider: params.authProvider,
        googleId: params.googleId ?? null,
        appleId: params.appleId ?? null,
        firebaseUid: params.firebaseUid ?? null,
        role: 'captain',
        isEmailVerified: params.isEmailVerified,
        isPhoneVerified: params.isPhoneVerified,
        avatarUrl: params.avatarUrl ?? null,
      },
    });

    const driver = await tx.driver.create({
      data: {
        userId: user.id,
        captainCode,
        applicationId,
        dob: params.dob ?? '01/01/1995',
        city: params.city ?? 'Hyderabad',
        accountStatus: 'pending_verification',
        availabilityStatus: 'offline',
        referralCode,
        profileCompletionPct: params.profileCompletionPct,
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
}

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
  user: { id: string; role: string; email: string; phone: string | null },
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
  const normalizedTarget = normalizeAuthIdentifier(target);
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
      where: {
        target:
          channel === 'sms'
            ? { in: getPhoneLookupCandidates(normalizedTarget) }
            : normalizedTarget,
        channel,
        purpose,
        status: 'active',
      },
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
    codeLength: 4,
    resendCooldownSeconds: 30,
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

    const [smsOtp, emailOtp] = await Promise.all([
      issueOtpChallenge(created.user.phone!, 'sms', 'signup', created.user.id),
      issueOtpChallenge(created.user.email, 'email', 'signup', created.user.id),
    ]);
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
        authProvider: created.user.authProvider,
        isPhoneVerified: created.user.isPhoneVerified,
        isEmailVerified: created.user.isEmailVerified,
        passwordConfigured: Boolean(passwordHash),
      },
      driver: {
        captainCode: created.driver.captainCode,
        applicationId: created.driver.applicationId,
        accountStatus: created.driver.accountStatus,
      },
      signupOtpRequired: true,
      verificationStatus: {
        isPhoneVerified: false,
        isEmailVerified: false,
        signupCompleted: false,
      },
      otpVerification: smsOtp,
      otpVerifications: {
        sms: smsOtp,
        email: emailOtp,
      },
      ...tokens,
    };
  },

  async sendOtp(input: {
    target: string;
    channel: 'sms' | 'email';
    purpose: 'signup' | 'login' | 'reset_password';
  }) {
    const user = await authRepository.findUserByIdentifier(input.target);
    if (input.purpose === 'login') {
      if (!user) {
        throw new NotFoundError(
          'No Captain account found for this contact. Please complete Rider Signup first.',
          'ACCOUNT_NOT_FOUND'
        );
      }
      if (user.role !== 'captain' && user.role !== 'admin') {
        throw new ForbiddenError('This endpoint only accepts Captain or Admin accounts.');
      }
      if (user.driver?.accountStatus === 'suspended') {
        throw new ForbiddenError('Driver account is suspended. Contact Captain support.');
      }
    }
    return issueOtpChallenge(input.target, input.channel, input.purpose, user?.id);
  },

  async verifyOtp(
    input: {
      target: string;
      code: string;
      channel: 'sms' | 'email';
      purpose: 'signup' | 'login' | 'reset_password';
    },
    reqMeta?: { ipAddress?: string; userAgent?: string }
  ) {
    const normalized = normalizeAuthIdentifier(input.target);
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

    const updatedUser = await getPrisma().$transaction(async (tx) => {
      await tx.otpVerification.update({
        where: { id: record.id },
        data: { status: 'verified', verifiedAt: new Date() },
      });

      if (input.channel === 'sms') {
        const phoneCandidates = getPhoneLookupCandidates(normalized);
        await tx.user.updateMany({
          where: { phone: { in: phoneCandidates } },
          data: { isPhoneVerified: true },
        });
        return tx.user.findFirst({ where: { phone: { in: phoneCandidates } } });
      }
      await tx.user.updateMany({
        where: { email: normalized },
        data: { isEmailVerified: true },
      });
      return tx.user.findUnique({ where: { email: normalized } });
    });

    const isPhoneVerified = updatedUser?.isPhoneVerified ?? input.channel === 'sms';
    const isEmailVerified = updatedUser?.isEmailVerified ?? input.channel === 'email';

    if (input.purpose === 'login') {
      if (!updatedUser) {
        throw new NotFoundError(
          'No Captain account found for this contact. Please complete Rider Signup first.',
          'ACCOUNT_NOT_FOUND'
        );
      }
      const userWithDriver = await getPrisma().user.findUnique({
        where: { id: updatedUser.id },
        include: { driver: true },
      });
      if (!userWithDriver) {
        throw new NotFoundError('Captain account not found.', 'ACCOUNT_NOT_FOUND');
      }
      if (userWithDriver.role !== 'captain' && userWithDriver.role !== 'admin') {
        throw new ForbiddenError('This endpoint only accepts Captain or Admin accounts.');
      }
      if (userWithDriver.driver?.accountStatus === 'suspended') {
        throw new ForbiddenError('Driver account is suspended. Contact Captain support.');
      }
      const pendingChannels: Array<'sms' | 'email'> = [];
      if (userWithDriver.phone && !userWithDriver.isPhoneVerified) pendingChannels.push('sms');
      if (userWithDriver.email && !userWithDriver.isEmailVerified) pendingChannels.push('email');
      if (pendingChannels.length > 0) {
        throw new AppError(
          403,
          'SIGNUP_OTP_VERIFICATION_REQUIRED',
          'Please complete mobile and email OTP verification before signing in.',
          {
            pendingChannels,
            isPhoneVerified: userWithDriver.isPhoneVerified,
            isEmailVerified: userWithDriver.isEmailVerified,
            phone: userWithDriver.phone,
            email: userWithDriver.email,
          }
        );
      }
      const tokens = await createSessionTokens(
        userWithDriver,
        userWithDriver.driver?.captainCode ?? null,
        {
          ipAddress: reqMeta?.ipAddress,
          userAgent: reqMeta?.userAgent,
          rememberMe: true,
        }
      );
      return {
        verified: true,
        target: normalized,
        channel: input.channel,
        purpose: input.purpose,
        user: {
          id: userWithDriver.id,
          fullName: userWithDriver.fullName,
          email: userWithDriver.email,
          phone: userWithDriver.phone,
          role: userWithDriver.role,
          avatarUrl: userWithDriver.avatarUrl,
        },
        driver: userWithDriver.driver
          ? {
              captainCode: userWithDriver.driver.captainCode,
              applicationId: userWithDriver.driver.applicationId,
              accountStatus: userWithDriver.driver.accountStatus,
              availabilityStatus: userWithDriver.driver.availabilityStatus,
            }
          : null,
        verificationStatus: {
          isPhoneVerified: userWithDriver.isPhoneVerified,
          isEmailVerified: userWithDriver.isEmailVerified,
          signupCompleted: userWithDriver.isPhoneVerified && userWithDriver.isEmailVerified,
        },
        ...tokens,
      };
    }

    return {
      verified: true,
      target: normalized,
      channel: input.channel,
      purpose: input.purpose,
      verificationStatus: {
        isPhoneVerified,
        isEmailVerified,
        signupCompleted: isPhoneVerified && isEmailVerified,
      },
    };
  },

  async verifySignupOtps(input: {
    phone?: string;
    smsCode?: string;
    email?: string;
    emailCode?: string;
  }) {
    let lastStatus = {
      isPhoneVerified: false,
      isEmailVerified: false,
      signupCompleted: false,
    };

    if (input.phone && input.smsCode) {
      const res = await this.verifyOtp({
        target: input.phone,
        code: input.smsCode,
        channel: 'sms',
        purpose: 'signup',
      });
      lastStatus = res.verificationStatus;
    }

    if (input.email && input.emailCode) {
      const res = await this.verifyOtp({
        target: input.email,
        code: input.emailCode,
        channel: 'email',
        purpose: 'signup',
      });
      lastStatus = res.verificationStatus;
    }

    return {
      verified: true,
      verificationStatus: lastStatus,
    };
  },

  async oauthSignInOrSignUp(
    provider: OAuthProvider,
    input: {
      idToken: string;
      authorizationCode?: string;
      email?: string;
      fullName?: string;
      firstName?: string;
      lastName?: string;
      avatarUrl?: string;
      countryCode: string;
      phone?: string;
      dob?: string;
      city?: string;
      deviceId?: string;
      deviceName?: string;
      platform?: string;
    },
    reqMeta: { ipAddress?: string; userAgent?: string }
  ) {
    const profile = await verifyOAuthIdToken({
      provider,
      idToken: input.idToken,
      emailHint: input.email,
      fullNameHint: input.fullName,
      firstNameHint: input.firstName,
      lastNameHint: input.lastName,
      avatarUrlHint: input.avatarUrl,
    });

    const providerUser =
      provider === 'google'
        ? await authRepository.findUserByGoogleId(profile.providerUserId)
        : await authRepository.findUserByAppleId(profile.providerUserId);

    const existingUser =
      providerUser ??
      (profile.email ? await authRepository.findUserByEmail(profile.email) : null);

    if (existingUser) {
      if (existingUser.role !== 'captain' && existingUser.role !== 'admin') {
        throw new ForbiddenError('This endpoint only accepts Captain or Admin accounts.');
      }
      if (existingUser.driver?.accountStatus === 'suspended') {
        throw new ForbiddenError('Driver account is suspended. Contact Captain support.');
      }

      if (input.phone && existingUser.phone && existingUser.phone !== input.phone) {
        throw new ConflictError('An account with a different phone number is already linked to this email.');
      }

      if (input.phone && !existingUser.phone) {
        const phoneOwner = await authRepository.findUserByPhone(input.phone);
        if (phoneOwner && phoneOwner.id !== existingUser.id) {
          throw new ConflictError('This mobile number is already linked to another account.');
        }
      }

      const updatedUser = await getPrisma().user.update({
        where: { id: existingUser.id },
        data: {
          ...(provider === 'google' && !existingUser.googleId ? { googleId: profile.providerUserId } : {}),
          ...(provider === 'apple' && !existingUser.appleId ? { appleId: profile.providerUserId } : {}),
          ...(profile.emailVerified && !existingUser.isEmailVerified ? { isEmailVerified: true } : {}),
          ...(profile.avatarUrl && !existingUser.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
          ...(input.phone && !existingUser.phone ? { phone: input.phone, countryCode: input.countryCode } : {}),
        },
        include: { driver: true },
      });

      const otpVerification =
        input.phone && !updatedUser.isPhoneVerified
          ? await issueOtpChallenge(input.phone, 'sms', 'signup', updatedUser.id)
          : undefined;

      const tokens = await createSessionTokens(
        updatedUser,
        updatedUser.driver?.captainCode ?? null,
        {
          deviceId: input.deviceId,
          deviceName: input.deviceName,
          platform: input.platform,
          ipAddress: reqMeta.ipAddress,
          userAgent: reqMeta.userAgent,
          rememberMe: true,
        }
      );

      return {
        isNewUser: false,
        provider,
        user: {
          id: updatedUser.id,
          fullName: updatedUser.fullName,
          email: updatedUser.email,
          phone: updatedUser.phone,
          role: updatedUser.role,
          authProvider: updatedUser.authProvider,
          isPhoneVerified: updatedUser.isPhoneVerified,
          isEmailVerified: updatedUser.isEmailVerified,
          avatarUrl: updatedUser.avatarUrl,
        },
        driver: updatedUser.driver
          ? {
              captainCode: updatedUser.driver.captainCode,
              applicationId: updatedUser.driver.applicationId,
              accountStatus: updatedUser.driver.accountStatus,
              availabilityStatus: updatedUser.driver.availabilityStatus,
            }
          : null,
        requiresPhoneVerification: !updatedUser.isPhoneVerified,
        ...(otpVerification ? { otpVerification } : {}),
        ...tokens,
      };
    }

    const resolvedEmail =
      profile.email ??
      (provider === 'apple'
        ? `apple.${profile.providerUserId.replace(/[^a-zA-Z0-9._-]/g, '_')}@privaterelay.appleid.local`
        : undefined);
    if (!resolvedEmail) {
      throw new BadRequestError(`Email address is required for ${provider} sign-up.`, undefined, 'OAUTH_EMAIL_REQUIRED');
    }

    if (input.dob && !validateMinimumAge18(input.dob)) {
      throw new BadRequestError('Driver applicant must be at least 18 years old.');
    }

    if (input.phone) {
      const phoneOwner = await authRepository.findUserByPhone(input.phone);
      if (phoneOwner) {
        throw new ConflictError('An account with this mobile number already exists.');
      }
    }

    const derivedFirstName =
      profile.firstName ??
      (profile.fullName ? profile.fullName.split(/\s+/)[0] : resolvedEmail.split('@')[0]);
    const derivedLastName =
      profile.lastName ??
      (profile.fullName && profile.fullName.split(/\s+/).length > 1
        ? profile.fullName.split(/\s+/).slice(1).join(' ')
        : 'Captain');
    const derivedFullName =
      profile.fullName ?? `${derivedFirstName} ${derivedLastName}`.trim();

    const created = await provisionCaptainOnboarding({
      fullName: derivedFullName,
      firstName: derivedFirstName,
      lastName: derivedLastName,
      email: resolvedEmail,
      countryCode: input.countryCode,
      phone: input.phone ?? null,
      passwordHash: null,
      authProvider: provider,
      googleId: provider === 'google' ? profile.providerUserId : null,
      appleId: provider === 'apple' ? profile.providerUserId : null,
      isEmailVerified: profile.emailVerified,
      isPhoneVerified: false,
      avatarUrl: profile.avatarUrl ?? null,
      dob: input.dob,
      city: input.city,
      profileCompletionPct: input.phone ? 45 : 35,
    });

    const otpVerification = created.user.phone
      ? await issueOtpChallenge(created.user.phone, 'sms', 'signup', created.user.id)
      : undefined;

    const tokens = await createSessionTokens(created.user, created.driver.captainCode, {
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      platform: input.platform,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      rememberMe: true,
    });

    return {
      isNewUser: true,
      provider,
      user: {
        id: created.user.id,
        fullName: created.user.fullName,
        email: created.user.email,
        phone: created.user.phone,
        role: created.user.role,
        authProvider: created.user.authProvider,
        isPhoneVerified: created.user.isPhoneVerified,
        isEmailVerified: created.user.isEmailVerified,
        avatarUrl: created.user.avatarUrl,
      },
      driver: {
        captainCode: created.driver.captainCode,
        applicationId: created.driver.applicationId,
        accountStatus: created.driver.accountStatus,
        availabilityStatus: created.driver.availabilityStatus,
      },
      requiresPhoneVerification: !created.user.isPhoneVerified,
      ...(otpVerification ? { otpVerification } : {}),
      ...tokens,
    };
  },

  async verifyFirebasePhoneOtp(
    input: {
      firebaseIdToken: string;
      phone?: string;
      email?: string;
      purpose?: string;
    },
    reqMeta?: { ipAddress?: string; userAgent?: string }
  ) {
    const profile = await verifyFirebaseIdToken(input.firebaseIdToken, {
      phoneHint: input.phone,
      emailHint: input.email,
    });

    if (!profile.phoneNumber) {
      throw new BadRequestError(
        'Firebase token does not contain a verified phone number.',
        undefined,
        'FIREBASE_PHONE_MISSING'
      );
    }

    if (input.phone && !phonesMatch(profile.phoneNumber, input.phone)) {
      throw new BadRequestError(
        'Verified Firebase phone number does not match the submitted mobile number.',
        undefined,
        'FIREBASE_PHONE_MISMATCH'
      );
    }

    const phoneCandidates = getPhoneLookupCandidates(profile.phoneNumber);
    const uidOwner = await authRepository.findUserByFirebaseUid(profile.uid);
    const byPhone = await authRepository.findUserByPhone(profile.phoneNumber);
    const byEmail =
      !byPhone && input.email ? await authRepository.findUserByEmail(input.email) : null;
    const matchedUser = byPhone ?? byEmail;

    if (uidOwner && matchedUser && uidOwner.id !== matchedUser.id) {
      throw new ConflictError('This Firebase identity is already linked to another account.');
    }

    if (byEmail && byEmail.phone && !phonesMatch(profile.phoneNumber, byEmail.phone)) {
      throw new ConflictError('Verified Firebase phone number does not match this account.');
    }

    const updatedUser = await getPrisma().$transaction(async (tx) => {
      await tx.otpVerification.updateMany({
        where: {
          target: { in: phoneCandidates },
          channel: 'sms',
          status: 'active',
        },
        data: { status: 'verified', verifiedAt: new Date() },
      });

      if (!matchedUser) {
        return null;
      }

      return tx.user.update({
        where: { id: matchedUser.id },
        data: {
          isPhoneVerified: true,
          ...(!matchedUser.firebaseUid && !uidOwner ? { firebaseUid: profile.uid } : {}),
          ...(!matchedUser.phone ? { phone: input.phone ?? profile.phoneNumber } : {}),
        },
      });
    });

    const isPhoneVerified = updatedUser?.isPhoneVerified ?? true;
    const isEmailVerified = updatedUser?.isEmailVerified ?? false;

    if (input.purpose === 'login' && updatedUser) {
      const userWithDriver = await getPrisma().user.findUnique({
        where: { id: updatedUser.id },
        include: { driver: true },
      });
      if (
        userWithDriver &&
        (userWithDriver.role === 'captain' || userWithDriver.role === 'admin') &&
        userWithDriver.driver?.accountStatus !== 'suspended'
      ) {
        const tokens = await createSessionTokens(
          userWithDriver,
          userWithDriver.driver?.captainCode ?? null,
          {
            ipAddress: reqMeta?.ipAddress,
            userAgent: reqMeta?.userAgent,
            rememberMe: true,
          }
        );
        return {
          verified: true,
          provider: 'firebase' as const,
          firebaseUid: profile.uid,
          phoneNumber: userWithDriver.phone ?? profile.phoneNumber,
          user: {
            id: userWithDriver.id,
            fullName: userWithDriver.fullName,
            email: userWithDriver.email,
            phone: userWithDriver.phone,
            role: userWithDriver.role,
            avatarUrl: userWithDriver.avatarUrl,
          },
          driver: userWithDriver.driver
            ? {
                captainCode: userWithDriver.driver.captainCode,
                applicationId: userWithDriver.driver.applicationId,
                accountStatus: userWithDriver.driver.accountStatus,
                availabilityStatus: userWithDriver.driver.availabilityStatus,
              }
            : null,
          verificationStatus: {
            isPhoneVerified,
            isEmailVerified,
            signupCompleted: isPhoneVerified && isEmailVerified,
          },
          ...tokens,
        };
      }
    }

    return {
      verified: true,
      provider: 'firebase' as const,
      firebaseUid: profile.uid,
      phoneNumber: updatedUser?.phone ?? profile.phoneNumber,
      verificationStatus: {
        isPhoneVerified,
        isEmailVerified,
        signupCompleted: isPhoneVerified && isEmailVerified,
      },
    };
  },

  async firebaseOAuthSignIn(
    input: {
      firebaseIdToken: string;
      phone?: string;
      countryCode: string;
      fullName?: string;
      dob?: string;
      city?: string;
      deviceId?: string;
      deviceName?: string;
      platform?: string;
    },
    reqMeta: { ipAddress?: string; userAgent?: string }
  ) {
    const profile = await verifyFirebaseIdToken(input.firebaseIdToken, {
      phoneHint: input.phone,
      fullNameHint: input.fullName,
    });

    const resolvedProvider: 'google' | 'apple' | 'firebase' =
      profile.signInProvider === 'google.com'
        ? 'google'
        : profile.signInProvider === 'apple.com'
          ? 'apple'
          : 'firebase';

    const byUid = await authRepository.findUserByFirebaseUid(profile.uid);
    const byTokenPhone =
      !byUid && profile.phoneNumber
        ? await authRepository.findUserByPhone(profile.phoneNumber)
        : null;
    const byEmail =
      !byUid && !byTokenPhone && profile.email
        ? await authRepository.findUserByEmail(profile.email)
        : null;
    const byInputPhone =
      !byUid && !byTokenPhone && !byEmail && input.phone
        ? await authRepository.findUserByPhone(input.phone)
        : null;
    const existingUser = byUid ?? byTokenPhone ?? byEmail ?? byInputPhone;

    if (existingUser) {
      if (existingUser.role !== 'captain' && existingUser.role !== 'admin') {
        throw new ForbiddenError('This endpoint only accepts Captain or Admin accounts.');
      }
      if (existingUser.driver?.accountStatus === 'suspended') {
        throw new ForbiddenError('Driver account is suspended. Contact Captain support.');
      }
      if (input.phone && existingUser.phone && !phonesMatch(existingUser.phone, input.phone)) {
        throw new ConflictError('An account with a different phone number is already linked to this profile.');
      }

      const candidatePhone = input.phone ?? profile.phoneNumber;
      if (candidatePhone && !existingUser.phone) {
        const phoneOwner = await authRepository.findUserByPhone(candidatePhone);
        if (phoneOwner && phoneOwner.id !== existingUser.id) {
          throw new ConflictError('This mobile number is already linked to another account.');
        }
      }

      const updatedUser = await getPrisma().user.update({
        where: { id: existingUser.id },
        data: {
          ...(!existingUser.firebaseUid ? { firebaseUid: profile.uid } : {}),
          ...(profile.emailVerified && !existingUser.isEmailVerified ? { isEmailVerified: true } : {}),
          ...(profile.phoneNumber && !existingUser.isPhoneVerified ? { isPhoneVerified: true } : {}),
          ...(profile.avatarUrl && !existingUser.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
          ...(candidatePhone && !existingUser.phone
            ? { phone: candidatePhone, countryCode: input.countryCode }
            : {}),
        },
        include: { driver: true },
      });

      const otpVerification =
        updatedUser.phone && !updatedUser.isPhoneVerified
          ? await issueOtpChallenge(updatedUser.phone, 'sms', 'signup', updatedUser.id)
          : undefined;

      const tokens = await createSessionTokens(
        updatedUser,
        updatedUser.driver?.captainCode ?? null,
        {
          deviceId: input.deviceId,
          deviceName: input.deviceName,
          platform: input.platform,
          ipAddress: reqMeta.ipAddress,
          userAgent: reqMeta.userAgent,
          rememberMe: true,
        }
      );

      return {
        isNewUser: false,
        provider: resolvedProvider,
        user: {
          id: updatedUser.id,
          fullName: updatedUser.fullName,
          email: updatedUser.email,
          phone: updatedUser.phone,
          role: updatedUser.role,
          authProvider: updatedUser.authProvider,
          isPhoneVerified: updatedUser.isPhoneVerified,
          isEmailVerified: updatedUser.isEmailVerified,
          avatarUrl: updatedUser.avatarUrl,
        },
        driver: updatedUser.driver
          ? {
              captainCode: updatedUser.driver.captainCode,
              applicationId: updatedUser.driver.applicationId,
              accountStatus: updatedUser.driver.accountStatus,
              availabilityStatus: updatedUser.driver.availabilityStatus,
            }
          : null,
        requiresPhoneVerification: !updatedUser.isPhoneVerified,
        ...(otpVerification ? { otpVerification } : {}),
        ...tokens,
      };
    }

    const candidatePhone = input.phone ?? profile.phoneNumber ?? null;
    const resolvedEmail =
      profile.email ??
      (candidatePhone ? `${profile.uid.toLowerCase()}@firebase.ultrarapido.local` : undefined);
    if (!resolvedEmail) {
      throw new BadRequestError(
        'Email or verified mobile number is required for Firebase sign-up.',
        undefined,
        'FIREBASE_IDENTITY_REQUIRED'
      );
    }

    if (input.dob && !validateMinimumAge18(input.dob)) {
      throw new BadRequestError('Driver applicant must be at least 18 years old.');
    }

    if (candidatePhone) {
      const phoneOwner = await authRepository.findUserByPhone(candidatePhone);
      if (phoneOwner) {
        throw new ConflictError('An account with this mobile number already exists.');
      }
    }

    const displayName = (input.fullName ?? profile.fullName)?.trim();
    const parts = displayName ? displayName.split(/\s+/) : [];
    const derivedFirstName = parts[0] || resolvedEmail.split('@')[0] || 'Captain';
    const derivedLastName = parts.length > 1 ? parts.slice(1).join(' ') : 'Captain';
    const derivedFullName = displayName || `${derivedFirstName} ${derivedLastName}`.trim();

    const created = await provisionCaptainOnboarding({
      fullName: derivedFullName,
      firstName: derivedFirstName,
      lastName: derivedLastName,
      email: resolvedEmail,
      countryCode: input.countryCode,
      phone: candidatePhone,
      passwordHash: null,
      authProvider: 'firebase',
      firebaseUid: profile.uid,
      isEmailVerified: Boolean(profile.email && profile.emailVerified),
      isPhoneVerified: Boolean(profile.phoneNumber),
      avatarUrl: profile.avatarUrl ?? null,
      dob: input.dob,
      city: input.city,
      profileCompletionPct: candidatePhone ? 45 : 35,
    });

    const otpVerification =
      created.user.phone && !created.user.isPhoneVerified
        ? await issueOtpChallenge(created.user.phone, 'sms', 'signup', created.user.id)
        : undefined;

    const tokens = await createSessionTokens(created.user, created.driver.captainCode, {
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      platform: input.platform,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      rememberMe: true,
    });

    return {
      isNewUser: true,
      provider: resolvedProvider,
      user: {
        id: created.user.id,
        fullName: created.user.fullName,
        email: created.user.email,
        phone: created.user.phone,
        role: created.user.role,
        authProvider: created.user.authProvider,
        isPhoneVerified: created.user.isPhoneVerified,
        isEmailVerified: created.user.isEmailVerified,
        avatarUrl: created.user.avatarUrl,
      },
      driver: {
        captainCode: created.driver.captainCode,
        applicationId: created.driver.applicationId,
        accountStatus: created.driver.accountStatus,
        availabilityStatus: created.driver.availabilityStatus,
      },
      requiresPhoneVerification: !created.user.isPhoneVerified,
      ...(otpVerification ? { otpVerification } : {}),
      ...tokens,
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

    const pendingChannels: Array<'sms' | 'email'> = [];
    if (!user.isPhoneVerified) pendingChannels.push('sms');
    if (!user.isEmailVerified) pendingChannels.push('email');
    if (pendingChannels.length > 0) {
      throw new AppError(
        403,
        'SIGNUP_OTP_VERIFICATION_REQUIRED',
        'Please complete mobile and email OTP verification before signing in.',
        {
          pendingChannels,
          isPhoneVerified: user.isPhoneVerified,
          isEmailVerified: user.isEmailVerified,
          phone: user.phone,
          email: user.email,
        }
      );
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
    const requestedSms = !target.includes('@');
    const channel: 'sms' | 'email' = requestedSms && user?.phone ? 'sms' : 'email';
    if (!user) {
      return {
        sent: true,
        channel,
        message: 'If an account matches this contact, a reset OTP has been sent.',
      };
    }

    const challengeTarget = channel === 'email' ? user.email : user.phone!;
    const challenge = await issueOtpChallenge(
      challengeTarget,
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
