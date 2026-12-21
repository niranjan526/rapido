import { withTransaction, query } from '../../config/db.js';
import { env } from '../../config/env.js';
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
  buildInPlaceholders,
  checkTwilioVerifySms,
  dispatchSmsOtp,
  getPhoneLookupCandidates,
  isTwilioProgrammableSmsConfigured,
  isTwilioVerifyConfigured,
  normalizeAuthIdentifier,
  normalizeToE164,
  startTwilioVerifySms,
  verifyMobileNumberExists,
} from '../../utils/phoneVerification.js';

function isCustomerSignupComplete(user: UserRow): boolean {
  const phoneDone = user.phone ? user.is_phone_verified : true;
  const emailDone =
    user.email && user.password_hash ? user.is_email_verified : true;
  return phoneDone && emailDone;
}

interface UserRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  password_hash: string | null;
  auth_provider: string;
  google_id: string | null;
  apple_id: string | null;
  firebase_uid: string | null;
  role_default: AppRole;
  is_phone_verified: boolean;
  is_email_verified: boolean;
  avatar_url: string | null;
  emergency_contact_phone: string | null;
  customer_rating: string;
  total_rides: number;
}

function normalizePhoneVariants(raw?: string | null): string[] {
  if (!raw) return [];
  const cleaned = raw.trim().replace(/[\s-]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  const variants = new Set<string>([cleaned]);
  if (digits) {
    variants.add(digits);
    if (digits.startsWith('91') && digits.length === 12) {
      variants.add(digits.slice(2));
      variants.add(`+${digits}`);
    } else if (digits.length === 10) {
      variants.add(`+91${digits}`);
      variants.add(`91${digits}`);
    }
  }
  return Array.from(variants);
}

function toCustomerUserDto(row: UserRow) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email ?? undefined,
    phone: row.phone,
    role: row.role_default,
    authProvider: row.auth_provider,
    isPhoneVerified: row.is_phone_verified,
    isEmailVerified: row.is_email_verified,
    avatarUrl: row.avatar_url ?? undefined,
    emergencyContact: row.emergency_contact_phone ?? undefined,
    rating: Number(row.customer_rating),
    totalRides: row.total_rides,
  };
}

async function issueTokens(user: UserRow, role: AppRole) {
  let captainCode: string | null = null;
  if (role === 'captain') {
    const capRes = await query<{ captain_code: string }>(
      'SELECT captain_code FROM rider_profiles WHERE user_id = $1',
      [user.id]
    );
    captainCode = capRes.rows[0]?.captain_code ?? null;
  }

  const accessToken = signAccessToken({
    userId: user.id,
    role,
    email: user.email,
    phone: user.phone,
    captainCode,
  });

  const refreshToken = generateOpaqueToken(32);
  const refreshExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await query(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [generatePrefixedId('RT'), user.id, sha256(refreshToken), refreshExpires.toISOString()]
  );

  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  };
}

async function createSmsOtpChallenge(
  target: string,
  purpose: 'signup' | 'login' | 'reset'
) {
  const normalizedTarget = normalizeAuthIdentifier(target);
  if (normalizedTarget.includes('@')) {
    throw new BadRequestError('Email OTP is disabled. Use your phone number.');
  }
  if (purpose === 'signup') {
    await verifyMobileNumberExists(normalizedTarget);
  }

  const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const smsCandidates = getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase());

  const latestRes = await query<{ created_at: string }>(
    `SELECT created_at FROM otp_challenges
     WHERE LOWER(target) IN (${buildInPlaceholders(smsCandidates.length, 1)})
       AND channel = 'sms'
       AND purpose = $${smsCandidates.length + 1}
     ORDER BY created_at DESC LIMIT 1`,
    [...smsCandidates, purpose]
  );

  const latestCreatedAt = latestRes.rows[0]?.created_at;
  if (latestCreatedAt) {
    const elapsedSeconds = Math.floor((Date.now() - new Date(latestCreatedAt).getTime()) / 1000);
    const retryAfterSeconds = env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
    if (retryAfterSeconds > 0) {
      throw new TooManyRequestsError(
        `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
        { retryAfterSeconds }
      );
    }
  }

  const recentRes = await query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM otp_challenges
     WHERE LOWER(target) IN (${buildInPlaceholders(smsCandidates.length, 1)})
       AND channel = 'sms'
       AND purpose = $${smsCandidates.length + 1}
       AND created_at >= $${smsCandidates.length + 2}`,
    [...smsCandidates, purpose, windowStart]
  );
  if ((recentRes.rows[0]?.cnt ?? 0) >= env.OTP_MAX_RESENDS) {
    throw new TooManyRequestsError(
      'OTP resend limit reached. Please wait 15 minutes before requesting a new code.',
      { retryAfterSeconds: 15 * 60 }
    );
  }

  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);
  const e164Target = normalizeToE164(normalizedTarget);

  // 1. Primary: Twilio Verify API (v2)
  if (isTwilioVerifyConfigured()) {
    const verifyRes = await startTwilioVerifySms(normalizedTarget);
    const trackingHash = `twilio-verify:${sha256(verifyRes.sid ?? `${e164Target}:${Date.now()}`)}`;
    await query(
      `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at)
       VALUES ($1, $2, 'sms', $3, $4, $5, $6)`,
      [
        generatePrefixedId('OTP'),
        e164Target,
        purpose,
        trackingHash,
        env.OTP_MAX_ATTEMPTS,
        expiresAt.toISOString(),
      ]
    );

    return {
      channel: 'sms' as const,
      target: e164Target,
      expiresAtIso: expiresAt.toISOString(),
      delivered: true,
      provider: verifyRes.provider,
      codeLength: verifyRes.codeLength,
      resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  // 2. Legacy optional Programmable SMS fallback
  if (isTwilioProgrammableSmsConfigured()) {
    const code = generateFourDigitOtp();
    const smsRes = await dispatchSmsOtp(normalizedTarget, code);
    await query(
      `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at)
       VALUES ($1, $2, 'sms', $3, $4, $5, $6)`,
      [
        generatePrefixedId('OTP'),
        e164Target,
        purpose,
        sha256(code),
        env.OTP_MAX_ATTEMPTS,
        expiresAt.toISOString(),
      ]
    );
    return {
      channel: 'sms' as const,
      target: e164Target,
      expiresAtIso: expiresAt.toISOString(),
      delivered: smsRes.delivered,
      provider: smsRes.provider,
      codeLength: 4,
      resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  // 3. Production / strict mode must never fake SMS delivery
  if (env.STRICT_PHONE_DELIVERY || env.NODE_ENV === 'production') {
    throw new AppError(
      503,
      'SMS_PROVIDER_NOT_CONFIGURED',
      'SMS OTP delivery is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID.'
    );
  }

  // 4. Non-production local/test fallback
  const code = generateFourDigitOtp();
  await query(
    `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at)
     VALUES ($1, $2, 'sms', $3, $4, $5, $6)`,
    [
      generatePrefixedId('OTP'),
      normalizedTarget,
      purpose,
      sha256(code),
      env.OTP_MAX_ATTEMPTS,
      expiresAt.toISOString(),
    ]
  );
  return {
    channel: 'sms' as const,
    target: normalizedTarget,
    expiresAtIso: expiresAt.toISOString(),
    delivered: false,
    provider: 'dev-local',
    codeLength: 4,
    resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    devOtpCode: code,
  };
}

async function createEmailOtpChallenge(
  target: string,
  purpose: 'signup' | 'login' | 'reset'
) {
  const normalizedTarget = normalizeAuthIdentifier(target);
  const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const latestRes = await query<{ created_at: string }>(
    `SELECT created_at FROM otp_challenges
     WHERE LOWER(target) = LOWER($1)
       AND channel = 'email'
       AND purpose = $2
     ORDER BY created_at DESC LIMIT 1`,
    [normalizedTarget, purpose]
  );

  const latestCreatedAt = latestRes.rows[0]?.created_at;
  if (latestCreatedAt) {
    const elapsedSeconds = Math.floor(
      (Date.now() - new Date(latestCreatedAt).getTime()) / 1000
    );
    const retryAfterSeconds = env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
    if (retryAfterSeconds > 0) {
      throw new TooManyRequestsError(
        `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
        { retryAfterSeconds }
      );
    }
  }

  const recentRes = await query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM otp_challenges
     WHERE LOWER(target) = LOWER($1)
       AND channel = 'email'
       AND purpose = $2
       AND created_at >= $3`,
    [normalizedTarget, purpose, windowStart]
  );
  if ((recentRes.rows[0]?.cnt ?? 0) >= env.OTP_MAX_RESENDS) {
    throw new TooManyRequestsError(
      'OTP resend limit reached. Please wait 15 minutes before requesting a new code.',
      { retryAfterSeconds: 15 * 60 }
    );
  }

  const code = generateFourDigitOtp();
  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);
  await query(
    `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at)
     VALUES ($1, $2, 'email', $3, $4, $5, $6)`,
    [
      generatePrefixedId('OTP'),
      normalizedTarget,
      purpose,
      sha256(code),
      env.OTP_MAX_ATTEMPTS,
      expiresAt.toISOString(),
    ]
  );

  return {
    channel: 'email' as const,
    target: normalizedTarget,
    expiresAtIso: expiresAt.toISOString(),
    delivered: false,
    provider: 'dev-local',
    codeLength: 4,
    resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    ...(env.NODE_ENV !== 'production' ? { devOtpCode: code } : {}),
  };
}

export async function registerUser(input: {
  fullName: string;
  email?: string;
  phone?: string;
  password?: string;
  role: AppRole;
}) {
  if (input.phone) {
    await verifyMobileNumberExists(input.phone);
    const phoneCandidates = getPhoneLookupCandidates(input.phone);
    const existingPhone = await query<{ id: string }>(
      `SELECT id FROM users WHERE phone IN (${buildInPlaceholders(phoneCandidates.length, 1)})`,
      phoneCandidates
    );
    if (existingPhone.rowCount && existingPhone.rowCount > 0) {
      throw new ConflictError('An account with this phone number already exists.');
    }
  }

  if (input.email) {
    const existingEmail = await query<{ id: string }>(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [input.email]
    );
    if (existingEmail.rowCount && existingEmail.rowCount > 0) {
      throw new ConflictError('An account with this email already exists.');
    }
  }

  const userId = generatePrefixedId('usr');
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  const createdUser = await withTransaction(async (client) => {
    const userRes = await client.query<UserRow>(
      `INSERT INTO users (id, full_name, email, phone, password_hash, role_default, is_phone_verified, is_email_verified)
       VALUES ($1, $2, $3, $4, $5, $6, FALSE, FALSE)
       RETURNING *`,
      [userId, input.fullName, input.email ?? null, input.phone ?? null, passwordHash, input.role]
    );

    await client.query('INSERT INTO user_settings (user_id) VALUES ($1)', [userId]);

    await client.query(
      `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
       VALUES ($1, $2, 'customer', 0)`,
      [generatePrefixedId('wal'), userId]
    );

    await client.query(
      `INSERT INTO payment_methods (id, user_id, method_type, label, subtitle, is_default)
       VALUES ($1, $2, 'cash', 'Cash', 'Pay directly to captain after ride', TRUE)`,
      [generatePrefixedId('pm'), userId]
    );

    return userRes.rows[0];
  });

  const smsChallenge = createdUser.phone
    ? await createSmsOtpChallenge(createdUser.phone, 'signup')
    : undefined;
  const emailChallenge = createdUser.email
    ? await createEmailOtpChallenge(createdUser.email, 'signup')
    : undefined;

  return {
    user: toCustomerUserDto(createdUser),
    signupOtpRequired: true,
    verificationStatus: {
      isPhoneVerified: false,
      isEmailVerified: false,
      signupCompleted: false,
    },
    verification: {
      ...(smsChallenge ? { sms: smsChallenge } : {}),
      ...(emailChallenge ? { email: emailChallenge } : {}),
    },
  };
}

export async function loginUser(input: {
  role: AppRole;
  phone?: string;
  identifier?: string;
  password?: string;
}) {
  // Customer supports Phone + SMS OTP (no password) OR Email/Phone + Password.
  if (input.role === 'customer' && !input.password) {
    const rawPhone = input.phone ?? input.identifier ?? '';
    const normalizedPhone = normalizeAuthIdentifier(rawPhone);
    if (!normalizedPhone || normalizedPhone.includes('@')) {
      throw new BadRequestError('Enter a valid phone number for OTP login, or enter your email and password.');
    }

    const candidates = getPhoneLookupCandidates(normalizedPhone);
    const userRes = await query<UserRow>(
      `SELECT * FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})`,
      candidates
    );
    const user = userRes.rows[0];
    if (!user || !user.phone) {
      throw new NotFoundError('No customer account found for this phone number. Please sign up first.');
    }

    const purpose = user.is_phone_verified ? 'login' : 'signup';
    const smsChallenge = await createSmsOtpChallenge(user.phone, purpose);

    return {
      otpRequired: true,
      channel: 'sms' as const,
      purpose,
      phone: user.phone,
      verification: smsChallenge,
    };
  }

  const normalized = normalizeAuthIdentifier(input.identifier ?? input.phone ?? '');
  const userRes = await (async () => {
    if (normalized.includes('@')) {
      return query<UserRow>('SELECT * FROM users WHERE LOWER(email) = $1', [normalized]);
    }
    const candidates = getPhoneLookupCandidates(normalized);
    return query<UserRow>(
      `SELECT * FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})`,
      candidates
    );
  })();

  const user = userRes.rows[0];
  if (!user) {
    throw new UnauthorizedError('Invalid credentials.');
  }

  if (input.role === 'customer' && !user.password_hash) {
    throw new UnauthorizedError(
      'This account uses OTP or Google/Apple login. Use Phone OTP / Forgot Password to set a password.',
      'PASSWORD_NOT_SET'
    );
  }
  if (!user.password_hash || !input.password) {
    throw new UnauthorizedError('Invalid credentials.');
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    throw new UnauthorizedError('Invalid credentials.');
  }

  const pendingChannels: Array<'sms' | 'email'> = [];
  if (user.phone && !user.is_phone_verified) pendingChannels.push('sms');
  if (user.email && user.password_hash && !user.is_email_verified) pendingChannels.push('email');
  if (pendingChannels.length > 0) {
    throw new AppError(
      403,
      'SIGNUP_OTP_VERIFICATION_REQUIRED',
      'Please verify your mobile number and email before logging in.',
      {
        pendingChannels,
        isPhoneVerified: user.is_phone_verified,
        isEmailVerified: user.is_email_verified,
        phone: user.phone,
        email: user.email,
      }
    );
  }

  if (input.role === 'captain') {
    const rpRes = await query('SELECT * FROM rider_profiles WHERE user_id = $1', [user.id]);
    if (rpRes.rowCount === 0) {
      throw new ForbiddenError(
        'Captain profile not found. Complete Captain onboarding before signing in as Captain.'
      );
    }

    const tokens = await issueTokens(user, 'captain');
    return {
      user: { ...toCustomerUserDto(user), role: 'captain' as AppRole },
      riderProfile: rpRes.rows[0],
      ...tokens,
    };
  }

  const tokens = await issueTokens(user, 'customer');
  return {
    user: toCustomerUserDto(user),
    ...tokens,
  };
}

export async function sendOtpChallenge(input: {
  target: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  if (input.channel === 'email') {
    return createEmailOtpChallenge(input.target, input.purpose);
  }
  return createSmsOtpChallenge(input.target, input.purpose);
}

export async function verifyOtpChallenge(input: {
  target: string;
  code: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  const normalizedTarget = normalizeAuthIdentifier(input.target);
  const candidates =
    input.channel === 'sms'
      ? getPhoneLookupCandidates(normalizedTarget)
      : [normalizedTarget];
  const lowerCandidates = candidates.map((c) => c.toLowerCase());

  const challengeRes = await query<{
    id: string;
    code_hash: string;
    attempts: number;
    max_attempts: number;
    expires_at: string;
    verified_at: string | null;
  }>(
    `SELECT * FROM otp_challenges
     WHERE LOWER(target) IN (${buildInPlaceholders(lowerCandidates.length, 1)})
       AND channel = $${lowerCandidates.length + 1}
       AND purpose = $${lowerCandidates.length + 2}
     ORDER BY created_at DESC LIMIT 1`,
    [...lowerCandidates, input.channel, input.purpose]
  );

  const challenge = challengeRes.rows[0];
  if (!challenge) {
    throw new NotFoundError(
      `No active verification challenge found for this ${input.channel === 'email' ? 'email address' : 'phone number'}.`
    );
  }
  if (challenge.verified_at) {
    throw new ConflictError('This verification code has already been used.');
  }
  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    throw new GoneError('Verification code has expired. Please request a new code.');
  }
  if (challenge.attempts >= challenge.max_attempts) {
    throw new TooManyRequestsError('Maximum verification attempts exceeded.');
  }

  if (input.channel === 'sms' && challenge.code_hash.startsWith('twilio-verify:')) {
    const checkRes = await checkTwilioVerifySms(normalizedTarget, input.code);
    if (!checkRes.approved) {
      await query('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1', [challenge.id]);
      const remaining = Math.max(0, challenge.max_attempts - (challenge.attempts + 1));
      if (remaining === 0) {
        throw new TooManyRequestsError(
          'Maximum verification attempts exceeded. Please request a new OTP.',
          { attemptsRemaining: 0 }
        );
      }
      throw new BadRequestError(`Incorrect verification code. ${remaining} attempt(s) left.`, {
        attemptsRemaining: remaining,
      });
    }
  } else if (sha256(input.code.trim()) !== challenge.code_hash) {
    await query('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1', [challenge.id]);
    const remaining = Math.max(0, challenge.max_attempts - (challenge.attempts + 1));
    throw new BadRequestError(`Incorrect verification code. ${remaining} attempt(s) left.`, {
      attemptsRemaining: remaining,
    });
  }

  await query('UPDATE otp_challenges SET verified_at = NOW() WHERE id = $1', [challenge.id]);

  let user: UserRow | undefined;
  if (input.purpose !== 'reset') {
    if (input.channel === 'sms') {
      const upd = await query<UserRow>(
        `UPDATE users SET is_phone_verified = TRUE, updated_at = NOW()
         WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})
         RETURNING *`,
        candidates
      );
      user = upd.rows[0];
    } else {
      const upd = await query<UserRow>(
        `UPDATE users SET is_email_verified = TRUE, updated_at = NOW()
         WHERE LOWER(email) = LOWER($1)
         RETURNING *`,
        [normalizedTarget]
      );
      user = upd.rows[0];
    }
  }

  const signupCompleted = user ? isCustomerSignupComplete(user) : true;
  const tokens =
    user &&
    (input.purpose === 'login' || (input.purpose === 'signup' && signupCompleted))
      ? await issueTokens(user, user.role_default)
      : undefined;

  return {
    verified: true,
    channel: input.channel,
    target: input.target,
    ...(user ? { user: toCustomerUserDto(user) } : {}),
    ...(tokens ?? {}),
    verificationStatus: {
      isPhoneVerified: user?.is_phone_verified ?? input.channel === 'sms',
      isEmailVerified: user?.is_email_verified ?? input.channel === 'email',
      signupCompleted,
    },
  };
}

export async function verifySignupOtps(input: {
  phone?: string;
  smsCode?: string;
  email?: string;
  emailCode?: string;
}) {
  let latest: Awaited<ReturnType<typeof verifyOtpChallenge>> | undefined;
  if (input.phone && input.smsCode) {
    latest = await verifyOtpChallenge({
      target: input.phone,
      code: input.smsCode,
      channel: 'sms',
      purpose: 'signup',
    });
  }
  if (input.email && input.emailCode) {
    latest = await verifyOtpChallenge({
      target: input.email,
      code: input.emailCode,
      channel: 'email',
      purpose: 'signup',
    });
  }
  return (
    latest ?? {
      verified: false,
      verificationStatus: {
        isPhoneVerified: false,
        isEmailVerified: false,
        signupCompleted: false,
      },
    }
  );
}

export async function getOtpVerificationStatus(input: {
  target: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  const normalizedTarget = normalizeAuthIdentifier(input.target);
  const candidates =
    input.channel === 'sms'
      ? getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase())
      : [normalizedTarget];
  const res = await query<{
    expires_at: string;
    verified_at: string | null;
    created_at: string;
  }>(
    `SELECT expires_at, verified_at, created_at FROM otp_challenges
     WHERE LOWER(target) IN (${buildInPlaceholders(candidates.length, 1)})
       AND channel = $${candidates.length + 1}
       AND purpose = $${candidates.length + 2}
     ORDER BY created_at DESC LIMIT 1`,
    [...candidates, input.channel, input.purpose]
  );

  const defaultCodeLen =
    input.channel === 'sms' && isTwilioVerifyConfigured() ? 6 : 4;
  const challenge = res.rows[0];
  if (!challenge) {
    return {
      channel: input.channel,
      hasActiveChallenge: false,
      verified: false,
      expired: false,
      resendAvailableInSeconds: 0,
      codeLength: defaultCodeLen,
    };
  }

  const now = Date.now();
  const expiresMs = new Date(challenge.expires_at).getTime();
  const elapsedSeconds = Math.floor((now - new Date(challenge.created_at).getTime()) / 1000);
  const resendAvailableInSeconds = Math.max(0, env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds);
  const verified = Boolean(challenge.verified_at);
  const expired = !verified && expiresMs < now;

  return {
    channel: input.channel,
    hasActiveChallenge: !verified && !expired,
    verified,
    expired,
    expiresAtIso: challenge.expires_at,
    resendAvailableInSeconds,
    codeLength: defaultCodeLen,
  };
}

export async function verifyFirebasePhoneOtp(input: {
  firebaseIdToken: string;
  phone?: string;
  email?: string;
  purpose?: 'signup' | 'login' | 'reset';
}) {
  const fb = await verifyFirebaseIdToken(input.firebaseIdToken, {
    phoneHint: input.phone,
    emailHint: input.email,
  });

  if (!fb.phoneNumber) {
    throw new BadRequestError(
      'Firebase token does not contain a verified phone number.',
      undefined,
      'FIREBASE_PHONE_MISSING'
    );
  }

  const fbPhoneVariants = normalizePhoneVariants(fb.phoneNumber);
  if (input.phone) {
    const reqVariants = normalizePhoneVariants(input.phone);
    const matches = reqVariants.some((v) => fbPhoneVariants.includes(v));
    if (!matches) {
      throw new BadRequestError(
        'Verified Firebase phone number does not match the signup phone number.',
        undefined,
        'FIREBASE_PHONE_MISMATCH'
      );
    }
  }

  const targetEmail = (fb.email ?? input.email)?.trim().toLowerCase();
  const placeholders = fbPhoneVariants.map((_, i) => `$${i + 2}`).join(', ');
  const lowerPlaceholders = fbPhoneVariants.map((_, i) => `$${i + 1}`).join(', ');
  await query(
    `UPDATE otp_challenges
     SET verified_at = NOW()
     WHERE LOWER(target) IN (${lowerPlaceholders})
       AND channel = 'sms'
       AND verified_at IS NULL`,
    fbPhoneVariants.map((v) => v.toLowerCase())
  );

  let updatedUserRes = await query<UserRow>(
    `UPDATE users
     SET is_phone_verified = TRUE,
         firebase_uid = COALESCE(firebase_uid, $1),
         updated_at = NOW()
     WHERE phone IN (${placeholders})
     RETURNING *`,
    [fb.uid, ...fbPhoneVariants]
  );

  if (updatedUserRes.rowCount === 0 && targetEmail) {
    const storedPhone = fbPhoneVariants.find((v) => /^\d{10}$/.test(v)) ?? fb.phoneNumber;
    updatedUserRes = await query<UserRow>(
      `UPDATE users
       SET is_phone_verified = TRUE,
           phone = COALESCE(phone, $2),
           firebase_uid = COALESCE(firebase_uid, $1),
           updated_at = NOW()
       WHERE LOWER(email) = $3
       RETURNING *`,
      [fb.uid, storedPhone, targetEmail]
    );
  }

  const user = updatedUserRes.rows[0];
  const isPhoneVerified = user?.is_phone_verified ?? true;
  const isEmailVerified = user?.is_email_verified ?? false;
  const signupCompleted = user ? isCustomerSignupComplete(user) : isPhoneVerified;
  const tokens =
    user &&
    input.purpose !== 'reset' &&
    (input.purpose === 'login' || signupCompleted)
      ? await issueTokens(user, user.role_default)
      : undefined;

  return {
    verified: true,
    provider: 'firebase',
    firebaseUid: fb.uid,
    phoneNumber: fb.phoneNumber,
    ...(user ? { user: toCustomerUserDto(user) } : {}),
    ...(tokens ?? {}),
    verificationStatus: {
      isPhoneVerified,
      isEmailVerified,
      signupCompleted,
    },
  };
}

export async function firebaseOAuthSignIn(input: {
  firebaseIdToken: string;
  phone?: string;
  fullName?: string;
  role: AppRole;
}) {
  const fb = await verifyFirebaseIdToken(input.firebaseIdToken, {
    phoneHint: input.phone,
    fullNameHint: input.fullName,
  });

  let user: UserRow | undefined;
  const byUid = await query<UserRow>('SELECT * FROM users WHERE firebase_uid = $1', [fb.uid]);
  user = byUid.rows[0];

  if (!user && fb.email) {
    const byEmail = await query<UserRow>('SELECT * FROM users WHERE LOWER(email) = $1', [fb.email]);
    user = byEmail.rows[0];
  }

  if (!user && fb.phoneNumber) {
    const variants = normalizePhoneVariants(fb.phoneNumber);
    const placeholders = variants.map((_, i) => `$${i + 1}`).join(', ');
    const byPhone = await query<UserRow>(
      `SELECT * FROM users WHERE phone IN (${placeholders})`,
      variants
    );
    user = byPhone.rows[0];
  }

  let isNewUser = false;
  if (user) {
    const phoneDigits = normalizePhoneVariants(fb.phoneNumber ?? input.phone).find((v) =>
      /^\d{10}$/.test(v)
    );
    const upd = await query<UserRow>(
      `UPDATE users SET
         firebase_uid = COALESCE(firebase_uid, $1),
         is_email_verified = is_email_verified OR $2,
         is_phone_verified = is_phone_verified OR $3,
         phone = COALESCE(phone, $4),
         avatar_url = COALESCE(avatar_url, $5),
         updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        fb.uid,
        fb.emailVerified,
        Boolean(fb.phoneNumber),
        phoneDigits ?? null,
        fb.avatarUrl ?? null,
        user.id,
      ]
    );
    user = upd.rows[0];
  } else {
    isNewUser = true;
    const userId = generatePrefixedId('usr');
    const resolvedEmail = fb.email ?? null;
    const phoneDigits =
      normalizePhoneVariants(fb.phoneNumber ?? input.phone).find((v) => /^\d{10}$/.test(v)) ??
      fb.phoneNumber ??
      null;
    const resolvedName = fb.fullName ?? input.fullName ?? 'Ultra Rapido User';

    user = await withTransaction(async (client) => {
      const inserted = await client.query<UserRow>(
        `INSERT INTO users (
          id, full_name, email, phone, password_hash, auth_provider, firebase_uid,
          role_default, is_email_verified, is_phone_verified, avatar_url
        ) VALUES ($1, $2, $3, $4, NULL, 'firebase', $5, $6, $7, $8, $9)
        RETURNING *`,
        [
          userId,
          resolvedName,
          resolvedEmail,
          phoneDigits,
          fb.uid,
          input.role,
          fb.emailVerified,
          Boolean(fb.phoneNumber),
          fb.avatarUrl ?? null,
        ]
      );
      await client.query('INSERT INTO user_settings (user_id) VALUES ($1)', [userId]);
      await client.query(
        `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
         VALUES ($1, $2, 'customer', 0)`,
        [generatePrefixedId('wal'), userId]
      );
      await client.query(
        `INSERT INTO payment_methods (id, user_id, method_type, label, subtitle, is_default)
         VALUES ($1, $2, 'cash', 'Cash', 'Pay directly to captain after ride', TRUE)`,
        [generatePrefixedId('pm'), userId]
      );
      return inserted.rows[0];
    });
  }

  const tokens = await issueTokens(user, input.role);
  return {
    isNewUser,
    provider: 'firebase' as const,
    user: toCustomerUserDto(user),
    requiresPhoneVerification: !user.is_phone_verified,
    ...tokens,
  };
}

export async function oauthSignInOrSignUp(
  provider: OAuthProvider,
  input: {
    idToken: string;
    authorizationCode?: string;
    email?: string;
    fullName?: string;
    firstName?: string;
    lastName?: string;
    avatarUrl?: string;
    phone?: string;
    role: AppRole;
  }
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

  const providerCol = provider === 'google' ? 'google_id' : 'apple_id';
  let user: UserRow | undefined;

  const byProvider = await query<UserRow>(
    `SELECT * FROM users WHERE ${providerCol} = $1`,
    [profile.providerUserId]
  );
  user = byProvider.rows[0];

  if (!user && profile.email) {
    const byEmail = await query<UserRow>(
      'SELECT * FROM users WHERE LOWER(email) = $1',
      [profile.email]
    );
    user = byEmail.rows[0];
  }

  let isNewUser = false;
  if (user) {
    if (input.phone && user.phone) {
      const userCandidates = getPhoneLookupCandidates(user.phone);
      const inputCandidates = getPhoneLookupCandidates(input.phone);
      if (!inputCandidates.some((c) => userCandidates.includes(c))) {
        throw new ConflictError(
          'An account with a different phone number is already linked to this email.'
        );
      }
    }

    const updatedRes = await query<UserRow>(
      `UPDATE users SET
         ${providerCol} = COALESCE(${providerCol}, $1),
         is_email_verified = is_email_verified OR $2,
         avatar_url = COALESCE(avatar_url, $3),
         phone = COALESCE(phone, $4),
         updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [
        profile.providerUserId,
        profile.emailVerified,
        profile.avatarUrl ?? null,
        input.phone ?? null,
        user.id,
      ]
    );
    user = updatedRes.rows[0];
  } else {
    isNewUser = true;
    const resolvedName =
      profile.fullName ??
      input.fullName ??
      profile.email?.split('@')[0] ??
      'Ultra Rapido User';
    if (input.phone) {
      const candidates = getPhoneLookupCandidates(input.phone);
      const phoneOwner = await query<{ id: string }>(
        `SELECT id FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})`,
        candidates
      );
      if (phoneOwner.rowCount && phoneOwner.rowCount > 0) {
        throw new ConflictError('An account with this phone number already exists.');
      }
    }

    const userId = generatePrefixedId('usr');
    user = await withTransaction(async (client) => {
      const inserted = await client.query<UserRow>(
        `INSERT INTO users (
          id, full_name, email, phone, password_hash, auth_provider, ${providerCol},
          role_default, is_email_verified, is_phone_verified, avatar_url
        ) VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8, FALSE, $9)
        RETURNING *`,
        [
          userId,
          resolvedName,
          profile.email ?? null,
          input.phone ?? null,
          provider,
          profile.providerUserId,
          input.role,
          profile.emailVerified,
          profile.avatarUrl ?? null,
        ]
      );

      await client.query('INSERT INTO user_settings (user_id) VALUES ($1)', [userId]);
      await client.query(
        `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
         VALUES ($1, $2, 'customer', 0)`,
        [generatePrefixedId('wal'), userId]
      );
      await client.query(
        `INSERT INTO payment_methods (id, user_id, method_type, label, subtitle, is_default)
         VALUES ($1, $2, 'cash', 'Cash', 'Pay directly to captain after ride', TRUE)`,
        [generatePrefixedId('pm'), userId]
      );
      return inserted.rows[0];
    });
  }

  const tokens = await issueTokens(user, input.role);
  return {
    isNewUser,
    provider,
    user: toCustomerUserDto(user),
    requiresPhoneVerification: !user.is_phone_verified,
    ...tokens,
  };
}

export async function requestPasswordReset(target: string) {
  const normalized = normalizeAuthIdentifier(target);
  const channel: 'sms' | 'email' = normalized.includes('@') ? 'email' : 'sms';
  const expectedCodeLength =
    channel === 'sms' && isTwilioVerifyConfigured() ? 6 : 4;

  const userRes = await (async () => {
    if (channel === 'email') {
      return query<{ id: string; phone: string | null; email: string | null }>(
        'SELECT id, phone, email FROM users WHERE LOWER(email) = LOWER($1)',
        [normalized]
      );
    }
    const candidates = getPhoneLookupCandidates(normalized);
    return query<{ id: string; phone: string | null; email: string | null }>(
      `SELECT id, phone, email FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})`,
      candidates
    );
  })();

  const user = userRes.rows[0];
  if (!user) {
    return {
      sent: true,
      channel,
      codeLength: expectedCodeLength,
      resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
      message: `If an account matches this ${channel === 'email' ? 'email' : 'phone number'}, a reset OTP has been dispatched.`,
    };
  }

  const challenge =
    channel === 'email'
      ? await createEmailOtpChallenge(user.email ?? normalized, 'reset')
      : await createSmsOtpChallenge(user.phone ?? normalized, 'reset');
  return {
    sent: true,
    ...challenge,
    message: `Reset instructions sent via ${channel}.`,
  };
}

export async function confirmPasswordReset(input: {
  target: string;
  code: string;
  newPassword: string;
}) {
  const normalized = normalizeAuthIdentifier(input.target);
  const channel: 'sms' | 'email' = normalized.includes('@') ? 'email' : 'sms';

  await verifyOtpChallenge({
    target: input.target,
    code: input.code,
    channel,
    purpose: 'reset',
  });

  const passwordHash = await hashPassword(input.newPassword);
  const updated = await (async () => {
    if (channel === 'email') {
      return query<{ id: string }>(
        `UPDATE users SET password_hash = $1, updated_at = NOW()
         WHERE LOWER(email) = LOWER($2)
         RETURNING id`,
        [passwordHash, normalized]
      );
    }
    const candidates = getPhoneLookupCandidates(normalized);
    return query<{ id: string }>(
      `UPDATE users SET password_hash = $1, updated_at = NOW()
       WHERE phone IN (${buildInPlaceholders(candidates.length, 2)})
       RETURNING id`,
      [passwordHash, ...candidates]
    );
  })();
  if (updated.rowCount === 0) {
    throw new NotFoundError('Account not found.');
  }

  await query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
    [updated.rows[0].id]
  );

  return { reset: true, message: 'Password updated successfully.' };
}

export async function refreshAccessToken(refreshToken: string) {
  const tokenHash = sha256(refreshToken);
  const res = await query<{
    id: string;
    user_id: string;
    expires_at: string;
    revoked_at: string | null;
  }>('SELECT * FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);

  const record = res.rows[0];
  if (!record || record.revoked_at) {
    throw new UnauthorizedError('Invalid or revoked refresh token.');
  }
  if (new Date(record.expires_at).getTime() < Date.now()) {
    throw new UnauthorizedError('Refresh token has expired.');
  }

  const userRes = await query<UserRow>('SELECT * FROM users WHERE id = $1', [record.user_id]);
  const user = userRes.rows[0];
  if (!user) {
    throw new UnauthorizedError('User no longer exists.');
  }

  await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [record.id]);
  return issueTokens(user, user.role_default);
}

export async function revokeRefreshToken(refreshToken: string) {
  await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [
    sha256(refreshToken),
  ]);
  return { loggedOut: true };
}
