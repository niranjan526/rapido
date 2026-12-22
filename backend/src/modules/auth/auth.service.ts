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
import { verifyOAuthIdToken, type OAuthProvider } from '../../utils/oauth.js';
import { sendEmailOtp } from '../../utils/emailVerification.js';
import {
  buildInPlaceholders,
  checkTwilioVerifySms,
  dispatchSmsOtp,
  getPhoneLookupCandidates,
  isTwilioProgrammableSmsConfigured,
  isTwilioVerifyConfigured,
  normalizeAuthIdentifier,
  normalizeToE164,
  isPlausibleMobileNumber,
  startTwilioVerifySms,
  verifyMobileNumberExists,
} from '../../utils/phoneVerification.js';

interface UserRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  signup_token_hash: string | null;
  signup_token_expires_at: string | null;
  password_hash: string | null;
  auth_provider: string;
  google_id: string | null;
  apple_id: string | null;
  role_default: AppRole;
  is_phone_verified: boolean;
  is_email_verified: boolean;
  avatar_url: string | null;
  emergency_contact_phone: string | null;
  customer_rating: string;
  total_rides: number;
}

function toCustomerUserDto(row: UserRow) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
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
    email: user.email ?? '',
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

async function createOtpChallenge(
  target: string,
  channel: 'sms' | 'email',
  purpose: 'signup' | 'reset'
) {
  const normalizedTarget = normalizeAuthIdentifier(target);
  if (
    channel === 'sms' &&
    purpose === 'signup' &&
    !isPlausibleMobileNumber(normalizedTarget)
  ) {
    throw new BadRequestError(
      'Enter a valid, active mobile number. Dummy, repeated, or invalid mobile numbers are rejected.'
    );
  }
  let challengeUserId: string | null = null;
  if (purpose === 'signup') {
    const accountRes =
      channel === 'email'
        ? await query<{ id: string }>(
            'SELECT id FROM users WHERE LOWER(email) = $1',
            [normalizedTarget]
          )
        : await query<{ id: string }>(
            `SELECT id FROM users
             WHERE phone IN (${buildInPlaceholders(getPhoneLookupCandidates(normalizedTarget).length, 1)})`,
            getPhoneLookupCandidates(normalizedTarget)
          );
    if (accountRes.rowCount === 0) {
      throw new NotFoundError(
        'No signup account is registered with this contact address.',
        'SIGNUP_CONTACT_NOT_FOUND'
      );
    }
    const account = accountRes.rows[0];
    challengeUserId = account.id;
    await query(
      `UPDATE users SET signup_token_expires_at = NOW() + INTERVAL '30 minutes'
       WHERE id = $1`,
      [account.id]
    );
  }
  if (channel === 'sms' && purpose === 'signup') {
    await verifyMobileNumberExists(normalizedTarget);
  }

  const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const smsCandidates =
    channel === 'sms'
      ? getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase())
      : [];

  const latestRes = await (async () => {
    if (channel === 'sms') {
      return query<{ created_at: string }>(
        `SELECT created_at FROM otp_challenges
         WHERE LOWER(target) IN (${buildInPlaceholders(smsCandidates.length, 1)})
           AND channel = $${smsCandidates.length + 1}
           AND purpose = $${smsCandidates.length + 2}
         ORDER BY created_at DESC LIMIT 1`,
        [...smsCandidates, channel, purpose]
      );
    }
    return query<{ created_at: string }>(
      `SELECT created_at FROM otp_challenges
       WHERE LOWER(target) = $1 AND channel = $2 AND purpose = $3
       ORDER BY created_at DESC LIMIT 1`,
      [normalizedTarget, channel, purpose]
    );
  })();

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

  const recentRes = await (async () => {
    if (channel === 'sms') {
      return query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM otp_challenges
         WHERE LOWER(target) IN (${buildInPlaceholders(smsCandidates.length, 1)})
           AND channel = $${smsCandidates.length + 1}
           AND purpose = $${smsCandidates.length + 2}
           AND created_at >= $${smsCandidates.length + 3}`,
        [...smsCandidates, channel, purpose, windowStart]
      );
    }
    return query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM otp_challenges
       WHERE LOWER(target) = $1 AND channel = $2 AND purpose = $3 AND created_at >= $4`,
      [normalizedTarget, channel, purpose, windowStart]
    );
  })();
  if ((recentRes.rows[0]?.cnt ?? 0) >= env.OTP_MAX_RESENDS) {
    throw new TooManyRequestsError(
      'OTP resend limit reached. Please wait 15 minutes before requesting a new code.',
      { retryAfterSeconds: 15 * 60 }
    );
  }

  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  if (channel === 'sms') {
    const e164Target = normalizeToE164(normalizedTarget);

    // 1. Primary: Twilio Verify API (v2) — Twilio generates, sends, and checks the OTP
    if (isTwilioVerifyConfigured()) {
      const verifyRes = await startTwilioVerifySms(normalizedTarget);
      const trackingHash = `twilio-verify:${sha256(verifyRes.sid ?? `${e164Target}:${Date.now()}`)}`;
      await query(
        `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at, user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          generatePrefixedId('OTP'),
          e164Target,
          channel,
          purpose,
          trackingHash,
          env.OTP_MAX_ATTEMPTS,
          expiresAt.toISOString(),
          challengeUserId,
        ]
      );

      return {
        channel,
        target: e164Target,
        expiresAtIso: expiresAt.toISOString(),
        delivered: true,
        provider: verifyRes.provider,
        codeLength: verifyRes.codeLength,
        resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
      };
    }

    // 2. Legacy optional Programmable SMS fallback if configured
    if (isTwilioProgrammableSmsConfigured()) {
      const code = generateFourDigitOtp();
      const smsRes = await dispatchSmsOtp(normalizedTarget, code);
      await query(
        `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at, user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          generatePrefixedId('OTP'),
          e164Target,
          channel,
          purpose,
          sha256(code),
          env.OTP_MAX_ATTEMPTS,
          expiresAt.toISOString(),
          challengeUserId,
        ]
      );
      return {
        channel,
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
      `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        generatePrefixedId('OTP'),
        normalizedTarget,
        channel,
        purpose,
        sha256(code),
        env.OTP_MAX_ATTEMPTS,
        expiresAt.toISOString(),
        challengeUserId,
      ]
    );
    return {
      channel,
      target: normalizedTarget,
      expiresAtIso: expiresAt.toISOString(),
      delivered: false,
      provider: 'dev-local',
      codeLength: 4,
      resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
      devOtpCode: code,
    };
  }

  // Email OTP
  const code = generateFourDigitOtp();
  const delivered = await sendEmailOtp(normalizedTarget, code);
  await query(
    `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, max_attempts, expires_at, user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      generatePrefixedId('OTP'),
      normalizedTarget,
      channel,
      purpose,
      sha256(code),
      env.OTP_MAX_ATTEMPTS,
      expiresAt.toISOString(),
      challengeUserId,
    ]
  );

  return {
    channel,
    target: normalizedTarget,
    expiresAtIso: expiresAt.toISOString(),
    delivered,
    provider: delivered ? 'smtp' : 'dev-local',
    codeLength: 4,
    resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    // Exposed only in non-production environments
    ...(!delivered && env.NODE_ENV !== 'production' ? { devOtpCode: code } : {}),
  };
}

export async function registerUser(input: {
  fullName: string;
  email?: string;
  phone: string;
  password?: string;
  role: AppRole;
}) {
  await verifyMobileNumberExists(input.phone);
  const email = input.email?.trim().toLowerCase() || null;
  const phone = input.phone.trim();

  const conflictChecks: string[] = [];
  const conflictParams: string[] = [];
  if (email) {
    conflictParams.push(email);
    conflictChecks.push(`LOWER(email) = $${conflictParams.length}`);
  }
  if (phone) {
    const phoneCandidates = getPhoneLookupCandidates(phone);
    const startIndex = conflictParams.length + 1;
    conflictParams.push(...phoneCandidates);
    conflictChecks.push(
      `phone IN (${buildInPlaceholders(phoneCandidates.length, startIndex)})`
    );
  }
  const existing = await query<{ id: string }>(
    `SELECT id FROM users WHERE ${conflictChecks.join(' OR ')}`,
    conflictParams
  );
  if (existing.rowCount && existing.rowCount > 0) {
    throw new ConflictError('An account with this email or phone number already exists.');
  }

  const userId = generatePrefixedId('usr');
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  const signupToken =
    input.role === 'customer' && email ? generateOpaqueToken(32) : null;
  const signupTokenExpiry = signupToken
    ? new Date(Date.now() + 30 * 60 * 1000).toISOString()
    : null;

  const createdUser = await withTransaction(async (client) => {
    const userRes = await client.query<UserRow>(
      `INSERT INTO users (
        id, full_name, email, phone, password_hash, role_default,
        signup_token_hash, signup_token_expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        userId,
        input.fullName,
        email,
        phone,
        passwordHash,
        input.role,
        signupToken ? sha256(signupToken) : null,
        signupTokenExpiry,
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

    return userRes.rows[0];
  });

  const smsChallenge =
    input.role === 'captain'
      ? await createOtpChallenge(createdUser.phone!, 'sms', 'signup')
      : undefined;
  const emailChallenge =
    input.role === 'customer' && createdUser.email
      ? await createOtpChallenge(createdUser.email, 'email', 'signup')
      : input.role === 'captain' && createdUser.email
        ? await createOtpChallenge(createdUser.email, 'email', 'signup')
        : undefined;
  const tokens =
    input.role === 'captain' || (input.role === 'customer' && !createdUser.email)
      ? await issueTokens(createdUser, input.role)
      : undefined;

  return {
    user: toCustomerUserDto(createdUser),
    signupOtpRequired: Boolean(signupToken),
    ...(signupToken ? { signupToken } : {}),
    verificationStatus: {
      isPhoneVerified: false,
      isEmailVerified: false,
      signupCompleted: input.role === 'customer' && !createdUser.email,
    },
    ...(tokens ?? {}),
    ...(smsChallenge || emailChallenge
      ? {
          verification: {
            ...(smsChallenge ? { sms: smsChallenge } : {}),
            ...(emailChallenge ? { email: emailChallenge } : {}),
          },
        }
      : {}),
  };
}

export async function updateSignupEmail(signupToken: string, requestedEmail: string) {
  const userRes = await query<UserRow>(
    `SELECT * FROM users
     WHERE signup_token_hash = $1
       AND signup_token_expires_at > NOW()
       AND role_default = 'customer'`,
    [sha256(signupToken)]
  );
  const user = userRes.rows[0];
  if (!user) {
    throw new UnauthorizedError('This signup session has expired. Start signup again.', 'SIGNUP_SESSION_EXPIRED');
  }
  if (user.is_phone_verified && (!user.email || user.is_email_verified)) {
    throw new ConflictError('Signup is already complete; update email from your customer profile.');
  }

  const email = requestedEmail.trim().toLowerCase() || null;
  if (!email && user.is_phone_verified) {
    throw new ConflictError('Email cannot be removed after phone verification has completed signup.');
  }

  if (email && email !== user.email) {
    const duplicate = await query<{ id: string }>(
      'SELECT id FROM users WHERE LOWER(email) = $1 AND id <> $2',
      [email, user.id]
    );
    if (duplicate.rowCount && duplicate.rowCount > 0) {
      throw new ConflictError('This email address is already registered.');
    }

    await query(
      'UPDATE users SET email = $1, is_email_verified = FALSE, updated_at = NOW() WHERE id = $2',
      [email, user.id]
    );
  } else if (!email && user.email) {
    await query(
      'UPDATE users SET email = NULL, is_email_verified = FALSE, updated_at = NOW() WHERE id = $1',
      [user.id]
    );
  }

  const verification = email
    ? await createOtpChallenge(email, 'email', 'signup')
    : undefined;
  return {
    email,
    ...(verification ? { verification } : {}),
  };
}

export async function loginUser(input: {
  identifier: string;
  password: string;
  role: AppRole;
}) {
  const normalized = normalizeAuthIdentifier(input.identifier);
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
  if (user.role_default !== input.role) {
    throw new ForbiddenError('This account is not registered for this role.', 'ROLE_FORBIDDEN');
  }

  if (!user.password_hash) {
    throw new UnauthorizedError(
      'This account uses Google/Apple sign-in and does not have a password yet. Sign in with OAuth or reset your password.',
      'PASSWORD_NOT_SET'
    );
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    throw new UnauthorizedError('Invalid credentials.');
  }

  if (
    input.role === 'customer' &&
    (user.signup_token_hash ||
      (normalized.includes('@') && user.email && !user.is_email_verified))
  ) {
    throw new AppError(
      403,
      normalized.includes('@') ? 'EMAIL_NOT_VERIFIED' : 'SIGNUP_EMAIL_VERIFICATION_REQUIRED',
      'Verify your email address to complete signup before signing in.',
      {
        isPhoneVerified: user.is_phone_verified,
        isEmailVerified: user.is_email_verified,
        phone: user.phone,
        email: user.email,
      }
    );
  }

  if (input.role === 'captain') {
    const pendingChannels: Array<'sms' | 'email'> = [];
    if (user.phone && !user.is_phone_verified) pendingChannels.push('sms');
    if (user.email && !user.is_email_verified) pendingChannels.push('email');
    if (pendingChannels.length > 0) {
      throw new AppError(
        403,
        'SIGNUP_OTP_VERIFICATION_REQUIRED',
        'Please complete mobile and email OTP verification before signing in.',
        {
          pendingChannels,
          isPhoneVerified: user.is_phone_verified,
          isEmailVerified: user.is_email_verified,
          phone: user.phone,
          email: user.email,
        }
      );
    }
  }

  let riderProfile: Record<string, unknown> | null = null;
  if (input.role === 'captain') {
    const rpRes = await query(
      'SELECT * FROM rider_profiles WHERE user_id = $1',
      [user.id]
    );
    if (rpRes.rowCount === 0) {
      throw new ForbiddenError(
        'Captain profile not found. Complete Captain onboarding before signing in as Captain.'
      );
    }
    riderProfile = rpRes.rows[0];
  }

  const tokens = await issueTokens(user, input.role);
  return {
    user: { ...toCustomerUserDto(user), role: input.role },
    ...(riderProfile ? { riderProfile } : {}),
    ...tokens,
  };
}

export async function oauthSignIn(input: {
  provider: OAuthProvider;
  idToken: string;
  authorizationCode?: string;
  email?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  phone?: string;
  role: AppRole;
}) {
  const profile = await verifyOAuthIdToken({
    provider: input.provider,
    idToken: input.idToken,
    emailHint: input.email,
    fullNameHint: input.fullName,
    firstNameHint: input.firstName,
    lastNameHint: input.lastName,
    avatarUrlHint: input.avatarUrl,
  });

  const providerCol = input.provider === 'google' ? 'google_id' : 'apple_id';
  const byProvider = await query<UserRow>(`SELECT * FROM users WHERE ${providerCol} = $1`, [
    profile.providerUserId,
  ]);

  let user = byProvider.rows[0];
  if (!user && profile.email) {
    const byEmail = await query<UserRow>('SELECT * FROM users WHERE LOWER(email) = $1', [
      profile.email,
    ]);
    user = byEmail.rows[0];
  }

  let isNewUser = false;
  if (user) {
    if (input.phone && user.phone && user.phone !== input.phone) {
      throw new ConflictError('An account with a different phone number is already linked to this email.');
    }
    if (input.phone && !user.phone) {
      const candidates = getPhoneLookupCandidates(input.phone);
      const phoneConflict = await query<{ id: string }>(
        `SELECT id FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)}) AND id <> $${candidates.length + 1}`,
        [...candidates, user.id]
      );
      if (phoneConflict.rowCount && phoneConflict.rowCount > 0) {
        throw new ConflictError('This phone number is already linked to another account.');
      }
    }

    const updatedRes = await query<UserRow>(
      `UPDATE users SET
         google_id = COALESCE(google_id, $1),
         apple_id = COALESCE(apple_id, $2),
         is_email_verified = is_email_verified OR $3,
         avatar_url = COALESCE(avatar_url, $4),
         phone = COALESCE(phone, $5),
         updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        input.provider === 'google' ? profile.providerUserId : null,
        input.provider === 'apple' ? profile.providerUserId : null,
        profile.emailVerified,
        profile.avatarUrl ?? null,
        input.phone ?? null,
        user.id,
      ]
    );
    user = updatedRes.rows[0];
  } else {
    if (!profile.email) {
      throw new BadRequestError(
        `Email address is required for ${input.provider} sign-up.`,
        undefined,
        'OAUTH_EMAIL_REQUIRED'
      );
    }

    if (input.phone) {
      const candidates = getPhoneLookupCandidates(input.phone);
      const phoneConflict = await query<{ id: string }>(
        `SELECT id FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})`,
        candidates
      );
      if (phoneConflict.rowCount && phoneConflict.rowCount > 0) {
        throw new ConflictError('An account with this phone number already exists.');
      }
    }

    isNewUser = true;
    const userId = generatePrefixedId('usr');
    const derivedName =
      profile.fullName ??
      ([profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
        profile.email?.split('@')[0] ||
        'Customer');

    user = await withTransaction(async (client) => {
      const inserted = await client.query<UserRow>(
        `INSERT INTO users (
          id, full_name, email, phone, password_hash, auth_provider, google_id, apple_id,
          role_default, is_email_verified, is_phone_verified, avatar_url
        ) VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8, $9, FALSE, $10)
        RETURNING *`,
        [
          userId,
          derivedName,
          profile.email,
          input.phone ?? null,
          input.provider,
          input.provider === 'google' ? profile.providerUserId : null,
          input.provider === 'apple' ? profile.providerUserId : null,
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

  const otpVerification =
    input.phone && !user.is_phone_verified
      ? await createOtpChallenge(input.phone, 'sms', 'signup')
      : undefined;

  const tokens = await issueTokens(user, input.role);
  return {
    isNewUser,
    provider: input.provider,
    user: toCustomerUserDto(user),
    requiresPhoneVerification: !user.is_phone_verified,
    ...(otpVerification ? { otpVerification } : {}),
    ...tokens,
  };
}

export async function sendOtpChallenge(input: {
  target: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  if (input.purpose === 'login') {
    throw new BadRequestError('Customer login requires a password.');
  }
  return createOtpChallenge(input.target, input.channel, input.purpose);
}

export async function verifyOtpChallenge(input: {
  target: string;
  code: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  if (input.purpose === 'login') {
    throw new BadRequestError('Customer login requires a password.');
  }

  const normalizedTarget = normalizeAuthIdentifier(input.target);
  const challengeRes = await (async () => {
    if (input.channel === 'sms') {
      const candidates = getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase());
      return query<{
        id: string;
        user_id: string | null;
        code_hash: string;
        attempts: number;
        max_attempts: number;
        expires_at: string;
        verified_at: string | null;
      }>(
        `SELECT * FROM otp_challenges
         WHERE LOWER(target) IN (${buildInPlaceholders(candidates.length, 1)})
           AND channel = $${candidates.length + 1}
           AND purpose = $${candidates.length + 2}
         ORDER BY created_at DESC LIMIT 1`,
        [...candidates, input.channel, input.purpose]
      );
    }
    return query<{
      id: string;
      user_id: string | null;
      code_hash: string;
      attempts: number;
      max_attempts: number;
      expires_at: string;
      verified_at: string | null;
    }>(
      `SELECT * FROM otp_challenges
       WHERE LOWER(target) = $1 AND channel = $2 AND purpose = $3
       ORDER BY created_at DESC LIMIT 1`,
      [normalizedTarget, input.channel, input.purpose]
    );
  })();

  const challenge = challengeRes.rows[0];
  if (!challenge) {
    throw new NotFoundError('No active verification challenge found for this target.');
  }
  if (input.purpose === 'signup') {
    const associatedAccount = input.channel === 'email'
      ? await query<{ id: string }>(
          `SELECT id FROM users
           WHERE ${challenge.user_id ? 'id = $1 AND ' : ''}LOWER(email) = $${challenge.user_id ? '2' : '1'}`,
          challenge.user_id ? [challenge.user_id, normalizedTarget] : [normalizedTarget]
        )
      : await query<{ id: string }>(
          `SELECT id FROM users
           WHERE ${challenge.user_id ? 'id = $1 AND ' : ''}phone IN (${buildInPlaceholders(
             getPhoneLookupCandidates(normalizedTarget).length,
             challenge.user_id ? 2 : 1
           )})`,
          [
            ...(challenge.user_id ? [challenge.user_id] : []),
            ...getPhoneLookupCandidates(normalizedTarget),
          ]
        );
    if (associatedAccount.rowCount === 0) {
      throw new NotFoundError(
        'This verification code no longer matches the signup contact details.',
        'SIGNUP_CONTACT_NOT_FOUND'
      );
    }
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

  if (input.channel === 'email' && !/^\d{4}$/.test(input.code.trim())) {
    throw new BadRequestError('Enter a valid 4-digit email OTP code.');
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

  let updatedUser: UserRow | undefined;
  if (input.purpose !== 'reset') {
    if (input.channel === 'sms') {
      const candidates = getPhoneLookupCandidates(normalizedTarget);
      const upd = await query<UserRow>(
        `UPDATE users SET is_phone_verified = TRUE, updated_at = NOW()
         WHERE ${challenge.user_id ? `id = $1 AND phone IN (${buildInPlaceholders(candidates.length, 2)})` : `phone IN (${buildInPlaceholders(candidates.length, 1)})`}
         RETURNING *`,
        challenge.user_id ? [challenge.user_id, ...candidates] : candidates
      );
      updatedUser = upd.rows[0];
    } else {
      const upd = await query<UserRow>(
        `UPDATE users SET is_email_verified = TRUE, updated_at = NOW()
         WHERE ${challenge.user_id ? 'id = $1 AND LOWER(email) = $2' : 'LOWER(email) = $1'}
         RETURNING *`,
        challenge.user_id ? [challenge.user_id, normalizedTarget] : [normalizedTarget]
      );
      updatedUser = upd.rows[0];
    }
  }

  const isPhoneVerified = updatedUser?.is_phone_verified ?? input.channel === 'sms';
  const isEmailVerified = updatedUser?.is_email_verified ?? input.channel === 'email';
  const signupCompleted =
    updatedUser?.role_default === 'customer'
      ? !updatedUser.email || isEmailVerified
      : isPhoneVerified && isEmailVerified;

  if (input.purpose === 'signup' && signupCompleted && updatedUser?.role_default === 'customer') {
    const tokens = await issueTokens(updatedUser, 'customer');
    await query(
      'UPDATE users SET signup_token_hash = NULL, signup_token_expires_at = NULL WHERE id = $1',
      [updatedUser.id]
    );
    return {
      verified: true,
      channel: input.channel,
      target: input.target,
      verificationStatus: {
        isPhoneVerified,
        isEmailVerified,
        signupCompleted,
      },
      user: toCustomerUserDto(updatedUser),
      ...tokens,
    };
  }

  return {
    verified: true,
    channel: input.channel,
    target: input.target,
    verificationStatus: {
      isPhoneVerified,
      isEmailVerified,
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
  let verificationStatus = {
    isPhoneVerified: false,
    isEmailVerified: false,
    signupCompleted: false,
  };

  if (input.phone && input.smsCode) {
    const smsRes = await verifyOtpChallenge({
      target: input.phone,
      code: input.smsCode,
      channel: 'sms',
      purpose: 'signup',
    });
    verificationStatus = smsRes.verificationStatus;
  }

  if (input.email && input.emailCode) {
    const emailRes = await verifyOtpChallenge({
      target: input.email,
      code: input.emailCode,
      channel: 'email',
      purpose: 'signup',
    });
    verificationStatus = emailRes.verificationStatus;
  }

  return {
    verified: true,
    verificationStatus,
  };
}

export async function getOtpVerificationStatus(input: {
  target: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  const normalizedTarget = normalizeAuthIdentifier(input.target);
  const res = await (async () => {
    if (input.channel === 'sms') {
      const candidates = getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase());
      return query<{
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
    }
    return query<{
      expires_at: string;
      verified_at: string | null;
      created_at: string;
    }>(
      `SELECT expires_at, verified_at, created_at FROM otp_challenges
       WHERE LOWER(target) = $1 AND channel = $2 AND purpose = $3
       ORDER BY created_at DESC LIMIT 1`,
      [normalizedTarget, input.channel, input.purpose]
    );
  })();

  const challenge = res.rows[0];
  if (!challenge) {
    return {
      channel: input.channel,
      hasActiveChallenge: false,
      verified: false,
      expired: false,
      resendAvailableInSeconds: 0,
      codeLength: input.channel === 'sms' && isTwilioVerifyConfigured() ? 6 : 4,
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
    codeLength: input.channel === 'sms' && isTwilioVerifyConfigured() ? 6 : 4,
  };
}

export async function requestPasswordReset(target: string) {
  const normalized = normalizeAuthIdentifier(target);
  const wantsSms = !normalized.includes('@');
  const channel: 'email' | 'sms' = wantsSms ? 'sms' : 'email';
  const expectedCodeLength = channel === 'sms' && isTwilioVerifyConfigured() ? 6 : 4;

  const userRes = await (async () => {
    if (!wantsSms) {
      return query<{ id: string; email: string; phone: string | null }>(
        'SELECT id, email, phone FROM users WHERE LOWER(email) = $1',
        [normalized]
      );
    }
    const candidates = getPhoneLookupCandidates(normalized);
    return query<{ id: string; email: string; phone: string | null }>(
      `SELECT id, email, phone FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})`,
      candidates
    );
  })();

  const user = userRes.rows[0];
  if (!user || (channel === 'sms' && !user.phone)) {
    // Avoid user enumeration while preserving deterministic response format
    return {
      sent: true,
      channel,
      codeLength: expectedCodeLength,
      resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
      message: 'If an account matches this contact, a password reset code has been dispatched.',
    };
  }

  const challenge = await createOtpChallenge(
    channel === 'email' ? user.email : user.phone!,
    channel,
    'reset'
  );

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
  const channel: 'email' | 'sms' = input.target.includes('@') ? 'email' : 'sms';
  if (channel === 'email' && !/^\d{4}$/.test(input.code.trim())) {
    throw new BadRequestError('Enter the 4-digit reset code.');
  }

  await verifyOtpChallenge({
    target: input.target,
    code: input.code,
    channel,
    purpose: 'reset',
  });

  const normalized = normalizeAuthIdentifier(input.target);
  const passwordHash = await hashPassword(input.newPassword);
  const updated = await (async () => {
    if (normalized.includes('@')) {
      return query<{ id: string }>(
        'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE LOWER(email) = $2 RETURNING id',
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

  await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
    updated.rows[0].id,
  ]);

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
