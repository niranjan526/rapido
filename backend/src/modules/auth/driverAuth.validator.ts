import { z } from 'zod';

const phoneRegex = /^\+?[0-9]{10,13}$/;
const dobRegex = /^\d{2}\/\d{2}\/\d{4}$/;

export function isAtLeast18(dob: string): boolean {
  const parts = dob.split('/');
  if (parts.length !== 3) return false;
  const day = Number(parts[0]);
  const month = Number(parts[1]);
  const year = Number(parts[2]);
  const birth = new Date(year, month - 1, day);
  if (
    Number.isNaN(birth.getTime()) ||
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return false;
  }
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  return age >= 18;
}

export const registerDriverSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required.'),
  lastName: z.string().trim().min(1, 'Last name is required.'),
  dob: z
    .string()
    .trim()
    .regex(dobRegex, 'Date of Birth must be DD/MM/YYYY.')
    .refine(isAtLeast18, 'Driver must be at least 18 years old.'),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  countryCode: z.string().trim().default('+91'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  city: z.string().trim().optional(),
  deviceId: z.string().optional(),
  deviceName: z.string().optional(),
  platform: z.string().optional(),
});

export const driverSendOtpSchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).default('signup'),
});

export const driverOtpStatusQuerySchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z
    .enum(['signup', 'login', 'reset', 'reset_password'])
    .optional(),
});

export const driverVerifyOtpSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be a 4 to 8 digit code.'),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).default('signup'),
  role: z.enum(['customer', 'captain']).optional(),
});

export const driverSignupVerifyOtpSchema = z
  .object({
    phone: z.string().trim().optional(),
    phoneOtp: z.string().trim().regex(/^\d{4,8}$/).optional(),
    phoneCode: z.string().trim().regex(/^\d{4,8}$/).optional(),
    email: z.string().trim().email().toLowerCase().optional(),
    emailOtp: z.string().trim().regex(/^\d{4,8}$/).optional(),
    emailCode: z.string().trim().regex(/^\d{4,8}$/).optional(),
    target: z.string().trim().optional(),
    code: z.string().trim().regex(/^\d{4,8}$/).optional(),
    channel: z.enum(['sms', 'email']).optional(),
    role: z.enum(['customer', 'captain']).optional(),
  })
  .refine(
    (d) =>
      Boolean(
        (d.phone && (d.phoneOtp || d.phoneCode)) ||
          (d.email && (d.emailOtp || d.emailCode)) ||
          (d.target && d.code) ||
          ((d.phone || d.email) && (d.phoneOtp || d.phoneCode || d.emailOtp || d.emailCode))
      ),
    { message: 'Provide phone + phoneOtp/phoneCode, email + emailOtp/emailCode, or target + code.' }
  );

export const loginDriverSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    phone: z.string().trim().min(10).optional(),
    password: z.string().optional(),
    otp: z.string().trim().regex(/^\d{4}$/).optional(),
    role: z.enum(['captain', 'admin']).default('captain'),
    deviceId: z.string().optional(),
    deviceName: z.string().optional(),
    platform: z.string().optional(),
  })
  .refine((d) => Boolean(d.identifier || d.phone), {
    message: 'Phone or email identifier is required.',
    path: ['identifier'],
  });

export const refreshSessionSchema = z.object({
  refreshToken: z.string().trim().min(10),
});

export const forgotPasswordSchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']).optional(),
});

export const resetPasswordSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{4}$/, 'OTP must be a 4-digit code.'),
  channel: z.enum(['sms', 'email']).optional(),
  newPassword: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const driverChangePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, 'Password must be at least 6 characters.'),
});

const optionalPhoneField = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
  .optional();

const driverOauthBase = z.object({
  idToken: z.string().trim().min(6, 'Provider ID token is required.'),
  authorizationCode: z.string().trim().optional(),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
  fullName: z.string().trim().min(1).optional(),
  firstName: z.string().trim().min(1).optional(),
  lastName: z.string().trim().min(1).optional(),
  avatarUrl: z.string().trim().url().optional(),
  countryCode: z.string().trim().default('+91'),
  phone: optionalPhoneField,
  dob: z.string().trim().regex(dobRegex, 'Date of Birth must be DD/MM/YYYY.').optional(),
  city: z.string().trim().optional(),
  deviceId: z.string().optional(),
  deviceName: z.string().optional(),
  platform: z.string().optional(),
});

export const oauthGoogleSchema = driverOauthBase;
export const oauthAppleSchema = driverOauthBase;
export const oauthUnifiedSchema = driverOauthBase.extend({
  provider: z.enum(['google', 'apple']),
});

export const driverFirebasePhoneVerifySchema = z.object({
  firebaseIdToken: z.string().trim().min(6, 'Firebase ID token is required.'),
  phone: optionalPhoneField,
  email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).default('signup'),
});

export const driverFirebaseOAuthSchema = z.object({
  firebaseIdToken: z.string().trim().min(6, 'Firebase ID token is required.'),
  phone: optionalPhoneField,
  countryCode: z.string().trim().default('+91'),
  fullName: z.string().trim().min(1).optional(),
  dob: z.string().trim().regex(dobRegex, 'Date of Birth must be DD/MM/YYYY.').optional(),
  city: z.string().trim().optional(),
  deviceId: z.string().optional(),
  deviceName: z.string().optional(),
  platform: z.string().optional(),
});
