import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export interface VerifiedFirebaseProfile {
  uid: string;
  phoneNumber?: string;
  email?: string;
  emailVerified: boolean;
  fullName?: string;
  avatarUrl?: string;
  signInProvider?: string;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  auth_time?: number;
  sub?: string;
  user_id?: string;
  exp?: number;
  email?: string;
  email_verified?: boolean;
  phone_number?: string;
  name?: string;
  picture?: string;
  firebase?: {
    sign_in_provider?: string;
  };
}

interface JsonWebKeyWithMeta {
  kty: string;
  n?: string;
  e?: string;
  kid?: string;
  alg?: string;
  use?: string;
  [key: string]: unknown;
}

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let cachedKeys: { expiresAt: number; keys: JsonWebKeyWithMeta[] } | null = null;

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

async function fetchFirebaseJwks(): Promise<JsonWebKeyWithMeta[]> {
  if (cachedKeys && cachedKeys.expiresAt > Date.now()) {
    return cachedKeys.keys;
  }
  const res = await fetch(FIREBASE_JWKS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase JWKS: ${res.status}`);
  }
  const data = (await res.json()) as { keys?: JsonWebKeyWithMeta[] };
  const keys = data.keys ?? [];
  cachedKeys = { keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  return keys;
}

function verifyRs256Signature(
  signingInput: string,
  signatureB64Url: string,
  jwk: JsonWebKeyWithMeta
): boolean {
  const publicKey = crypto.createPublicKey({
    key: jwk as unknown as crypto.JsonWebKeyInput['key'],
    format: 'jwk',
  });
  const signature = Buffer.from(
    signatureB64Url.replace(/-/g, '+').replace(/_/g, '/'),
    'base64'
  );
  return crypto.verify(
    'RSA-SHA256',
    Buffer.from(signingInput, 'utf8'),
    publicKey,
    signature
  );
}

export async function verifyFirebaseIdToken(
  idToken: string,
  hints?: { phoneHint?: string; emailHint?: string; fullNameHint?: string }
): Promise<VerifiedFirebaseProfile> {
  const trimmed = idToken.trim();
  const allowDevTokens =
    env.NODE_ENV !== 'production' && env.OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS;

  if (trimmed.startsWith('dev-firebase:')) {
    if (!allowDevTokens) {
      throw new AppError(
        401,
        'FIREBASE_DEV_TOKEN_DISABLED',
        'Development Firebase tokens are disabled in production.'
      );
    }
    const raw = trimmed.slice('dev-firebase:'.length).trim();
    const parts = raw.split('|');
    const uid = parts[0]?.trim() || `fb-dev-${Date.now()}`;
    const phonePart = parts.find((p) => p.startsWith('phone='))?.slice('phone='.length);
    const emailPart = parts.find((p) => p.startsWith('email='))?.slice('email='.length);
    return {
      uid,
      phoneNumber: phonePart ?? hints?.phoneHint,
      email: (emailPart ?? hints?.emailHint)?.toLowerCase(),
      emailVerified: Boolean(emailPart ?? hints?.emailHint),
      fullName: hints?.fullNameHint,
      signInProvider: phonePart || hints?.phoneHint ? 'phone' : 'google.com',
    };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    throw new AppError(401, 'INVALID_FIREBASE_TOKEN', 'Invalid Firebase ID token format.');
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  let header: JwtHeader;
  let payload: FirebaseJwtPayload;
  try {
    header = decodeBase64UrlJson<JwtHeader>(headerPart);
    payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadPart);
  } catch {
    throw new AppError(401, 'INVALID_FIREBASE_TOKEN', 'Malformed Firebase ID token payload.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === 'number' && payload.exp < nowSec) {
    throw new AppError(401, 'FIREBASE_TOKEN_EXPIRED', 'Firebase ID token has expired.');
  }

  const projectId = env.FIREBASE_PROJECT_ID.trim();
  if (projectId) {
    const expectedIss = `https://securetoken.google.com/${projectId}`;
    if (payload.iss !== expectedIss) {
      throw new AppError(401, 'INVALID_FIREBASE_ISSUER', 'Firebase token issuer mismatch.');
    }
    if (payload.aud !== projectId) {
      throw new AppError(401, 'INVALID_FIREBASE_AUDIENCE', 'Firebase token project audience mismatch.');
    }
  }

  const uid = (payload.sub ?? payload.user_id)?.trim();
  if (!uid) {
    throw new AppError(401, 'INVALID_FIREBASE_TOKEN', 'Firebase token missing user uid.');
  }

  const requireJwks = !allowDevTokens || Boolean(projectId);
  if (requireJwks) {
    try {
      const keys = await fetchFirebaseJwks();
      const matchingKey = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
      if (!matchingKey) {
        if (!allowDevTokens) {
          throw new AppError(401, 'INVALID_FIREBASE_SIGNATURE', 'Matching Firebase signing key not found.');
        }
      } else {
        const ok = verifyRs256Signature(
          `${headerPart}.${payloadPart}`,
          signaturePart,
          matchingKey
        );
        if (!ok) {
          throw new AppError(401, 'INVALID_FIREBASE_SIGNATURE', 'Invalid Firebase ID token signature.');
        }
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (!allowDevTokens) {
        throw new AppError(
          502,
          'FIREBASE_VERIFICATION_FAILED',
          'Could not verify Firebase ID token with Google certificates.'
        );
      }
    }
  }

  return {
    uid,
    phoneNumber: payload.phone_number ?? hints?.phoneHint,
    email: (payload.email ?? hints?.emailHint)?.trim().toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    fullName: (payload.name ?? hints?.fullNameHint)?.trim(),
    avatarUrl: payload.picture?.trim(),
    signInProvider: payload.firebase?.sign_in_provider,
  };
}
