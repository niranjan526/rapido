import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEFAULT_GOOGLE_CLIENT_IDS =
  '773263489880-00kbaaa45hj4vpuae4j5v1jnughu8q9a.apps.googleusercontent.com,773263489880-bfc9tc2dg9i7v99cpp0qh0rptecsaa5g.apps.googleusercontent.com,773263489880-ge5k111bf5lirh12t43pm82ott4qahv2.apps.googleusercontent.com';
const DEFAULT_APPLE_CLIENT_IDS = 'com.ultrarapido.app,host.exp.Exponent';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  CORS_ORIGINS: z
    .string()
    .default(
      'http://localhost:8081,http://127.0.0.1:8081,http://localhost:19006,http://127.0.0.1:19006,http://localhost:3000,http://127.0.0.1:3000'
    ),
  DATABASE_URL: z.string().default('postgresql://postgres:postgres@localhost:5432/ultra_rapido'),
  DB_POOL_MAX: z.coerce.number().int().positive().default(20),
  DB_SSL: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('ultra-rapido-dev-access-secret-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('ultra-rapido-dev-refresh-secret-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().positive().default(10),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(30),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  RIDE_OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_FILE_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  OTP_MAX_RESENDS: z.coerce.number().int().positive().default(5),
  FIREBASE_PROJECT_ID: z.string().default('super-rapido-auth'),
  GOOGLE_CLIENT_IDS: z.string().default(DEFAULT_GOOGLE_CLIENT_IDS),
  APPLE_CLIENT_IDS: z.string().default(DEFAULT_APPLE_CLIENT_IDS),
  OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS: z
    .string()
    .default('true')
    .transform((v) => v === 'true'),
  TWILIO_ACCOUNT_SID: z.string().trim().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().trim().optional().default(''),
  TWILIO_VERIFY_SERVICE_SID: z.string().trim().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().trim().optional().default(''),
  TWILIO_LOOKUP_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_HOST: z.string().trim().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().trim().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  EMAIL_FROM: z.string().trim().optional().default(''),
  STRICT_PHONE_DELIVERY: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
});

export const env = envSchema.parse(process.env);
