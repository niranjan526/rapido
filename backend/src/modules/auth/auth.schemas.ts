import { z } from 'zod';
import { isPlausibleMobileNumber } from '../../utils/phoneVerification.js';

const phoneRegex = /^\+?\d{10,13}$/;
const INVALID_MOBILE_MSG =
  'Enter a valid active mobile number (dummy, repeated, or invalid numbers are not allowed).';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
    .refine((v) => isPlausibleMobileNumber(v), INVALID_MOBILE_MSG),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  role: z.enum(['customer', 'captain']).default('customer'),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone number is required.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  role: z.enum(['customer', 'captain']).default('customer'),
});

const oauthPayloadFields = {
  idToken: z.string().min(6, 'Provider ID token is required.'),
  authorizationCode: z.string().trim().optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  fullName: z.string().trim().min(1).optional(),
  firstName: z.string().trim().min(1).optional(),
  lastName: z.string().trim().min(1).optional(),
  avatarUrl: z.string().trim().url().optional(),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
    .refine((v) => isPlausibleMobileNumber(v), INVALID_MOBILE_MSG)
    .optional(),
  role: z.enum(['customer', 'captain']).default('customer'),
};

export const oauthSchema = z.object({
  provider: z.enum(['google', 'apple']),
  ...oauthPayloadFields,
});

export const googleOAuthSchema = z.object(oauthPayloadFields);
export const appleOAuthSchema = z.object(oauthPayloadFields);

export const signupVerifyOtpSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, ''))
      .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
      .optional(),
    smsCode: z
      .string()
      .trim()
      .regex(/^\d{4,8}$/, 'Enter a valid mobile OTP code.')
      .optional(),
    email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
    emailCode: z.string().trim().regex(/^\d{4}$/, 'Enter a valid 4-digit email OTP.').optional(),
  })
  .refine(
    (data) => Boolean((data.phone && data.smsCode) || (data.email && data.emailCode)),
    'Provide phone + smsCode and/or email + emailCode.'
  );

export const sendOtpSchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']),
  purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
});

export const verifyOtpSchema = z
  .object({
    target: z.string().trim().min(3),
    code: z.string().trim().regex(/^\d{4,8}$/, 'Enter a valid verification code.'),
    channel: z.enum(['sms', 'email']),
    purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
  })
  .superRefine((data, ctx) => {
    if (data.channel === 'email' && !/^\d{4}$/.test(data.code)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['code'],
        message: 'Enter a valid 4-digit email OTP code.',
      });
    }
  });

export const otpStatusQuerySchema = z.object({
  target: z.string().trim().min(3),
  channel: z.enum(['sms', 'email']),
  purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
});

export const passwordResetRequestSchema = z.object({
  target: z.string().trim().min(3, 'Email or phone number is required.'),
});

export const passwordResetConfirmSchema = z.object({
  target: z.string().trim().min(3),
  code: z.string().trim().regex(/^\d{4,8}$/, 'Enter the verification code.'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(16, 'Refresh token is required.'),
});
