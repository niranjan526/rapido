import { env } from '../config/env.js';
import { AppError, BadRequestError, GoneError, TooManyRequestsError } from './errors.js';

const OBVIOUS_DUMMY_NUMBERS = new Set([
  '1234567890',
  '0123456789',
  '0987654321',
  '1234512345',
  '9999999999',
]);

function isDummyDigits(digits: string): boolean {
  if (/^(\d)\1+$/.test(digits)) {
    return true;
  }
  const lastTen = digits.slice(-10);
  return OBVIOUS_DUMMY_NUMBERS.has(digits) || OBVIOUS_DUMMY_NUMBERS.has(lastTen);
}

export function isPlausibleMobileNumber(rawPhone: string): boolean {
  const cleaned = rawPhone.trim().replace(/[\s-]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return false;

  // Bare 10-digit Indian mobile number or +91 prefixed 10-digit mobile number
  if (!cleaned.startsWith('+') && digits.length === 10) {
    return /^[6-9]\d{9}$/.test(digits) && !isDummyDigits(digits);
  }
  if (cleaned.startsWith('+91')) {
    const national = digits.slice(2);
    return national.length === 10 && /^[6-9]\d{9}$/.test(national) && !isDummyDigits(national);
  }

  // International E.164 numbers (+countryCode + national digits)
  return /^\+[1-9]\d{7,14}$/.test(cleaned) && !isDummyDigits(digits);
}

export function normalizeAuthIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  return trimmed.replace(/[\s-]/g, '');
}

/**
 * Generates equivalent phone lookup candidates (stripped, digits-only, bare 10-digit,
 * and +91/91-prefixed forms for Indian mobile numbers) so login/OTP lookups work
 * consistently whether stored with or without a country code.
 */
export function getPhoneLookupCandidates(rawPhone: string): string[] {
  const cleaned = rawPhone.trim().replace(/[\s-]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  const candidates = new Set<string>();
  if (cleaned) candidates.add(cleaned);
  if (digits) candidates.add(digits);
  if (digits.length === 10) {
    candidates.add(`+91${digits}`);
    candidates.add(`91${digits}`);
  } else if (digits.length === 12 && digits.startsWith('91')) {
    candidates.add(digits.slice(2));
    candidates.add(`+${digits}`);
  }
  return Array.from(candidates);
}

export function buildInPlaceholders(count: number, startIndex = 1): string {
  return Array.from({ length: count }, (_, idx) => `$${startIndex + idx}`).join(', ');
}

export function normalizeToE164(rawPhone: string): string {
  const cleaned = rawPhone.trim().replace(/[\s-]/g, '');
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  return `+${digits}`;
}

/**
 * Validates format/anti-dummy rules and, when TWILIO_LOOKUP_ENABLED=true,
 * verifies with Twilio Lookup v2 that the phone number actually exists and is not a landline.
 */
export async function verifyMobileNumberExists(rawPhone: string): Promise<void> {
  if (!isPlausibleMobileNumber(rawPhone)) {
    throw new BadRequestError(
      'Enter a valid, active mobile number. Dummy, repeated, or invalid mobile numbers are rejected.'
    );
  }

  if (!env.TWILIO_LOOKUP_ENABLED) {
    return;
  }

  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) {
    throw new BadRequestError(
      'Phone existence lookup is enabled (TWILIO_LOOKUP_ENABLED=true) but Twilio credentials are missing.'
    );
  }

  const e164 = normalizeToE164(rawPhone);
  const auth = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
  ).toString('base64');

  const response = await fetch(
    `https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(
      e164
    )}?Fields=line_type_intelligence`,
    {
      method: 'GET',
      headers: {
        Authorization: `Basic ${auth}`,
      },
    }
  );

  if (response.status === 404) {
    throw new BadRequestError(
      'This mobile number does not exist or cannot be reached.'
    );
  }

  const data = (await response.json().catch(() => ({}))) as {
    valid?: boolean;
    line_type_intelligence?: { type?: string };
    message?: string;
  };

  if (!response.ok || data.valid === false) {
    throw new BadRequestError(
      data.message || 'This mobile number is invalid or unreachable.'
    );
  }

  const lineType = data.line_type_intelligence?.type?.toLowerCase();
  if (lineType === 'landline') {
    throw new BadRequestError(
      'Landline numbers cannot receive SMS OTPs. Please enter an active mobile number.'
    );
  }
}

export function isTwilioVerifyConfigured(): boolean {
  return Boolean(
    env.TWILIO_ACCOUNT_SID &&
      env.TWILIO_AUTH_TOKEN &&
      env.TWILIO_VERIFY_SERVICE_SID
  );
}

export function isTwilioProgrammableSmsConfigured(): boolean {
  return Boolean(
    env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER
  );
}

/**
 * Starts an SMS OTP verification via Twilio Verify API (v2).
 * Never logs or returns OTP codes or Twilio credentials.
 */
export async function startTwilioVerifySms(rawPhone: string): Promise<{
  delivered: true;
  provider: 'twilio-verify';
  sid?: string;
  status: string;
  codeLength: number;
}> {
  if (!isPlausibleMobileNumber(rawPhone)) {
    throw new BadRequestError(
      'Enter a valid, active mobile number. Dummy, repeated, or invalid mobile numbers are rejected.'
    );
  }
  if (!isTwilioVerifyConfigured()) {
    throw new AppError(
      503,
      'SMS_PROVIDER_NOT_CONFIGURED',
      'SMS OTP delivery is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID.'
    );
  }

  const e164 = normalizeToE164(rawPhone);
  const auth = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
  ).toString('base64');
  const body = new URLSearchParams({
    To: e164,
    Channel: 'sms',
  });

  let response: Response;
  try {
    response = await fetch(
      `https://verify.twilio.com/v2/Services/${encodeURIComponent(
        env.TWILIO_VERIFY_SERVICE_SID
      )}/Verifications`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );
  } catch {
    throw new AppError(
      502,
      'SMS_DELIVERY_FAILED',
      'Unable to reach SMS verification provider. Please try again shortly.'
    );
  }

  const data = (await response.json().catch(() => ({}))) as {
    sid?: string;
    status?: string;
    code?: number;
    message?: string;
  };

  if (!response.ok) {
    if (response.status === 429 || data.code === 60203 || data.code === 20429) {
      throw new TooManyRequestsError(
        'OTP resend limit reached. Please wait before requesting another code.',
        { retryAfterSeconds: env.OTP_RESEND_COOLDOWN_SECONDS }
      );
    }
    if (
      response.status === 400 &&
      (data.code === 60200 || data.code === 60205 || data.code === 21211 || data.code === 60212)
    ) {
      throw new BadRequestError(
        'Enter a valid mobile number capable of receiving SMS OTPs.'
      );
    }
    throw new AppError(
      502,
      'SMS_DELIVERY_FAILED',
      data.message || 'Unable to deliver SMS OTP right now. Please try again.'
    );
  }

  return {
    delivered: true,
    provider: 'twilio-verify',
    sid: data.sid,
    status: data.status || 'pending',
    codeLength: 6,
  };
}

/**
 * Checks a user-entered SMS OTP code against Twilio Verify API (v2).
 * Only status === 'approved' (and valid !== false) is accepted as verified.
 */
export async function checkTwilioVerifySms(
  rawPhone: string,
  code: string
): Promise<{ approved: boolean; status: string }> {
  const cleanedCode = code.trim();
  if (!/^\d{4,8}$/.test(cleanedCode)) {
    throw new BadRequestError('Enter a valid verification code.');
  }
  if (!isTwilioVerifyConfigured()) {
    throw new AppError(
      503,
      'SMS_PROVIDER_NOT_CONFIGURED',
      'SMS OTP verification is not configured on the server.'
    );
  }

  const e164 = normalizeToE164(rawPhone);
  const auth = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
  ).toString('base64');
  const body = new URLSearchParams({
    To: e164,
    Code: cleanedCode,
  });

  let response: Response;
  try {
    response = await fetch(
      `https://verify.twilio.com/v2/Services/${encodeURIComponent(
        env.TWILIO_VERIFY_SERVICE_SID
      )}/VerificationCheck`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );
  } catch {
    throw new AppError(
      502,
      'SMS_VERIFY_FAILED',
      'Unable to reach SMS verification provider. Please try again shortly.'
    );
  }

  const data = (await response.json().catch(() => ({}))) as {
    status?: string;
    valid?: boolean;
    code?: number;
    message?: string;
  };

  if (response.status === 404 || data.code === 20404) {
    throw new GoneError(
      'Verification code has expired or was already used. Please request a new OTP.'
    );
  }
  if (response.status === 429 || data.code === 60202 || data.code === 20429) {
    throw new TooManyRequestsError(
      'Maximum verification attempts exceeded. Please request a new OTP.'
    );
  }
  if (!response.ok) {
    throw new AppError(
      502,
      'SMS_VERIFY_FAILED',
      data.message || 'Unable to verify SMS OTP right now. Please try again.'
    );
  }

  const status = data.status || 'pending';
  return {
    approved: status === 'approved' && data.valid !== false,
    status,
  };
}

export async function dispatchSmsOtp(
  rawPhone: string,
  code: string
): Promise<{ delivered: boolean; provider: string }> {
  if (
    !env.TWILIO_ACCOUNT_SID ||
    !env.TWILIO_AUTH_TOKEN ||
    !env.TWILIO_FROM_NUMBER
  ) {
    if (env.STRICT_PHONE_DELIVERY) {
      throw new BadRequestError(
        'Real SMS delivery is required (STRICT_PHONE_DELIVERY=true), but Twilio credentials are not configured.'
      );
    }
    return { delivered: false, provider: 'dev-local' };
  }

  const e164 = normalizeToE164(rawPhone);
  const body = new URLSearchParams({
    To: e164,
    From: env.TWILIO_FROM_NUMBER,
    Body: `Your Ultra Rapido verification code is ${code}. Valid for ${env.OTP_EXPIRY_MINUTES} minutes.`,
  });

  const auth = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
  ).toString('base64');

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      env.TWILIO_ACCOUNT_SID
    )}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    }
  );

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new BadRequestError(
      errPayload.message ||
        'Unable to deliver SMS OTP to this mobile number. Verify the number is active.'
    );
  }

  return { delivered: true, provider: 'twilio' };
}
