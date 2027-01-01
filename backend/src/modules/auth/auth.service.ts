import type { Driver, User } from '@prisma/client';
import { SUPPORTED_SERVICES } from '../../config/catalog.js';
import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import { signAccessToken } from '../../middlewares/auth.js';
import type { AppRole } from '../../types/express.js';
import {
  generateFourDigitOtp,
  generateOpaqueToken,
  generatePrefixedId,
  hashPassword,
  sha256,
  verifyPassword,
} from '../../utils/crypto.js';
import { sendEmailOtp } from '../../utils/emailVerification.js';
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
import { type OAuthProvider, verifyOAuthIdToken } from '../../utils/oauth.js';
import {
  checkTwilioVerifySms,
  dispatchSmsOtp,
  getPhoneLookupCandidates,
  isTwilioProgrammableSmsConfigured,
  isTwilioVerifyConfigured,
  normalizeAuthIdentifier,
  startTwilioVerifySms,
  verifyMobileNumberExists,
} from '../../utils/phoneVerification.js';

export interface SessionMeta {
  deviceId?: string;
  deviceName?: string;
  platform?: string;
  ipAddress?: string;
  userAgent?: string;
}

function getAccessExpiresSeconds(): number {
  const match = /^(\d+)([mhds])$/.exec(env.JWT_ACCESS_EXPIRES_IN);
  if (!match) return 900;
  const val = Number(match[1]);
  const unit = match[2];
  if (unit === 'm') return val * 60;
  if (unit === 'h') return val * 3600;
  if (unit === 'd') return val * 86400;
  return val;
}

function normalizePurpose(purpose: string): 'signup' | 'login' | 'reset' {
  if (purpose === 'reset_password' || purpose === 'reset') return 'reset';
  if (purpose === 'login') return 'login';
  return 'signup';
}

function normalizePhoneCanonical(raw: string): string {
  const stripped = raw.trim().replace(/[\s-]/g, '');
  const indian = /^(\+?91)(\d{10})$/.exec(stripped);
  if (indian) return indian[2];
  return stripped.startsWith('+') ? stripped.slice(1) : stripped;
}

function serializeUser(user: User, effectiveRole?: AppRole) {
  return {
    id: user.id,
    fullName: user.fullName,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    countryCode: user.countryCode,
    phone: user.phone,
    role: effectiveRole ?? (user.role as AppRole),
    authProvider: user.authProvider,
    isPhoneVerified: user.isPhoneVerified,
    isEmailVerified: user.isEmailVerified,
    avatarUrl: user.avatarUrl,
    emergencyContactPhone: user.emergencyContactPhone,
    passwordConfigured: Boolean(user.passwordHash),
    rating: Number(user.ratingAvg),
    totalRides: user.totalRides,
    createdAtIso: user.createdAt.toISOString(),
  };
}

function serializeDriverSummary(driver: Driver | null) {
  if (!driver) return null;
  return {
    id: driver.id,
    userId: driver.userId,
    captainCode: driver.captainCode,
    dob: driver.dob,
    city: driver.city,
    accountStatus: driver.accountStatus,
    rejectionReason: driver.rejectionReason,
    availabilityStatus: driver.availabilityStatus,
    isOnline: driver.isOnline,
    activeZoneId: driver.activeZoneId,
    activeZoneName: driver.activeZoneName,
    profileCompletionPct: driver.profileCompletionPct,
    rating: Number(driver.ratingAvg),
    totalTrips: driver.totalTrips,
  };
}

function resolvePortalRole(user: User, requestedRole?: AppRole): AppRole {
  if (!requestedRole) {
    return user.role as AppRole;
  }
  if (requestedRole === 'admin') {
    if (user.role !== 'admin') {
      throw new ForbiddenError('Administrator privileges are required.', 'FORBIDDEN');
    }
    return 'admin';
  }
  if (requestedRole === 'captain' && user.role === 'admin') {
    return 'admin';
  }
  return requestedRole;
}

async function ensurePortalProvisioning(
  user: User,
  effectiveRole: AppRole,
  extras?: { dob?: string; city?: string }
): Promise<Driver | null> {
  if (effectiveRole === 'captain') {
    const driver = await ensureCaptainProfile(user, extras);
    if (driver.accountStatus === 'suspended') {
      throw new ForbiddenError(
        'Your Captain account has been suspended. Contact support.',
        'ACCOUNT_SUSPENDED'
      );
    }
    return driver;
  }
  if (effectiveRole === 'admin') {
    return getPrisma().driver.findUnique({ where: { userId: user.id } });
  }
  await ensureCustomerDefaults(user.id);
  return null;
}

async function createSessionAndTokens(
  user: User,
  driver: Driver | null,
  meta?: SessionMeta,
  sessionRole?: AppRole
) {
  const prisma = getPrisma();
  const effectiveRole: AppRole = sessionRole ?? (user.role as AppRole);
  const sessionId = generatePrefixedId('SES');
  const rawRefresh = generateOpaqueToken(32);
  const refreshTokenHash = sha256(rawRefresh);
  const refreshExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await prisma.userSession.create({
    data: {
      id: sessionId,
      userId: user.id,
      sessionRole: effectiveRole,
      refreshTokenHash,
      deviceId: meta?.deviceId ?? null,
      deviceName: meta?.deviceName ?? null,
      platform: meta?.platform ?? null,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      expiresAt: refreshExpires,
    },
  });

  const accessToken = signAccessToken({
    userId: user.id,
    role: effectiveRole,
    email: user.email ?? null,
    phone: user.phone ?? null,
    sessionId,
    captainCode:
      effectiveRole === 'captain' || effectiveRole === 'admin'
        ? driver?.captainCode ?? null
        : null,
  });

  return {
    sessionId,
    accessToken,
    refreshToken: rawRefresh,
    expiresIn: getAccessExpiresSeconds(),
  };
}

async function ensureCustomerDefaults(userId: string) {
  const prisma = getPrisma();
  await prisma.userSettings.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
  await prisma.wallet.upsert({
    where: { userId_accountScope: { userId, accountScope: 'customer' } },
    update: {},
    create: {
      id: generatePrefixedId('WLT'),
      userId,
      accountScope: 'customer',
      balanceInr: '0.00',
    },
  });
  const existingPms = await prisma.paymentMethod.count({ where: { userId } });
  if (existingPms === 0) {
    await prisma.paymentMethod.createMany({
      data: [
        {
          id: `pm-cash-${userId}`,
          userId,
          methodType: 'cash',
          label: 'Cash',
          subtitle: 'Pay after ride',
          isDefault: true,
        },
        {
          id: `pm-upi-${userId}`,
          userId,
          methodType: 'upi',
          label: 'UPI',
          subtitle: 'Instant UPI transfer',
          isDefault: false,
        },
        {
          id: `pm-wlt-${userId}`,
          userId,
          methodType: 'wallet',
          label: 'Rapido Wallet',
          subtitle: 'Instant wallet pay',
          isDefault: false,
        },
      ],
    });
  }
}

async function ensureCaptainProfile(
  user: User,
  extras?: { dob?: string; city?: string }
): Promise<Driver> {
  const prisma = getPrisma();
  const existing = await prisma.driver.findUnique({ where: { userId: user.id } });
  if (existing) {
    return existing;
  }

  const captainCode = `UR-CAP-${Math.floor(1000 + Math.random() * 9000)}`;
  const driver = await prisma.driver.create({
    data: {
      id: generatePrefixedId('DRV'),
      userId: user.id,
      captainCode,
      dob: extras?.dob ?? null,
      city: extras?.city ?? 'Hyderabad',
      accountStatus: 'pending_verification',
      availabilityStatus: 'offline',
      isOnline: false,
      profileCompletionPct: extras?.dob ? 45 : 35,
    },
  });

  await prisma.driverService.createMany({
    data: SUPPORTED_SERVICES.map((svc) => ({
      id: `dsvc-${driver.id}-${svc.code}`,
      driverId: driver.id,
      serviceCode: svc.code,
      label: svc.label,
      isEnabled: true,
    })),
  });

  await prisma.wallet.upsert({
    where: { userId_accountScope: { userId: user.id, accountScope: 'captain' } },
    update: {},
    create: {
      id: generatePrefixedId('WLT'),
      userId: user.id,
      accountScope: 'captain',
      balanceInr: '0.00',
    },
  });

  await prisma.userSettings.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
  });

  return driver;
}

async function findUserByIdentifier(identifier: string): Promise<User | null> {
  const prisma = getPrisma();
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) {
    return prisma.user.findFirst({
      where: { email: trimmed.toLowerCase() },
    });
  }
  const candidates = getPhoneLookupCandidates(trimmed);
  return prisma.user.findFirst({
    where: {
      OR: [
        { phone: trimmed },
        ...(candidates.length > 0 ? [{ phone: { in: candidates } }] : []),
      ],
    },
  });
}

function buildVerificationStatus(user: User, effectiveRole?: AppRole) {
  const role = effectiveRole ?? (user.role as AppRole);
  let signupCompleted = Boolean(user.isPhoneVerified || user.isEmailVerified);
  if (role === 'captain' && user.authProvider === 'password' && user.email) {
    signupCompleted = Boolean(user.isPhoneVerified && user.isEmailVerified);
  } else if (role === 'customer' && user.authProvider === 'password' && user.email) {
    signupCompleted = Boolean(user.isEmailVerified);
  }
  return {
    isPhoneVerified: user.isPhoneVerified,
    isEmailVerified: user.isEmailVerified,
    signupCompleted,
  };
}

export async function sendOtpChallenge(input: {
  target: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset' | 'reset_password';
  userId?: string;
  bypassCooldown?: boolean;
  requireExistingAccount?: boolean;
}) {
  const prisma = getPrisma();
  const purpose = normalizePurpose(input.purpose);
  const normalizedTarget =
    input.channel === 'email'
      ? input.target.trim().toLowerCase()
      : normalizePhoneCanonical(input.target);

  let resolvedUserId = input.userId ?? null;
  if (!resolvedUserId) {
    const matchedUser = await findUserByIdentifier(
      input.channel === 'email' ? normalizedTarget : input.target
    );
    resolvedUserId = matchedUser?.id ?? null;
  }

  if (input.channel === 'sms') {
    if (!resolvedUserId || purpose === 'signup') {
      await verifyMobileNumberExists(input.target);
    }
    if (
      env.NODE_ENV === 'production' &&
      !isTwilioVerifyConfigured() &&
      !isTwilioProgrammableSmsConfigured()
    ) {
      throw new AppError(
        503,
        'SMS_PROVIDER_NOT_CONFIGURED',
        'SMS OTP provider (Twilio Verify) is not configured in production.'
      );
    }
  }

  if (input.requireExistingAccount && !resolvedUserId) {
    throw new NotFoundError(
      'No Captain account found matching this phone number or email.',
      'ACCOUNT_NOT_FOUND'
    );
  }

  const latestActive = await prisma.otpVerification.findFirst({
    where: {
      target: normalizedTarget,
      channel: input.channel,
      purpose,
      status: 'pending',
    },
    orderBy: { createdAt: 'desc' },
  });

  const now = new Date();
  if (latestActive && !input.bypassCooldown) {
    const elapsedSeconds = (now.getTime() - latestActive.createdAt.getTime()) / 1000;
    if (elapsedSeconds < env.OTP_RESEND_COOLDOWN_SECONDS) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds)
      );
      throw new TooManyRequestsError(
        `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
        { retryAfterSeconds },
        'OTP_COOLDOWN'
      );
    }
    if (latestActive.resendCount >= env.OTP_MAX_RESENDS) {
      throw new TooManyRequestsError(
        'Maximum OTP resend limit reached. Please try again later.',
        { maxResends: env.OTP_MAX_RESENDS },
        'OTP_RESEND_LIMIT'
      );
    }
  }

  await prisma.otpVerification.updateMany({
    where: {
      target: normalizedTarget,
      channel: input.channel,
      purpose,
      status: 'pending',
    },
    data: { status: 'invalidated' },
  });

  const code = generateFourDigitOtp();
  const expiresAt = new Date(now.getTime() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  let deliveryProvider = 'dev-local';
  let delivered = false;
  let codeLength = 4;
  let previewUrl: string | undefined;
  if (input.channel === 'email') {
    const emailRes = await sendEmailOtp(normalizedTarget, code);
    deliveryProvider = emailRes.provider;
    delivered = emailRes.sent;
    previewUrl = emailRes.previewUrl;
  } else if (isTwilioVerifyConfigured()) {
    const tw = await startTwilioVerifySms(input.target);
    deliveryProvider = tw.provider;
    delivered = tw.delivered;
    codeLength = tw.codeLength;
  } else {
    const smsRes = await dispatchSmsOtp(input.target, code);
    deliveryProvider = smsRes.provider;
    delivered = smsRes.delivered;
  }

  const nextResendCount = latestActive ? latestActive.resendCount + 1 : 0;

  await prisma.otpVerification.create({
    data: {
      id: generatePrefixedId('OTP'),
      userId: resolvedUserId,
      target: normalizedTarget,
      channel: input.channel,
      purpose,
      codeHash: sha256(code),
      resendCount: nextResendCount,
      maxAttempts: env.OTP_MAX_ATTEMPTS,
      status: 'pending',
      expiresAt,
    },
  });

  const exposeDevCode =
    env.NODE_ENV !== 'production' && deliveryProvider === 'dev-local';

  return {
    sent: true,
    channel: input.channel,
    target: normalizedTarget,
    purpose,
    provider: deliveryProvider,
    deliveryProvider,
    delivered,
    codeLength,
    expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60,
    ...(previewUrl ? { previewUrl } : {}),
    ...(exposeDevCode ? { devOtpCode: code } : {}),
  };
}

export async function verifyOtpChallenge(input: {
  target: string;
  code: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset' | 'reset_password';
  role?: AppRole;
  sessionMeta?: SessionMeta;
}) {
  const prisma = getPrisma();
  const purpose = normalizePurpose(input.purpose);
  const normalizedTarget =
    input.channel === 'email'
      ? input.target.trim().toLowerCase()
      : normalizePhoneCanonical(input.target);

  const challenge = await prisma.otpVerification.findFirst({
    where: {
      target: normalizedTarget,
      channel: input.channel,
      purpose,
      status: { not: 'invalidated' },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!challenge) {
    throw new NotFoundError('No active OTP challenge found for this target.', 'OTP_NOT_FOUND');
  }

  if (challenge.status === 'verified') {
    throw new ConflictError(
      'This OTP challenge has already been verified. Request a new OTP.',
      undefined,
      'OTP_ALREADY_USED'
    );
  }

  if (challenge.status === 'locked' || challenge.attempts >= challenge.maxAttempts) {
    throw new TooManyRequestsError(
      'Maximum OTP verification attempts exceeded. Request a new OTP.',
      undefined,
      'OTP_LOCKED'
    );
  }

  const now = new Date();
  if (challenge.status === 'expired' || challenge.expiresAt.getTime() <= now.getTime()) {
    await prisma.otpVerification.update({
      where: { id: challenge.id },
      data: { status: 'expired' },
    });
    throw new GoneError('OTP code has expired. Please request a new code.', undefined, 'OTP_EXPIRED');
  }

  let matched = false;
  if (input.channel === 'sms' && isTwilioVerifyConfigured()) {
    const check = await checkTwilioVerifySms(input.target, input.code);
    matched = check.approved;
  } else {
    matched = sha256(input.code.trim()) === challenge.codeHash;
  }

  if (!matched) {
    const nextAttempts = challenge.attempts + 1;
    const isNowLocked = nextAttempts >= challenge.maxAttempts;
    const remaining = Math.max(0, challenge.maxAttempts - nextAttempts);
    await prisma.otpVerification.update({
      where: { id: challenge.id },
      data: {
        attempts: nextAttempts,
        status: isNowLocked ? 'locked' : challenge.status,
      },
    });
    throw new BadRequestError(
      isNowLocked
        ? 'Too many incorrect attempts. Please request a new OTP.'
        : 'Incorrect OTP code. Please check and try again.',
      { remainingAttempts: remaining, attemptsRemaining: remaining },
      isNowLocked ? 'OTP_LOCKED' : 'INVALID_OTP'
    );
  }

  const user =
    (challenge.userId
      ? await prisma.user.findUnique({ where: { id: challenge.userId } })
      : null) ??
    (await findUserByIdentifier(input.channel === 'email' ? normalizedTarget : input.target));

  let updatedUser = user;
  await prisma.$transaction(async (tx) => {
    await tx.otpVerification.update({
      where: { id: challenge.id },
      data: { status: 'verified', verifiedAt: now },
    });
    if (user) {
      updatedUser = await tx.user.update({
        where: { id: user.id },
        data:
          input.channel === 'email'
            ? { isEmailVerified: true }
            : { isPhoneVerified: true },
      });
    }
  });

  if (!updatedUser) {
    return {
      verified: true,
      channel: input.channel,
      target: normalizedTarget,
      purpose,
    };
  }

  const effectiveRole = resolvePortalRole(updatedUser, input.role);
  const driver =
    purpose === 'login'
      ? await ensurePortalProvisioning(updatedUser, effectiveRole)
      : await prisma.driver.findUnique({ where: { userId: updatedUser.id } });

  const session = await createSessionAndTokens(
    updatedUser,
    driver,
    input.sessionMeta,
    effectiveRole
  );

  return {
    verified: true,
    channel: input.channel,
    target: normalizedTarget,
    purpose,
    verificationStatus: buildVerificationStatus(updatedUser, effectiveRole),
    user: serializeUser(updatedUser, effectiveRole),
    ...(driver ? { driver: serializeDriverSummary(driver) } : {}),
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function verifySignupOtps(input: {
  phone?: string;
  phoneOtp?: string;
  phoneCode?: string;
  email?: string;
  emailOtp?: string;
  emailCode?: string;
  target?: string;
  code?: string;
  channel?: 'sms' | 'email';
  role?: AppRole;
  sessionMeta?: SessionMeta;
}) {
  if (input.target && input.code) {
    const channel = input.channel ?? (input.target.includes('@') ? 'email' : 'sms');
    return verifyOtpChallenge({
      target: input.target,
      code: input.code,
      channel,
      purpose: 'signup',
      role: input.role,
      sessionMeta: input.sessionMeta,
    });
  }

  const pCode = input.phoneOtp ?? input.phoneCode;
  const eCode = input.emailOtp ?? input.emailCode;
  let lastResult: Awaited<ReturnType<typeof verifyOtpChallenge>> | null = null;
  if (input.phone && pCode) {
    lastResult = await verifyOtpChallenge({
      target: input.phone,
      code: pCode,
      channel: 'sms',
      purpose: 'signup',
      role: input.role,
      sessionMeta: input.sessionMeta,
    });
  }
  if (input.email && eCode) {
    lastResult = await verifyOtpChallenge({
      target: input.email,
      code: eCode,
      channel: 'email',
      purpose: 'signup',
      role: input.role,
      sessionMeta: input.sessionMeta,
    });
  }
  if (!lastResult) {
    throw new BadRequestError('Provide phone + phoneOtp/phoneCode or email + emailOtp/emailCode.');
  }
  return lastResult;
}

export async function getOtpVerificationStatus(input: {
  target: string;
  channel?: 'sms' | 'email';
  purpose?: 'signup' | 'login' | 'reset' | 'reset_password';
}) {
  const prisma = getPrisma();
  const inferredChannel = input.channel ?? (input.target.includes('@') ? 'email' : 'sms');
  const normalizedTarget =
    inferredChannel === 'email'
      ? input.target.trim().toLowerCase()
      : normalizePhoneCanonical(input.target);
  const purpose = input.purpose ? normalizePurpose(input.purpose) : undefined;

  const user = await findUserByIdentifier(input.target);
  const latest = await prisma.otpVerification.findFirst({
    where: {
      target: normalizedTarget,
      channel: inferredChannel,
      ...(purpose ? { purpose } : {}),
      status: { not: 'invalidated' },
    },
    orderBy: { createdAt: 'desc' },
  });

  const nowMs = Date.now();
  const expired = Boolean(
    latest && (latest.status === 'expired' || latest.expiresAt.getTime() <= nowMs)
  );
  const hasActiveChallenge = Boolean(latest && latest.status === 'pending' && !expired);
  const cooldownMs = env.OTP_RESEND_COOLDOWN_SECONDS * 1000;
  const elapsedMs = latest ? nowMs - latest.createdAt.getTime() : cooldownMs;
  const resendAvailableInSeconds =
    hasActiveChallenge && elapsedMs < cooldownMs
      ? Math.ceil((cooldownMs - elapsedMs) / 1000)
      : 0;

  return {
    target: normalizedTarget,
    channel: inferredChannel,
    hasActiveChallenge,
    expired,
    resendAvailableInSeconds,
    status: latest?.status ?? 'none',
    verified:
      inferredChannel === 'email'
        ? Boolean(user?.isEmailVerified)
        : Boolean(user?.isPhoneVerified),
    codeLength: inferredChannel === 'sms' && isTwilioVerifyConfigured() ? 6 : 4,
    attemptsRemaining: latest ? Math.max(0, latest.maxAttempts - latest.attempts) : 0,
    verificationStatus: user ? buildVerificationStatus(user) : null,
    expiresAtIso: latest?.expiresAt.toISOString() ?? null,
  };
}

export async function registerUser(input: {
  fullName: string;
  email?: string;
  phone: string;
  password?: string;
  role: 'customer' | 'captain';
}) {
  const prisma = getPrisma();
  const cleanPhone = normalizePhoneCanonical(input.phone);
  await verifyMobileNumberExists(input.phone);

  const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;
  const phoneCandidates = getPhoneLookupCandidates(cleanPhone);

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { phone: { in: phoneCandidates } },
        ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
      ],
    },
  });
  if (existing) {
    throw new ConflictError(
      'An account with this phone number or email already exists.',
      undefined,
      'DUPLICATE_ACCOUNT'
    );
  }

  const userId = generatePrefixedId(input.role === 'captain' ? 'CAP' : 'USR');
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  const rawSignupToken = generateOpaqueToken(24);
  const nameParts = input.fullName.trim().split(/\s+/);

  const user = await prisma.user.create({
    data: {
      id: userId,
      fullName: input.fullName.trim(),
      firstName: nameParts[0] ?? input.fullName.trim(),
      lastName: nameParts.slice(1).join(' ') || null,
      email: normalizedEmail,
      countryCode: '+91',
      phone: cleanPhone,
      passwordHash,
      signupTokenHash: sha256(rawSignupToken),
      signupTokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
      authProvider: 'password',
      role: input.role,
      isPhoneVerified: !normalizedEmail && input.role === 'customer',
      isEmailVerified: false,
    },
  });

  const driver =
    input.role === 'captain' ? await ensureCaptainProfile(user) : null;
  if (input.role !== 'captain') {
    await ensureCustomerDefaults(user.id);
  }

  if (normalizedEmail) {
    const emailChallenge = await sendOtpChallenge({
      target: normalizedEmail,
      channel: 'email',
      purpose: 'signup',
      userId: user.id,
      bypassCooldown: true,
    });
    return {
      user: serializeUser(user, input.role),
      signupToken: rawSignupToken,
      signupOtpRequired: true,
      verification: {
        method: 'email',
        phone: user.phone,
        email: emailChallenge,
        phoneVerified: false,
        emailVerified: false,
        signupCompleted: false,
        ...(emailChallenge.devOtpCode ? { devOtpCode: emailChallenge.devOtpCode } : {}),
      },
    };
  }

  const session = await createSessionAndTokens(user, driver, undefined, input.role);
  return {
    user: serializeUser(user, input.role),
    signupToken: rawSignupToken,
    signupOtpRequired: false,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function updateSignupEmail(signupToken: string, email: string) {
  const prisma = getPrisma();
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      signupTokenHash: sha256(signupToken),
      signupTokenExpiresAt: { gt: new Date() },
    },
  });
  if (!user) {
    throw new UnauthorizedError('Signup token is invalid or expired.');
  }

  const emailTaken = await prisma.user.findFirst({
    where: { email: normalizedEmail, id: { not: user.id } },
  });
  if (emailTaken) {
    throw new ConflictError('This email address is already registered to another account.');
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { email: normalizedEmail, isEmailVerified: false },
  });

  const emailOtp = await sendOtpChallenge({
    target: normalizedEmail,
    channel: 'email',
    purpose: 'signup',
    userId: updated.id,
    bypassCooldown: true,
  });

  return {
    updated: true,
    user: serializeUser(updated),
    email: emailOtp,
  };
}

export async function loginUser(input: {
  identifier?: string;
  phone?: string;
  password?: string;
  role: 'customer' | 'captain';
  sessionMeta?: SessionMeta;
}) {
  const prisma = getPrisma();
  const rawIdentifier = (input.identifier ?? input.phone ?? '').trim();
  if (!rawIdentifier) {
    throw new BadRequestError('Phone number or email identifier is required.');
  }

  const isEmailLogin = rawIdentifier.includes('@');
  const user = await findUserByIdentifier(rawIdentifier);
  if (!user) {
    if (!input.password && !isEmailLogin) {
      throw new NotFoundError(
        'No account found with this mobile number. Please sign up first.',
        'ACCOUNT_NOT_FOUND'
      );
    }
    throw new UnauthorizedError('Invalid credentials.', 'INVALID_CREDENTIALS');
  }

  if (user.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your account has been suspended. Contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  const effectiveRole = resolvePortalRole(user, input.role);
  const existingDriver =
    effectiveRole === 'captain' || effectiveRole === 'admin'
      ? await prisma.driver.findUnique({ where: { userId: user.id } })
      : null;
  if (existingDriver?.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your Captain account has been suspended. Contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  if (!isEmailLogin && !input.password && user.email) {
    if (!user.isEmailVerified) {
      throw new ForbiddenError(
        'Please complete email OTP verification before logging in.',
        'SIGNUP_EMAIL_VERIFICATION_REQUIRED'
      );
    }
  }

  if (user.email && !user.isEmailVerified && user.authProvider === 'password') {
    if (isEmailLogin) {
      throw new ForbiddenError(
        'Please verify your email address via OTP before logging in.',
        'EMAIL_NOT_VERIFIED'
      );
    }
    throw new ForbiddenError(
      'Please complete signup email OTP verification before logging in.',
      'SIGNUP_EMAIL_VERIFICATION_REQUIRED'
    );
  }

  if (!user.email && !user.isPhoneVerified && user.authProvider === 'password') {
    throw new ForbiddenError(
      'Please verify your mobile number OTP before logging in.',
      'SIGNUP_OTP_VERIFICATION_REQUIRED'
    );
  }

  if (!input.password) {
    if (isEmailLogin) {
      throw new BadRequestError(
        'Password is required for email login.',
        undefined,
        'PASSWORD_REQUIRED'
      );
    }
    if (!user.phone) {
      throw new BadRequestError('No mobile number linked to this account.');
    }
    const smsLoginChallenge = await sendOtpChallenge({
      target: user.phone,
      channel: 'sms',
      purpose: 'login',
      userId: user.id,
    });
    return {
      otpRequired: true,
      user: serializeUser(user, effectiveRole),
      verification: smsLoginChallenge,
    };
  } else {
    if (!user.passwordHash) {
      throw new UnauthorizedError(
        'No password set for this account. Sign in with OTP or social login.',
        'PASSWORD_NOT_SET'
      );
    }
    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid credentials.', 'INVALID_CREDENTIALS');
    }
  }

  const driver = await ensurePortalProvisioning(user, effectiveRole);

  const session = await createSessionAndTokens(user, driver, input.sessionMeta, effectiveRole);
  const driverSummary = serializeDriverSummary(driver);
  return {
    user: serializeUser(user, effectiveRole),
    ...(driverSummary ? { driver: driverSummary, riderProfile: driverSummary } : {}),
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function registerDriver(input: {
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
}) {
  const prisma = getPrisma();
  const cleanPhone = normalizePhoneCanonical(input.phone);
  await verifyMobileNumberExists(input.phone);
  const normalizedEmail = input.email.trim().toLowerCase();

  const phoneCandidates = getPhoneLookupCandidates(cleanPhone);
  const existingMatches = await prisma.user.findMany({
    where: {
      OR: [
        { email: normalizedEmail },
        { phone: { in: phoneCandidates } },
      ],
    },
  });
  if (existingMatches.length > 1) {
    throw new ConflictError(
      'This email and phone number belong to two different accounts.',
      undefined,
      'DUPLICATE_ACCOUNT'
    );
  }

  const existing = existingMatches[0] ?? null;
  if (existing) {
    const existingDriver = await prisma.driver.findUnique({
      where: { userId: existing.id },
    });
    if (
      existingDriver &&
      !(existingDriver.accountStatus === 'pending_verification' && !existingDriver.dob)
    ) {
      throw new ConflictError(
        'A Captain profile with this phone or email already exists.',
        undefined,
        'DUPLICATE_ACCOUNT'
      );
    }

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const [verifiedSms, verifiedEmail] = await Promise.all([
      prisma.otpVerification.findFirst({
        where: {
          target: cleanPhone,
          channel: 'sms',
          status: 'verified',
          verifiedAt: { gte: oneHourAgo },
        },
      }),
      prisma.otpVerification.findFirst({
        where: {
          target: normalizedEmail,
          channel: 'email',
          status: 'verified',
          verifiedAt: { gte: oneHourAgo },
        },
      }),
    ]);
    const passwordMatches = Boolean(
      existing.passwordHash &&
        input.password &&
        (await verifyPassword(input.password, existing.passwordHash))
    );
    const ownsEmail =
      Boolean(verifiedEmail) || (existing.email === normalizedEmail && passwordMatches);
    const ownsPhone =
      Boolean(verifiedSms) || (existing.phone === cleanPhone && passwordMatches);

    if (!ownsEmail || !ownsPhone) {
      throw new ConflictError(
        'A Customer account with this phone or email already exists. Verify OTP for both phone and email, or sign in with your existing credentials.',
        undefined,
        'DUPLICATE_ACCOUNT'
      );
    }

    const passwordHashToSet =
      !existing.passwordHash && input.password
        ? await hashPassword(input.password)
        : undefined;
    const upgradedUser = await prisma.user.update({
      where: { id: existing.id },
      data: {
        email: existing.email ?? normalizedEmail,
        phone: existing.phone ?? cleanPhone,
        isEmailVerified: existing.isEmailVerified || Boolean(verifiedEmail),
        isPhoneVerified: existing.isPhoneVerified || Boolean(verifiedSms),
        ...(passwordHashToSet ? { passwordHash: passwordHashToSet } : {}),
      },
    });

    let driver = await ensureCaptainProfile(upgradedUser, {
      dob: input.dob,
      city: input.city,
    });
    if (!driver.dob && input.dob) {
      driver = await prisma.driver.update({
        where: { id: driver.id },
        data: {
          dob: input.dob,
          ...(input.city ? { city: input.city } : {}),
          profileCompletionPct: Math.max(driver.profileCompletionPct, 45),
        },
      });
    }
    const session = await createSessionAndTokens(
      upgradedUser,
      driver,
      {
        deviceId: input.deviceId,
        deviceName: input.deviceName,
        platform: input.platform,
      },
      'captain'
    );

    return {
      isNewUser: false,
      signupOtpRequired: false,
      user: serializeUser(upgradedUser, 'captain'),
      driver: serializeDriverSummary(driver),
      verification: {
        phoneVerified: upgradedUser.isPhoneVerified,
        emailVerified: upgradedUser.isEmailVerified,
      },
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      expiresIn: session.expiresIn,
    };
  }

  const passwordHash = input.password ? await hashPassword(input.password) : null;
  const userId = generatePrefixedId('CAP');

  const user = await prisma.user.create({
    data: {
      id: userId,
      fullName: `${input.firstName.trim()} ${input.lastName.trim()}`.trim(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizedEmail,
      countryCode: input.countryCode || '+91',
      phone: cleanPhone,
      passwordHash,
      authProvider: 'password',
      role: 'captain',
      isPhoneVerified: false,
      isEmailVerified: false,
    },
  });

  const driver = await ensureCaptainProfile(user, {
    dob: input.dob,
    city: input.city,
  });

  const [smsOtp, emailOtp] = await Promise.all([
    sendOtpChallenge({
      target: cleanPhone,
      channel: 'sms',
      purpose: 'signup',
      userId: user.id,
      bypassCooldown: true,
    }),
    sendOtpChallenge({
      target: normalizedEmail,
      channel: 'email',
      purpose: 'signup',
      userId: user.id,
      bypassCooldown: true,
    }),
  ]);

  const session = await createSessionAndTokens(
    user,
    driver,
    {
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      platform: input.platform,
    },
    'captain'
  );

  return {
    isNewUser: true,
    signupOtpRequired: true,
    user: serializeUser(user, 'captain'),
    driver: serializeDriverSummary(driver),
    otpVerifications: {
      sms: smsOtp,
      email: emailOtp,
    },
    verification: {
      sms: smsOtp,
      email: emailOtp,
      phoneVerified: false,
      emailVerified: false,
    },
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function loginDriver(input: {
  identifier?: string;
  phone?: string;
  password?: string;
  otp?: string;
  role?: 'captain' | 'admin';
  deviceId?: string;
  deviceName?: string;
  platform?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const prisma = getPrisma();
  const rawIdentifier = (input.identifier ?? input.phone ?? '').trim();
  if (!rawIdentifier) {
    throw new BadRequestError('Phone number or email identifier is required.');
  }

  const user = await findUserByIdentifier(rawIdentifier);
  if (!user) {
    throw new UnauthorizedError('Invalid Captain credentials.', 'INVALID_CREDENTIALS');
  }

  if (user.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your account has been suspended. Contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  const effectiveRole = resolvePortalRole(user, input.role ?? 'captain');

  const existingDriver =
    effectiveRole === 'captain' || effectiveRole === 'admin'
      ? await prisma.driver.findUnique({ where: { userId: user.id } })
      : null;

  if (existingDriver?.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your Captain account has been suspended. Contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  if (input.otp) {
    if (
      (user.role === 'captain' || user.role === 'customer') &&
      user.authProvider === 'password' &&
      !user.isPhoneVerified &&
      !user.isEmailVerified
    ) {
      throw new ForbiddenError(
        'Please verify your mobile or email signup OTP before logging in.',
        'SIGNUP_OTP_VERIFICATION_REQUIRED'
      );
    }
    if (!user.phone) {
      throw new BadRequestError('No phone number linked to this account.');
    }
    return verifyOtpChallenge({
      target: user.phone,
      code: input.otp,
      channel: 'sms',
      purpose: 'login',
      role: effectiveRole,
      sessionMeta: input,
    });
  }

  if (!user.passwordHash) {
    throw new UnauthorizedError(
      'No password is set on this account. Use Forgot Password or OTP sign-in.',
      'PASSWORD_NOT_SET'
    );
  }

  if (
    user.role === 'captain' &&
    user.authProvider === 'password' &&
    (!user.isPhoneVerified || (Boolean(user.email) && !user.isEmailVerified))
  ) {
    const pendingChannels = [
      !user.isPhoneVerified ? 'sms' : null,
      user.email && !user.isEmailVerified ? 'email' : null,
    ].filter((c): c is string => Boolean(c));
    throw new ForbiddenError(
      'Please verify your mobile and email signup OTPs before logging in.',
      'SIGNUP_OTP_VERIFICATION_REQUIRED',
      { pendingChannels }
    );
  }

  if (
    user.role === 'customer' &&
    user.authProvider === 'password' &&
    ((Boolean(user.email) && !user.isEmailVerified) ||
      (!user.email && !user.isPhoneVerified))
  ) {
    const pendingChannels = [
      !user.email && !user.isPhoneVerified ? 'sms' : null,
      user.email && !user.isEmailVerified ? 'email' : null,
    ].filter((c): c is string => Boolean(c));
    throw new ForbiddenError(
      'Please complete your signup OTP verification before logging in.',
      'SIGNUP_OTP_VERIFICATION_REQUIRED',
      { pendingChannels }
    );
  }

  if (!input.password) {
    throw new BadRequestError('Password or OTP is required to sign in.');
  }
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    throw new UnauthorizedError('Invalid password.', 'INVALID_CREDENTIALS');
  }

  const driver = await ensurePortalProvisioning(user, effectiveRole);

  const session = await createSessionAndTokens(user, driver, input, effectiveRole);
  return {
    user: serializeUser(user, effectiveRole),
    driver: serializeDriverSummary(driver),
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function requestPasswordReset(target: string, preferredChannel?: 'sms' | 'email') {
  const user = await findUserByIdentifier(target);
  if (!user) {
    const channel: 'sms' | 'email' = preferredChannel ?? (target.includes('@') ? 'email' : 'sms');
    const twilioActive = channel === 'sms' && isTwilioVerifyConfigured();
    return {
      sent: true,
      channel,
      target: channel === 'email' ? target.trim().toLowerCase() : normalizePhoneCanonical(target),
      purpose: 'reset',
      provider: twilioActive ? 'twilio-verify' : 'dev-local',
      delivered: twilioActive,
      codeLength: twilioActive ? 6 : 4,
      expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60,
    };
  }
  const channel: 'sms' | 'email' =
    preferredChannel ?? (target.includes('@') || (!user.phone && user.email) ? 'email' : 'sms');
  const resolvedTarget = channel === 'email' ? user.email! : user.phone!;
  if (!resolvedTarget) {
    throw new BadRequestError(`No ${channel} target available on this account.`);
  }
  return sendOtpChallenge({
    target: resolvedTarget,
    channel,
    purpose: 'reset',
    userId: user.id,
    bypassCooldown: true,
  });
}

export async function confirmPasswordReset(input: {
  target: string;
  code: string;
  newPassword: string;
  channel?: 'sms' | 'email';
}) {
  const prisma = getPrisma();
  const channel = input.channel ?? (input.target.includes('@') ? 'email' : 'sms');
  await verifyOtpChallenge({
    target: input.target,
    code: input.code,
    channel,
    purpose: 'reset',
  });

  const user = await findUserByIdentifier(input.target);
  if (!user) {
    throw new NotFoundError('Account not found.');
  }

  const newHash = await hashPassword(input.newPassword);
  const activeSessions = await prisma.userSession.findMany({
    where: { userId: user.id, revokedAt: null },
    select: { id: true },
  });

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    }),
    ...activeSessions.map((s) =>
      prisma.userSession.update({
        where: { id: s.id },
        data: { refreshTokenHash: sha256(`revoked:${s.id}:${generateOpaqueToken(16)}`) },
      })
    ),
  ]);

  return { reset: true, message: 'Password updated successfully.' };
}

export async function changePassword(
  userId: string,
  input: { currentPassword?: string; newPassword: string }
) {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new NotFoundError('User not found.');
  }

  if (user.passwordHash) {
    if (!input.currentPassword) {
      throw new BadRequestError('Current password is required.');
    }
    const ok = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedError('Current password is incorrect.');
    }
  }

  const nextHash = await hashPassword(input.newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: nextHash },
  });
  return { changed: true };
}

export async function oauthSignInOrSignUp(
  provider: OAuthProvider,
  input: {
    idToken: string;
    email?: string;
    fullName?: string;
    firstName?: string;
    lastName?: string;
    avatarUrl?: string;
    phone?: string;
    dob?: string;
    city?: string;
    role?: AppRole;
    deviceId?: string;
    deviceName?: string;
    platform?: string;
  }
) {
  const prisma = getPrisma();
  const verified = await verifyOAuthIdToken({
    provider,
    idToken: input.idToken,
    emailHint: input.email,
    fullNameHint:
      input.fullName ??
      ([input.firstName, input.lastName].filter(Boolean).join(' ') || undefined),
  });

  const targetRole: AppRole = input.role ?? 'customer';
  const providerIdField = provider === 'google' ? 'googleId' : 'appleId';
  const normalizedEmail = verified.email?.trim().toLowerCase() ?? input.email?.trim().toLowerCase();
  const cleanPhone = input.phone ? normalizePhoneCanonical(input.phone) : undefined;

  let user = await prisma.user.findFirst({
    where: {
      OR: [
        { [providerIdField]: verified.providerUserId },
        ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
        ...(cleanPhone ? [{ phone: { in: getPhoneLookupCandidates(cleanPhone) } }] : []),
      ],
    },
  });

  let isNewUser = false;
  if (user) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(provider === 'google'
          ? { googleId: user.googleId ?? verified.providerUserId }
          : { appleId: user.appleId ?? verified.providerUserId }),
        isEmailVerified: user.isEmailVerified || verified.emailVerified,
        avatarUrl: user.avatarUrl ?? input.avatarUrl ?? verified.avatarUrl ?? null,
      },
    });
  } else {
    isNewUser = true;
    const derivedName =
      verified.fullName ||
      input.fullName ||
      [input.firstName, input.lastName].filter(Boolean).join(' ') ||
      (normalizedEmail ? normalizedEmail.split('@')[0] : 'Ultra Rapido User');
    const parts = derivedName.trim().split(/\s+/);

    user = await prisma.user.create({
      data: {
        id: generatePrefixedId(targetRole === 'captain' ? 'CAP' : 'USR'),
        fullName: derivedName,
        firstName: verified.firstName ?? input.firstName ?? parts[0] ?? derivedName,
        lastName: verified.lastName ?? input.lastName ?? (parts.slice(1).join(' ') || null),
        email: normalizedEmail ?? null,
        phone: cleanPhone ?? null,
        authProvider: provider,
        ...(provider === 'google'
          ? { googleId: verified.providerUserId }
          : { appleId: verified.providerUserId }),
        role: targetRole,
        isEmailVerified: Boolean(normalizedEmail && verified.emailVerified),
        isPhoneVerified: false,
        avatarUrl: input.avatarUrl ?? verified.avatarUrl ?? null,
      },
    });
  }

  const effectiveRole = resolvePortalRole(user, input.role ?? targetRole);
  const driver = await ensurePortalProvisioning(user, effectiveRole, {
    dob: input.dob,
    city: input.city,
  });
  let otpVerification = null;
  if (effectiveRole === 'captain' && isNewUser && cleanPhone && !user.isPhoneVerified) {
    otpVerification = await sendOtpChallenge({
      target: cleanPhone,
      channel: 'sms',
      purpose: 'signup',
      userId: user.id,
      bypassCooldown: true,
    });
  }

  const session = await createSessionAndTokens(user, driver, input, effectiveRole);
  return {
    isNewUser,
    provider,
    user: serializeUser(user, effectiveRole),
    ...(driver ? { driver: serializeDriverSummary(driver) } : {}),
    ...(otpVerification ? { otpVerification } : {}),
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function firebaseOAuthSignIn(input: {
  firebaseIdToken: string;
  phone?: string;
  email?: string;
  fullName?: string;
  dob?: string;
  city?: string;
  role?: AppRole;
  deviceId?: string;
  deviceName?: string;
  platform?: string;
}) {
  const prisma = getPrisma();
  const profile = await verifyFirebaseIdToken(input.firebaseIdToken, {
    phoneHint: input.phone,
    emailHint: input.email,
    fullNameHint: input.fullName,
  });

  const targetRole: AppRole = input.role ?? 'customer';
  const normalizedEmail = profile.email?.trim().toLowerCase() ?? null;
  const cleanPhone = profile.phoneNumber ? normalizePhoneCanonical(profile.phoneNumber) : null;

  let user = await prisma.user.findFirst({
    where: {
      OR: [
        { firebaseUid: profile.uid },
        ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
        ...(cleanPhone ? [{ phone: { in: getPhoneLookupCandidates(cleanPhone) } }] : []),
      ],
    },
  });

  let isNewUser = false;
  if (user) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        firebaseUid: user.firebaseUid ?? profile.uid,
        isEmailVerified: user.isEmailVerified || profile.emailVerified,
        isPhoneVerified: user.isPhoneVerified || Boolean(cleanPhone),
        avatarUrl: user.avatarUrl ?? profile.avatarUrl ?? null,
      },
    });
  } else {
    isNewUser = true;
    const derivedName =
      profile.fullName ||
      input.fullName ||
      (normalizedEmail ? normalizedEmail.split('@')[0] : 'Ultra Rapido User');
    const parts = derivedName.trim().split(/\s+/);
    user = await prisma.user.create({
      data: {
        id: generatePrefixedId(targetRole === 'captain' ? 'CAP' : 'USR'),
        fullName: derivedName,
        firstName: parts[0] ?? derivedName,
        lastName: parts.slice(1).join(' ') || null,
        email: normalizedEmail,
        phone: cleanPhone,
        authProvider: 'firebase',
        firebaseUid: profile.uid,
        role: targetRole,
        isEmailVerified: Boolean(normalizedEmail && profile.emailVerified),
        isPhoneVerified: Boolean(cleanPhone),
        avatarUrl: profile.avatarUrl ?? null,
      },
    });
  }

  const effectiveRole = resolvePortalRole(user, input.role ?? targetRole);
  const driver = await ensurePortalProvisioning(user, effectiveRole, {
    dob: input.dob,
    city: input.city,
  });

  const session = await createSessionAndTokens(user, driver, input, effectiveRole);
  return {
    isNewUser,
    provider: 'firebase',
    signInProvider: profile.signInProvider ?? 'firebase',
    user: serializeUser(user, effectiveRole),
    ...(driver ? { driver: serializeDriverSummary(driver) } : {}),
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function verifyFirebasePhoneOtp(input: {
  firebaseIdToken: string;
  phone?: string;
  email?: string;
  purpose?: string;
  role?: AppRole;
}) {
  const prisma = getPrisma();
  const profile = await verifyFirebaseIdToken(input.firebaseIdToken, {
    phoneHint: input.phone,
    emailHint: input.email,
  });

  if (!profile.phoneNumber) {
    throw new BadRequestError(
      'Firebase ID token does not contain a verified phone number.',
      undefined,
      'FIREBASE_PHONE_MISSING'
    );
  }

  const tokenPhone = normalizePhoneCanonical(profile.phoneNumber);
  if (input.phone && normalizePhoneCanonical(input.phone) !== tokenPhone) {
    throw new BadRequestError(
      'Firebase verified phone number does not match the submitted phone number.',
      undefined,
      'FIREBASE_PHONE_MISMATCH'
    );
  }

  const phoneCandidates = getPhoneLookupCandidates(profile.phoneNumber);
  const targetRole = input.role ?? 'customer';

  let user = await prisma.user.findFirst({
    where: {
      OR: [
        { firebaseUid: profile.uid },
        { phone: { in: phoneCandidates } },
        ...(input.email ? [{ email: input.email.trim().toLowerCase() }] : []),
      ],
    },
  });

  const isNewFirebaseUser = !user;
  if (!user) {
    user = await prisma.user.create({
      data: {
        id: generatePrefixedId(targetRole === 'captain' ? 'CAP' : 'USR'),
        fullName: profile.fullName || 'Ultra Rapido User',
        firstName: profile.fullName?.split(' ')[0] || 'Ultra',
        lastName: profile.fullName?.split(' ').slice(1).join(' ') || null,
        email: input.email?.trim().toLowerCase() ?? profile.email ?? null,
        phone: tokenPhone,
        authProvider: 'firebase',
        firebaseUid: profile.uid,
        role: targetRole,
        isPhoneVerified: true,
        isEmailVerified: Boolean(profile.email && profile.emailVerified),
      },
    });
  } else {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        isPhoneVerified: true,
        firebaseUid: user.firebaseUid ?? profile.uid,
      },
    });
  }

  if (user.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your account has been suspended. Contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  const effectiveRole = resolvePortalRole(user, input.role);

  await prisma.otpVerification.updateMany({
    where: {
      target: tokenPhone,
      channel: 'sms',
      status: 'pending',
    },
    data: { status: 'verified', verifiedAt: new Date() },
  });

  const resolvedPurpose = input.purpose ? normalizePurpose(input.purpose) : 'login';
  const driver =
    isNewFirebaseUser || resolvedPurpose === 'login'
      ? await ensurePortalProvisioning(user, effectiveRole)
      : await prisma.driver.findUnique({ where: { userId: user.id } });

  const session = await createSessionAndTokens(user, driver, undefined, effectiveRole);
  return {
    verified: true,
    provider: 'firebase',
    firebaseUid: profile.uid,
    verificationStatus: buildVerificationStatus(user, effectiveRole),
    user: serializeUser(user, effectiveRole),
    ...(driver ? { driver: serializeDriverSummary(driver) } : {}),
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export async function refreshAccessToken(refreshToken: string) {
  const prisma = getPrisma();
  const hash = sha256(refreshToken);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.userSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });

    if (!existing || existing.revokedAt || existing.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError('Invalid or expired refresh token.', 'INVALID_REFRESH_TOKEN');
    }

    const nextRawRefresh = generateOpaqueToken(32);
    const nextRefreshHash = sha256(nextRawRefresh);
    const nextExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    await tx.userSession.update({
      where: { id: existing.id },
      data: {
        refreshTokenHash: nextRefreshHash,
        expiresAt: nextExpires,
        lastActiveAt: new Date(),
      },
    });

    const sessionRole = (existing.sessionRole || existing.user.role) as AppRole;
    const driver =
      sessionRole === 'captain' || sessionRole === 'admin'
        ? await tx.driver.findUnique({ where: { userId: existing.user.id } })
        : null;

    const accessToken = signAccessToken({
      userId: existing.user.id,
      role: sessionRole,
      email: existing.user.email ?? null,
      phone: existing.user.phone ?? null,
      sessionId: existing.id,
      captainCode: driver?.captainCode ?? null,
    });

    return {
      accessToken,
      refreshToken: nextRawRefresh,
      expiresIn: getAccessExpiresSeconds(),
      user: serializeUser(existing.user, sessionRole),
      ...(driver ? { driver: serializeDriverSummary(driver) } : {}),
    };
  });
}

export async function revokeSessionByRefreshToken(refreshToken: string) {
  const prisma = getPrisma();
  const hash = sha256(refreshToken);
  await prisma.userSession.updateMany({
    where: { refreshTokenHash: hash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { loggedOut: true };
}

export async function revokeSessionById(userId: string, sessionId: string) {
  const prisma = getPrisma();
  const existing = await prisma.userSession.findUnique({ where: { id: sessionId } });
  if (!existing || existing.userId !== userId) {
    throw new NotFoundError('Session not found.');
  }
  await prisma.userSession.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });
  return { revoked: true };
}

export async function revokeAllUserSessions(userId: string) {
  const prisma = getPrisma();
  await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { loggedOutAll: true };
}

export async function listUserSessions(userId: string, currentSessionId?: string) {
  const prisma = getPrisma();
  const sessions = await prisma.userSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastActiveAt: 'desc' },
  });
  return sessions.map((s) => ({
    id: s.id,
    sessionRole: s.sessionRole,
    deviceId: s.deviceId,
    deviceName: s.deviceName,
    platform: s.platform,
    ipAddress: s.ipAddress,
    lastActiveAtIso: s.lastActiveAt.toISOString(),
    createdAtIso: s.createdAt.toISOString(),
    expiresAtIso: s.expiresAt.toISOString(),
    isCurrent: s.id === currentSessionId,
  }));
}
