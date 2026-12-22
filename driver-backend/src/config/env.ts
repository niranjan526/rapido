import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEFAULT_GOOGLE_CLIENT_IDS =
  '773263489880-00kbaaa45hj4vpuae4j5v1jnughu8q9a.apps.googleusercontent.com,773263489880-bfc9tc2dg9i7v99cpp0qh0rptecsaa5g.apps.googleusercontent.com,773263489880-ge5k111bf5lirh12t43pm82ott4qahv2.apps.googleusercontent.com';
const DEFAULT_APPLE_CLIENT_IDS = 'com.ultrarapido.app,host.exp.Exponent';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default('/api/driver'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:8081,http://localhost:19006,http://localhost:3000'),
  DATABASE_URL: z
    .string()
    .default('postgresql://postgres:postgres@localhost:5432/ultra_rapido_driver'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('ultra-rapido-driver-access-secret-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('ultra-rapido-driver-refresh-secret-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().positive().default(10),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_MAX_RESENDS: z.coerce.number().int().positive().default(3),
  RIDE_REQUEST_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(45),
  GPS_MIN_UPDATE_INTERVAL_MS: z.coerce.number().int().nonnegative().default(2000),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('./uploads'),
  STORAGE_PUBLIC_BASE_URL: z.string().default('http://localhost:4000/uploads'),
  MAX_UPLOAD_FILE_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  GOOGLE_CLIENT_IDS: z.string().default(DEFAULT_GOOGLE_CLIENT_IDS),
  APPLE_CLIENT_IDS: z.string().default(DEFAULT_APPLE_CLIENT_IDS),
  FIREBASE_PROJECT_ID: z.string().default('super-rapido-auth'),
  OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS: z
    .string()
    .default('true')
    .transform((v) => v === 'true'),
});

export const env = envSchema.parse(process.env);
