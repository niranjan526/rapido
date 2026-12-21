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

export async function registerUser(input: {
  fullName: string;
  phone: string;
  role: AppRole;
}) {
  await verifyMobileNumberExists(input.phone);

  const phoneCandidates = getPhoneLookupCandidates(input.phone);
  const existing = await query<{ id: string }>(
    `SELECT id FROM users WHERE phone IN (${buildInPlaceholders(phoneCandidates.length, 1)})`,
    phoneCandidates
  );
  if (existing.rowCount && existing.rowCount > 0) {
    throw new ConflictError('An account with this phone number already exists.');
  }

  const userId = generatePrefixedId('usr');
  const createdUser = await withTransaction(async (client) => {
    const userRes = await client.query<UserRow>(
      `INSERT INTO users (id, full_name, email, phone, password_hash, role_default, is_phone_verified, is_email_verified)
       VALUES ($1, $2, NULL, $3, NULL, $4, FALSE, FALSE)
       RETURNING *`,
      [userId, input.fullName, input.phone, input.role]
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

  const smsChallenge = await createSmsOtpChallenge(createdUser.phone!, 'signup');

  // Do NOT issue authentication tokens until SMS OTP verification succeeds.
  return {
    user: toCustomerUserDto(createdUser),
    signupOtpRequired: true,
    verificationStatus: {
      isPhoneVerified: false,
      signupCompleted: false,
    },
    verification: {
      sms: smsChallenge,
    },
  };
}

export async function loginUser(input: {
  role: AppRole;
  phone?: string;
  identifier?: string;
  password?: string;
}) {
  // Customer login is strictly phone number + OTP (no email, no password).
  if (input.role === 'customer') {
    const rawPhone = input.phone ?? input.identifier ?? '';
    const normalizedPhone = normalizeAuthIdentifier(rawPhone);
    if (!normalizedPhone || normalizedPhone.includes('@')) {
      throw new BadRequestError('Customer login uses phone number and OTP only.');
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

  // Captain login path preserved (strictly for role === 'captain').
  const normalized = normalizeAuthIdentifier(input.identifier ?? '');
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
  if (!user.password_hash || !input.password) {
    throw new UnauthorizedError('Invalid credentials.');
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    throw new UnauthorizedError('Invalid credentials.');
  }

  if (!user.is_phone_verified) {
    throw new AppError(
      403,
      'SIGNUP_OTP_VERIFICATION_REQUIRED',
      'Please complete mobile OTP verification before signing in.',
      {
        pendingChannels: ['sms'],
        isPhoneVerified: false,
        phone: user.phone,
      }
    );
  }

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

export async function sendOtpChallenge(input: {
  target: string;
  channel: 'sms';
  purpose: 'signup' | 'login' | 'reset';
}) {
  return createSmsOtpChallenge(input.target, input.purpose);
}

export async function verifyOtpChallenge(input: {
  target: string;
  code: string;
  channel: 'sms';
  purpose: 'signup' | 'login' | 'reset';
}) {
  const normalizedTarget = normalizeAuthIdentifier(input.target);
  if (normalizedTarget.includes('@')) {
    throw new BadRequestError('Email OTP verification is disabled. Use your phone number.');
  }

  const candidates = getPhoneLookupCandidates(normalizedTarget);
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
       AND channel = 'sms'
       AND purpose = $${lowerCandidates.length + 1}
     ORDER BY created_at DESC LIMIT 1`,
    [...lowerCandidates, input.purpose]
  );

  const challenge = challengeRes.rows[0];
  if (!challenge) {
    throw new NotFoundError('No active verification challenge found for this phone number.');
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

  if (challenge.code_hash.startsWith('twilio-verify:')) {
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
    const upd = await query<UserRow>(
      `UPDATE users SET is_phone_verified = TRUE, updated_at = NOW()
       WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})
       RETURNING *`,
      candidates
    );
    user = upd.rows[0];
  }

  const tokens =
    user && (input.purpose === 'signup' || input.purpose === 'login')
      ? await issueTokens(user, user.role_default)
      : undefined;

  return {
    verified: true,
    channel: 'sms' as const,
    target: input.target,
    ...(user ? { user: toCustomerUserDto(user) } : {}),
    ...(tokens ?? {}),
    verificationStatus: {
      isPhoneVerified: user?.is_phone_verified ?? true,
      signupCompleted: user?.is_phone_verified ?? true,
    },
  };
}

export async function verifySignupOtps(input: {
  phone: string;
  smsCode: string;
}) {
  return verifyOtpChallenge({
    target: input.phone,
    code: input.smsCode,
    channel: 'sms',
    purpose: 'signup',
  });
}

export async function getOtpVerificationStatus(input: {
  target: string;
  channel: 'sms';
  purpose: 'signup' | 'login' | 'reset';
}) {
  const normalizedTarget = normalizeAuthIdentifier(input.target);
  const candidates = getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase());
  const res = await query<{
    expires_at: string;
    verified_at: string | null;
    created_at: string;
  }>(
    `SELECT expires_at, verified_at, created_at FROM otp_challenges
     WHERE LOWER(target) IN (${buildInPlaceholders(candidates.length, 1)})
       AND channel = 'sms'
       AND purpose = $${candidates.length + 1}
     ORDER BY created_at DESC LIMIT 1`,
    [...candidates, input.purpose]
  );

  const challenge = res.rows[0];
  if (!challenge) {
    return {
      channel: 'sms' as const,
      hasActiveChallenge: false,
      verified: false,
      expired: false,
      resendAvailableInSeconds: 0,
      codeLength: isTwilioVerifyConfigured() ? 6 : 4,
    };
  }

  const now = Date.now();
  const expiresMs = new Date(challenge.expires_at).getTime();
  const elapsedSeconds = Math.floor((now - new Date(challenge.created_at).getTime()) / 1000);
  const resendAvailableInSeconds = Math.max(0, env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds);
  const verified = Boolean(challenge.verified_at);
  const expired = !verified && expiresMs < now;

  return {
    channel: 'sms' as const,
    hasActiveChallenge: !verified && !expired,
    verified,
    expired,
    expiresAtIso: challenge.expires_at,
    resendAvailableInSeconds,
    codeLength: isTwilioVerifyConfigured() ? 6 : 4,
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
  const tokens =
    user && input.purpose !== 'reset'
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
      signupCompleted: isPhoneVerified,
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

export async function requestPasswordReset(target: string) {
  const normalized = normalizeAuthIdentifier(target);
  if (normalized.includes('@')) {
    throw new BadRequestError('Email password reset is disabled. Use your phone number.');
  }
  const expectedCodeLength = isTwilioVerifyConfigured() ? 6 : 4;
  const candidates = getPhoneLookupCandidates(normalized);
  const userRes = await query<{ id: string; phone: string | null }>(
    `SELECT id, phone FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})`,
    candidates
  );

  const user = userRes.rows[0];
  if (!user || !user.phone) {
    return {
      sent: true,
      channel: 'sms' as const,
      codeLength: expectedCodeLength,
      resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
      message: 'If an account matches this phone number, a reset OTP has been dispatched.',
    };
  }

  const challenge = await createSmsOtpChallenge(user.phone, 'reset');
  return {
    sent: true,
    ...challenge,
    message: 'Reset instructions sent via sms.',
  };
}

export async function confirmPasswordReset(input: {
  target: string;
  code: string;
  newPassword: string;
}) {
  const normalized = normalizeAuthIdentifier(input.target);
  if (normalized.includes('@')) {
    throw new BadRequestError('Email password reset is disabled. Use your phone number.');
  }

  await verifyOtpChallenge({
    target: input.target,
    code: input.code,
    channel: 'sms',
    purpose: 'reset',
  });

  const passwordHash = await hashPassword(input.newPassword);
  const candidates = getPhoneLookupCandidates(normalized);
  const updated = await query<{ id: string }>(
    `UPDATE users SET password_hash = $1, updated_at = NOW()
     WHERE phone IN (${buildInPlaceholders(candidates.length, 2)})
     RETURNING id`,
    [passwordHash, ...candidates]
  );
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
