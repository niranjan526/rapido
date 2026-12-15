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
  BadRequestError,
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../utils/errors.js';

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  password_hash: string;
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
  const code = generateFourDigitOtp();
  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  await query(
    `INSERT INTO otp_challenges (id, target, channel, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [generatePrefixedId('OTP'), target.trim().toLowerCase(), channel, purpose, sha256(code), expiresAt.toISOString()]
  );

  return {
    channel,
    target,
    expiresAtIso: expiresAt.toISOString(),
    // Exposed only in non-production environments for automated QA / dev convenience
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
  const existing = await query<{ id: string }>(
    'SELECT id FROM users WHERE email = $1 OR phone = $2',
    [input.email.toLowerCase(), input.phone]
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

  const smsChallenge = await createOtpChallenge(createdUser.phone, 'sms', 'signup');
  const emailChallenge = await createOtpChallenge(createdUser.email, 'email', 'signup');
  const tokens = await issueTokens(createdUser, input.role);

  return {
    user: toCustomerUserDto(createdUser),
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
  const normalized = input.identifier.trim().toLowerCase().replace(/[\s-]/g, '');
  const userRes = await query<UserRow>(
    'SELECT * FROM users WHERE LOWER(email) = $1 OR phone = $1',
    [normalized]
  );

  const user = userRes.rows[0];
  if (!user) {
    throw new UnauthorizedError('Invalid credentials.');
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    throw new UnauthorizedError('Invalid credentials.');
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
  provider: 'google' | 'apple';
  idToken: string;
  email?: string;
  fullName?: string;
  role: AppRole;
}) {
  const resolvedEmail = (input.email ?? `${input.provider}.${sha256(input.idToken).slice(0, 10)}@oauth.ultrarapido.in`).toLowerCase();
  const existing = await query<UserRow>('SELECT * FROM users WHERE email = $1', [resolvedEmail]);

  let user = existing.rows[0];
  if (!user) {
    const userId = generatePrefixedId('usr');
    const placeholderPhone = `9${String(Date.now()).slice(-9)}`;
    const passHash = await hashPassword(generateOpaqueToken(16));

    user = await withTransaction(async (client) => {
      const inserted = await client.query<UserRow>(
        `INSERT INTO users (
          id, full_name, email, phone, password_hash, role_default, is_email_verified
        ) VALUES ($1, $2, $3, $4, $5, $6, TRUE)
        RETURNING *`,
        [
          userId,
          input.fullName ?? 'Ultra Rapido User',
          resolvedEmail,
          placeholderPhone,
          passHash,
          input.role,
        ]
      );
      await client.query('INSERT INTO user_settings (user_id) VALUES ($1)', [userId]);
      await client.query(
        `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
         VALUES ($1, $2, 'customer', 0)`,
        [generatePrefixedId('wal'), userId]
      );
      return inserted.rows[0];
    });
  }

  const tokens = await issueTokens(user, input.role);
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
  return createOtpChallenge(input.target, input.channel, input.purpose);
}

export async function verifyOtpChallenge(input: {
  target: string;
  code: string;
  channel: 'sms' | 'email';
  purpose: 'signup' | 'login' | 'reset';
}) {
  const normalizedTarget = input.target.trim().toLowerCase().replace(/[\s-]/g, '');
  const challengeRes = await query<{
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

  if (input.channel === 'sms') {
    await query('UPDATE users SET is_phone_verified = TRUE, updated_at = NOW() WHERE phone = $1', [
      normalizedTarget,
    ]);
  } else {
    await query('UPDATE users SET is_email_verified = TRUE, updated_at = NOW() WHERE LOWER(email) = $1', [
      normalizedTarget,
    ]);
  }

  return {
    verified: true,
    channel: input.channel,
    target: input.target,
  };
}

export async function requestPasswordReset(target: string) {
  const normalized = target.trim().toLowerCase().replace(/[\s-]/g, '');
  const userRes = await query<{ id: string; email: string; phone: string }>(
    'SELECT id, email, phone FROM users WHERE LOWER(email) = $1 OR phone = $1',
    [normalized]
  );

  const user = userRes.rows[0];
  const channel: 'email' | 'sms' = normalized.includes('@') ? 'email' : 'sms';
  if (!user) {
    // Avoid user enumeration while preserving deterministic response format
    return {
      sent: true,
      channel,
      message: 'If an account matches this contact, a password reset code has been dispatched.',
    };
  }

  const challenge = await createOtpChallenge(
    channel === 'email' ? user.email : user.phone,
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

  const normalized = input.target.trim().toLowerCase().replace(/[\s-]/g, '');
  const passwordHash = await hashPassword(input.newPassword);
  const updated = await query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE LOWER(email) = $2 OR phone = $2',
    [passwordHash, normalized]
  );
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
