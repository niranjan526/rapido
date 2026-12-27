import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const DEFAULT_FIREBASE_PROJECT_ID = 'super-rapido-auth';
const DEFAULT_GOOGLE_CLIENT_IDS =
  '773263489880-00kbaaa45hj4vpuae4j5v1jnughu8q9a.apps.googleusercontent.com,' +
  '773263489880-bfc9tc2dg9i7v99cpp0qh0rptecsaa5g.apps.googleusercontent.com,' +
  '773263489880-ge5k111bf5lirh12t43pm82ott4qahv2.apps.googleusercontent.com';
const DEFAULT_APPLE_CLIENT_IDS = 'com.ultrarapido.app,host.exp.Exponent';

const optionalBool = z
  .string()
  .optional()
  .transform((val) => {
    if (val === undefined || val === '') return undefined;
    return val.toLowerCase() === 'true';
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  DRIVER_API_PREFIX: z.string().default('/api/driver'),
  ADMIN_API_PREFIX: z.string().default('/api/admin'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:8081,http://localhost:19006,http://localhost:3000'),

  DATABASE_URL: z
    .string()
    .default('postgresql://postgres:postgres@localhost:5432/ultra_rapido'),
  DB_POOL_MAX: z.coerce.number().int().positive().default(20),
  DB_SSL: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v.toLowerCase() === 'true'),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('change-this-access-secret-minimum-32-chars-dev'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('change-this-refresh-secret-minimum-32-chars-dev'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

  OTP_EXPIRY_MINUTES: z.coerce.number().int().positive().default(10),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(30),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  RIDE_OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_MAX_RESENDS: z.coerce.number().int().positive().default(5),
  RIDE_REQUEST_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(45),
  GPS_MIN_UPDATE_INTERVAL_MS: z.coerce.number().int().nonnegative().default(2000),

  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('./uploads'),
  STORAGE_PUBLIC_BASE_URL: z.string().default('http://localhost:4000/uploads'),
  MAX_UPLOAD_FILE_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),

  FIREBASE_PROJECT_ID: z.string().optional().default(DEFAULT_FIREBASE_PROJECT_ID),
  GOOGLE_CLIENT_IDS: z.string().optional().default(DEFAULT_GOOGLE_CLIENT_IDS),
  APPLE_CLIENT_IDS: z.string().optional().default(DEFAULT_APPLE_CLIENT_IDS),
  OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS: optionalBool,

  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_VERIFY_SERVICE_SID: z.string().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().optional().default(''),
  TWILIO_LOOKUP_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v.toLowerCase() === 'true'),
  STRICT_PHONE_DELIVERY: optionalBool,

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v.toLowerCase() === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default(''),

  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),
  RAZORPAYX_KEY_ID: z.string().optional().default(''),
  RAZORPAYX_KEY_SECRET: z.string().optional().default(''),
  RAZORPAYX_ACCOUNT_NUMBER: z.string().optional().default(''),
});

const parsed = envSchema.parse(process.env);
const isDevOrTest = parsed.NODE_ENV !== 'production';

function splitCsv(val: string): string[] {
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const resolvedAllowDevOAuth = parsed.OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS ?? isDevOrTest;
const resolvedStrictPhone = parsed.STRICT_PHONE_DELIVERY ?? !isDevOrTest;

export const env = {
  ...parsed,
  OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS: resolvedAllowDevOAuth,
  ALLOW_UNVERIFIED_DEV_OAUTH: resolvedAllowDevOAuth,
  STRICT_PHONE_DELIVERY: resolvedStrictPhone,
  STRICT_PHONE_DELIVERY_EFFECTIVE: resolvedStrictPhone,
  UPLOAD_ABSOLUTE_DIR: path.resolve(process.cwd(), parsed.UPLOAD_DIR),
  CORS_ORIGIN_LIST: splitCsv(parsed.CORS_ORIGINS),
  GOOGLE_CLIENT_ID_LIST: splitCsv(parsed.GOOGLE_CLIENT_IDS || DEFAULT_GOOGLE_CLIENT_IDS),
  APPLE_CLIENT_ID_LIST: splitCsv(parsed.APPLE_CLIENT_IDS || DEFAULT_APPLE_CLIENT_IDS),
  FIREBASE_PROJECT_ID: parsed.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID,
  HAS_TWILIO_VERIFY: Boolean(
    parsed.TWILIO_ACCOUNT_SID &&
      parsed.TWILIO_AUTH_TOKEN &&
      parsed.TWILIO_VERIFY_SERVICE_SID
  ),
  HAS_TWILIO_SMS: Boolean(
    parsed.TWILIO_ACCOUNT_SID &&
      parsed.TWILIO_AUTH_TOKEN &&
      parsed.TWILIO_FROM_NUMBER
  ),
  HAS_SMTP: Boolean(parsed.SMTP_HOST && parsed.SMTP_USER && parsed.SMTP_PASSWORD),
  HAS_RAZORPAY: Boolean(parsed.RAZORPAY_KEY_ID && parsed.RAZORPAY_KEY_SECRET),
  RAZORPAYX_EFFECTIVE_KEY_ID:
    parsed.RAZORPAYX_KEY_ID || parsed.RAZORPAY_KEY_ID,
  RAZORPAYX_EFFECTIVE_KEY_SECRET:
    parsed.RAZORPAYX_KEY_SECRET || parsed.RAZORPAY_KEY_SECRET,
  HAS_RAZORPAYX: Boolean(
    (parsed.RAZORPAYX_KEY_ID || parsed.RAZORPAY_KEY_ID) &&
      (parsed.RAZORPAYX_KEY_SECRET || parsed.RAZORPAY_KEY_SECRET) &&
      parsed.RAZORPAYX_ACCOUNT_NUMBER
  ),
  IS_DEV_OR_TEST: isDevOrTest,
};
