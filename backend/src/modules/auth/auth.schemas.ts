import { z } from 'zod';

const roleSchema = z.enum(['customer', 'captain']).default('customer');
const phoneRegex = /^\+?[0-9]{10,13}$/;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.'),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  role: roleSchema,
});

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    phone: z.string().trim().min(10).optional(),
    password: z.string().optional(),
    role: roleSchema,
  })
  .refine((data) => Boolean(data.identifier || data.phone), {
    message: 'Phone number or email identifier is required.',
    path: ['identifier'],
  });

export const sendOtpSchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).default('login'),
});

export const verifyOtpSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be a 4 to 8 digit code.'),
  channel: z.enum(['sms', 'email']).default('sms'),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).default('login'),
  role: z.enum(['customer', 'captain']).optional(),
});

export const otpStatusQuerySchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']).optional(),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).optional(),
});

export const signupVerifyOtpSchema = z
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
    { message: 'Provide phone/email OTP code.' }
  );

export const signupEmailUpdateSchema = z.object({
  signupToken: z.string().trim().min(10, 'Invalid signup token.'),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
});

export const firebasePhoneVerifySchema = z.object({
  firebaseIdToken: z.string().trim().min(6, 'Firebase ID token is required.'),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  purpose: z.enum(['signup', 'login', 'reset', 'reset_password']).default('signup'),
  role: z.enum(['customer', 'captain', 'admin']).optional(),
});

const oauthBaseSchema = z.object({
  idToken: z.string().trim().min(6, 'Provider ID token is required.'),
  authorizationCode: z.string().trim().optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  fullName: z.string().trim().min(1).optional(),
  avatarUrl: z.string().trim().url().optional(),
  phone: z.string().trim().optional(),
  role: roleSchema,
});

export const googleOAuthSchema = oauthBaseSchema;
export const appleOAuthSchema = oauthBaseSchema;
export const unifiedOAuthSchema = oauthBaseSchema.extend({
  provider: z.enum(['google', 'apple']),
});

export const firebaseOAuthSchema = z.object({
  firebaseIdToken: z.string().trim().min(6, 'Firebase ID token is required.'),
  fullName: z.string().trim().min(1).optional(),
  phone: z.string().trim().optional(),
  role: roleSchema,
});

export const passwordResetRequestSchema = z.object({
  target: z.string().trim().min(3, 'Phone or email target is required.'),
});

export const passwordResetConfirmSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be a 4 to 8 digit code.'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(10, 'Refresh token is required.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});
