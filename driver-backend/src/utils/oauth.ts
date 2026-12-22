import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export type OAuthProvider = 'google' | 'apple';

export interface VerifiedOAuthProfile {
  provider: OAuthProvider;
  providerUserId: string;
  email?: string;
  emailVerified: boolean;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface JwtPayload {
  sub?: string;
  iss?: string;
  aud?: string | string[];
  exp?: number;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
}

interface JsonWebKeyWithMeta {
  kty: string;
  n?: string;
  e?: string;
  crv?: string;
  x?: string;
  y?: string;
  kid?: string;
  alg?: string;
  use?: string;
  [key: string]: unknown;
}

const jwksCache = new Map<string, { expiresAt: number; keys: JsonWebKeyWithMeta[] }>();

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const raw = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(raw) as T;
}

async function fetchJwks(jwksUrl: string): Promise<JsonWebKeyWithMeta[]> {
  const cached = jwksCache.get(jwksUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.keys;
  }

  const res = await fetch(jwksUrl);
  if (!res.ok) {
    throw new Error(`Failed to fetch JWKS from ${jwksUrl}: ${res.status}`);
  }
  const data = (await res.json()) as { keys?: JsonWebKeyWithMeta[] };
  const keys = data.keys ?? [];
  jwksCache.set(jwksUrl, { keys, expiresAt: Date.now() + 60 * 60 * 1000 });
  return keys;
}

function verifyRs256Signature(signingInput: string, signatureB64Url: string, jwk: JsonWebKeyWithMeta): boolean {
  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signature = Buffer.from(signatureB64Url.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return crypto.verify('RSA-SHA256', Buffer.from(signingInput, 'utf8'), publicKey, signature);
}

function validateAudience(aud: string | string[] | undefined, allowedClientIds: string[]): boolean {
  if (allowedClientIds.length === 0) {
    // Fail closed in production so tokens from arbitrary OAuth client apps are never accepted
    return env.NODE_ENV !== 'production';
  }
  if (!aud) return false;
  const values = Array.isArray(aud) ? aud : [aud];
  return values.some((item) => allowedClientIds.includes(item));
}

export async function verifyOAuthIdToken(input: {
  provider: OAuthProvider;
  idToken: string;
  emailHint?: string;
  fullNameHint?: string;
  firstNameHint?: string;
  lastNameHint?: string;
  avatarUrlHint?: string;
}): Promise<VerifiedOAuthProfile> {
  const { provider, idToken } = input;
  const trimmedToken = idToken.trim();
  const allowDevTokens = env.NODE_ENV !== 'production' && env.OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS;
  const allowedAudiences = (provider === 'google' ? env.GOOGLE_CLIENT_IDS : env.APPLE_CLIENT_IDS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (trimmedToken.startsWith(`dev-${provider}:`)) {
    if (!allowDevTokens) {
      throw new AppError(401, 'OAUTH_DEV_TOKEN_DISABLED', 'Development OAuth tokens are disabled in production');
    }
    const rawSub = trimmedToken.slice(`dev-${provider}:`.length).trim();
    if (!rawSub) {
      throw new AppError(400, 'INVALID_OAUTH_TOKEN', 'Missing subject identifier in dev OAuth token');
    }
    const resolvedEmail = (input.emailHint ?? (rawSub.includes('@') ? rawSub : `${rawSub}@${provider}.rapido.local`))
      .trim()
      .toLowerCase();
    return {
      provider,
      providerUserId: rawSub,
      email: resolvedEmail,
      emailVerified: true,
      fullName: input.fullNameHint?.trim(),
      firstName: input.firstNameHint?.trim(),
      lastName: input.lastNameHint?.trim(),
      avatarUrl: input.avatarUrlHint?.trim(),
    };
  }

  const parts = trimmedToken.split('.');
  if (parts.length !== 3) {
    throw new AppError(401, 'INVALID_OAUTH_TOKEN', `Invalid ${provider} ID token format`);
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  let header: JwtHeader;
  let payload: JwtPayload;
  try {
    header = decodeBase64UrlJson<JwtHeader>(headerPart);
    payload = decodeBase64UrlJson<JwtPayload>(payloadPart);
  } catch {
    throw new AppError(401, 'INVALID_OAUTH_TOKEN', `Malformed ${provider} ID token payload`);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === 'number' && payload.exp < nowSec) {
    throw new AppError(401, 'OAUTH_TOKEN_EXPIRED', `${provider} ID token has expired`);
  }

  const expectedIssuers =
    provider === 'google'
      ? ['https://accounts.google.com', 'accounts.google.com']
      : ['https://appleid.apple.com'];

  if (payload.iss && !expectedIssuers.includes(payload.iss)) {
    throw new AppError(401, 'INVALID_OAUTH_ISSUER', `Invalid ${provider} token issuer`);
  }

  if (!validateAudience(payload.aud, allowedAudiences)) {
    throw new AppError(401, 'INVALID_OAUTH_AUDIENCE', `Invalid ${provider} token audience`);
  }

  const skipTestDevsigJwks =
    env.NODE_ENV === 'test' && allowDevTokens && signaturePart === 'devsig';
  const requireJwksVerification =
    !skipTestDevsigJwks && (!allowDevTokens || allowedAudiences.length > 0);
  if (requireJwksVerification) {
    const jwksUrl =
      provider === 'google'
        ? 'https://www.googleapis.com/oauth2/v3/certs'
        : 'https://appleid.apple.com/auth/keys';
    try {
      const keys = await fetchJwks(jwksUrl);
      const matchingKey = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
      if (!matchingKey) {
        if (!allowDevTokens) {
          throw new AppError(401, 'INVALID_OAUTH_SIGNATURE', 'Matching OAuth signing key not found');
        }
      } else {
        const ok = verifyRs256Signature(`${headerPart}.${payloadPart}`, signaturePart, matchingKey);
        if (!ok) {
          throw new AppError(401, 'INVALID_OAUTH_SIGNATURE', `Invalid ${provider} token signature`);
        }
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (!allowDevTokens) {
        throw new AppError(502, 'OAUTH_VERIFICATION_FAILED', `Could not verify ${provider} ID token with provider`);
      }
    }
  }

  const sub = payload.sub?.trim();
  if (!sub) {
    throw new AppError(401, 'INVALID_OAUTH_TOKEN', `${provider} token missing subject identifier`);
  }

  const email = (payload.email ?? input.emailHint)?.trim().toLowerCase();
  const emailVerified =
    payload.email_verified === true || payload.email_verified === 'true' || provider === 'apple';

  return {
    provider,
    providerUserId: sub,
    email,
    emailVerified,
    fullName: (payload.name ?? input.fullNameHint)?.trim(),
    firstName: (payload.given_name ?? input.firstNameHint)?.trim(),
    lastName: (payload.family_name ?? input.lastNameHint)?.trim(),
    avatarUrl: (payload.picture ?? input.avatarUrlHint)?.trim(),
  };
}
