import { z } from 'zod';

const phoneRegex = /^\+?\d{10,13}$/;
const dobRegex = /^\d{2}\/\d{2}\/\d{4}$/;

export const registerDriverSchema = z.object({
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters.'),
  lastName: z.string().trim().min(1, 'Last name is required.'),
  dob: z.string().trim().regex(dobRegex, 'Date of Birth must be DD/MM/YYYY.'),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  countryCode: z.string().trim().default('+91'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  // Optional during 3-step onboarding per RiderProfileSetupScreen UI
  password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  city: z.string().trim().optional(),
  deviceId: z.string().optional(),
  deviceName: z.string().optional(),
  platform: z.string().optional(),
});

export const sendOtpSchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z.enum(['signup', 'login', 'reset_password']).default('signup'),
});

export const otpStatusQuerySchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z
    .enum(['signup', 'login', 'reset_password', 'reset'])
    .default('signup')
    .transform((v) => (v === 'reset' ? 'reset_password' : v)),
});

export const verifyOtpSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{4}$/, 'Enter a valid 4-digit OTP.'),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z.enum(['signup', 'login', 'reset_password']).default('signup'),
});

export const loginDriverSchema = z.object({
  identifier: z.string().trim().min(3, 'Phone or email is required.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  rememberMe: z.boolean().default(false),
  deviceId: z.string().optional(),
  deviceName: z.string().optional(),
  platform: z.string().optional(),
});

export const refreshSessionSchema = z.object({
  refreshToken: z.string().min(16, 'Refresh token is required.'),
});

export const forgotPasswordSchema = z.object({
  target: z.string().trim().min(3, 'Email or phone number is required.'),
});

export const resetPasswordSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit reset code.'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6).optional(),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});

export const signupVerifyOtpSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, ''))
      .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
      .optional(),
    smsCode: z.string().trim().regex(/^\d{4}$/, 'Enter a valid 4-digit mobile OTP.').optional(),
    email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
    emailCode: z.string().trim().regex(/^\d{4}$/, 'Enter a valid 4-digit email OTP.').optional(),
  })
  .refine(
    (data) => Boolean((data.phone && data.smsCode) || (data.email && data.emailCode)),
    'Provide phone + smsCode and/or email + emailCode.'
  );

const optionalPhoneField = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
  .optional();

const oauthBaseSchema = z.object({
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

export const oauthGoogleSchema = oauthBaseSchema;
export const oauthAppleSchema = oauthBaseSchema;
export const oauthUnifiedSchema = oauthBaseSchema.extend({
  provider: z.enum(['google', 'apple']),
});

export const firebasePhoneVerifySchema = z.object({
  firebaseIdToken: z.string().trim().min(6, 'Firebase ID token is required.'),
  phone: optionalPhoneField,
  email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).default('signup'),
});

export const firebaseOAuthSchema = z.object({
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
