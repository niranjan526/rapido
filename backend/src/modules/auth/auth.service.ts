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
import {
  buildInPlaceholders,
  dispatchSmsOtp,
  getPhoneLookupCandidates,
  normalizeAuthIdentifier,
  verifyMobileNumberExists,
} from '../../utils/phoneVerification.js';

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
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

async function createOtpChallenge(
  target: string,
  channel: 'sms' | 'email',
  purpose: 'signup' | 'login' | 'reset'
) {
  const normalizedTarget = normalizeAuthIdentifier(target);
  if (channel === 'sms' && purpose === 'signup') {
    await verifyMobileNumberExists(normalizedTarget);
  }

  const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const recentRes = await (async () => {
    if (channel === 'sms') {
      const candidates = getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase());
      return query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM otp_challenges
         WHERE LOWER(target) IN (${buildInPlaceholders(candidates.length, 1)})
           AND channel = $${candidates.length + 1}
           AND purpose = $${candidates.length + 2}
           AND created_at >= $${candidates.length + 3}`,
        [...candidates, channel, purpose, windowStart]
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
      'OTP resend limit reached. Please wait 15 minutes before requesting a new code.'
    );
  }

  const code = generateFourDigitOtp();
  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  let deliveryProvider = 'email';
  let delivered = false;
  if (channel === 'sms') {
    const smsRes = await dispatchSmsOtp(normalizedTarget, code);
    deliveryProvider = smsRes.provider;
    delivered = smsRes.delivered;
  }

  await query(
    `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [generatePrefixedId('OTP'), normalizedTarget, channel, purpose, sha256(code), expiresAt.toISOString()]
  );

  return {
    channel,
    target: normalizedTarget,
    expiresAtIso: expiresAt.toISOString(),
    delivered,
    provider: deliveryProvider,
    // Exposed only in non-production environments when real SMS/email wasn't dispatched
    ...(env.NODE_ENV !== 'production' ? { devOtpCode: code } : {}),
  };
}

export async function registerUser(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: AppRole;
}) {
  await verifyMobileNumberExists(input.phone);

  const phoneCandidates = getPhoneLookupCandidates(input.phone);
  const existing = await query<{ id: string }>(
    `SELECT id FROM users WHERE LOWER(email) = $1 OR phone IN (${buildInPlaceholders(phoneCandidates.length, 2)})`,
    [input.email.toLowerCase(), ...phoneCandidates]
  );
  if (existing.rowCount && existing.rowCount > 0) {
    throw new ConflictError('An account with this email or phone number already exists.');
  }

  const userId = generatePrefixedId('usr');
  const passwordHash = await hashPassword(input.password);

  const createdUser = await withTransaction(async (client) => {
    const userRes = await client.query<UserRow>(
      `INSERT INTO users (id, full_name, email, phone, password_hash, role_default)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [userId, input.fullName, input.email.toLowerCase(), input.phone, passwordHash, input.role]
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

  const smsChallenge = await createOtpChallenge(createdUser.phone!, 'sms', 'signup');
  const emailChallenge = await createOtpChallenge(createdUser.email, 'email', 'signup');
  const tokens = await issueTokens(createdUser, input.role);

  return {
    user: toCustomerUserDto(createdUser),
    signupOtpRequired: true,
    verificationStatus: {
      isPhoneVerified: false,
      isEmailVerified: false,
      signupCompleted: false,
    },
    ...tokens,
    verification: {
      sms: smsChallenge,
      email: emailChallenge,
    },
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

  const pendingChannels: Array<'sms' | 'email'> = [];
  if (!user.is_phone_verified) pendingChannels.push('sms');
  if (!user.is_email_verified) pendingChannels.push('email');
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
      ([profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.email.split('@')[0]);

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
  return createOtpChallenge(input.target, input.channel, input.purpose);
}

export async function verifyOtpChallenge(input: {
  target: string;
  code: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  const normalizedTarget = normalizeAuthIdentifier(input.target);
  const challengeRes = await (async () => {
    if (input.channel === 'sms') {
      const candidates = getPhoneLookupCandidates(normalizedTarget).map((c) => c.toLowerCase());
      return query<{
        id: string;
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
  if (challenge.verified_at) {
    throw new ConflictError('This verification code has already been used.');
  }
  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    throw new GoneError('Verification code has expired. Please request a new code.');
  }
  if (challenge.attempts >= challenge.max_attempts) {
    throw new TooManyRequestsError('Maximum verification attempts exceeded.');
  }

  if (sha256(input.code) !== challenge.code_hash) {
    await query('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1', [challenge.id]);
    const remaining = Math.max(0, challenge.max_attempts - (challenge.attempts + 1));
    throw new BadRequestError(`Incorrect verification code. ${remaining} attempt(s) left.`, {
      attemptsRemaining: remaining,
    });
  }

  await query('UPDATE otp_challenges SET verified_at = NOW() WHERE id = $1', [challenge.id]);

  let updatedUser: UserRow | undefined;
  if (input.channel === 'sms') {
    const candidates = getPhoneLookupCandidates(normalizedTarget);
    const upd = await query<UserRow>(
      `UPDATE users SET is_phone_verified = TRUE, updated_at = NOW()
       WHERE phone IN (${buildInPlaceholders(candidates.length, 1)})
       RETURNING *`,
      candidates
    );
    updatedUser = upd.rows[0];
  } else {
    const upd = await query<UserRow>(
      'UPDATE users SET is_email_verified = TRUE, updated_at = NOW() WHERE LOWER(email) = $1 RETURNING *',
      [normalizedTarget]
    );
    updatedUser = upd.rows[0];
  }

  const isPhoneVerified = updatedUser?.is_phone_verified ?? input.channel === 'sms';
  const isEmailVerified = updatedUser?.is_email_verified ?? input.channel === 'email';

  return {
    verified: true,
    channel: input.channel,
    target: input.target,
    verificationStatus: {
      isPhoneVerified,
      isEmailVerified,
      signupCompleted: isPhoneVerified && isEmailVerified,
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

export async function requestPasswordReset(target: string) {
  const normalized = normalizeAuthIdentifier(target);
  const userRes = await (async () => {
    if (normalized.includes('@')) {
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
  const wantsSms = !normalized.includes('@');
  const channel: 'email' | 'sms' = wantsSms && user?.phone ? 'sms' : 'email';
  if (!user) {
    // Avoid user enumeration while preserving deterministic response format
    return {
      sent: true,
      channel,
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
      return query(
        'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE LOWER(email) = $2',
        [passwordHash, normalized]
      );
    }
    const candidates = getPhoneLookupCandidates(normalized);
    return query(
      `UPDATE users SET password_hash = $1, updated_at = NOW()
       WHERE phone IN (${buildInPlaceholders(candidates.length, 2)})`,
      [passwordHash, ...candidates]
    );
  })();
  if (updated.rowCount === 0) {
    throw new NotFoundError('Account not found.');
  }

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
