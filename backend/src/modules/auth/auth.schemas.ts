import { z } from 'zod';
import { isPlausibleMobileNumber } from '../../utils/phoneVerification.js';

const phoneRegex = /^\+?\d{10,13}$/;
const INVALID_MOBILE_MSG =
  'Enter a valid active mobile number (dummy, repeated, or invalid numbers are not allowed).';

const phoneField = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
  .refine((v) => isPlausibleMobileNumber(v), INVALID_MOBILE_MSG);

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
  phone: phoneField,
  role: z.enum(['customer', 'captain']).default('customer'),
});

// Customer login is strictly phone number + OTP.
// Captain password login path is preserved strictly when role === 'captain'.
export const loginSchema = z
  .object({
    role: z.enum(['customer', 'captain']).default('customer'),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, ''))
      .refine((v) => !v.includes('@'), 'Customer login uses phone number and OTP only.')
      .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
      .optional(),
    identifier: z.string().trim().min(3).optional(),
    password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'customer') {
      const candidate = data.phone ?? data.identifier;
      if (!candidate || candidate.includes('@')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: 'Customer login requires a registered phone number (email login is disabled).',
        });
        return;
      }
      const compact = candidate.replace(/[\s-]/g, '');
      if (!phoneRegex.test(compact)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: 'Enter a valid 10 to 13 digit phone number.',
        });
      }
      return;
    }

    if (!data.identifier) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['identifier'],
        message: 'Email or phone number is required.',
      });
    }
    if (!data.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Password must be at least 6 characters.',
      });
    }
  });

export const signupVerifyOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  smsCode: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'Enter a valid mobile OTP code.'),
});

export const sendOtpSchema = z.object({
  target: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => !v.includes('@'), 'Email OTP is disabled. Use your phone number.')
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  channel: z.literal('sms', {
    errorMap: () => ({
      message: 'Only SMS OTP verification is supported for customer authentication.',
    }),
  }),
  purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
});

export const verifyOtpSchema = z.object({
  target: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => !v.includes('@'), 'Email OTP is disabled. Use your phone number.')
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  code: z.string().trim().regex(/^\d{4,8}$/, 'Enter a valid verification code.'),
  channel: z.literal('sms', {
    errorMap: () => ({
      message: 'Only SMS OTP verification is supported for customer authentication.',
    }),
  }),
  purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
});

export const otpStatusQuerySchema = z.object({
  target: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => !v.includes('@'), 'Email OTP is disabled. Use your phone number.')
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  channel: z.literal('sms', {
    errorMap: () => ({
      message: 'Only SMS OTP verification is supported for customer authentication.',
    }),
  }),
  purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
});

export const passwordResetRequestSchema = z.object({
  target: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => !v.includes('@'), 'Email password reset is disabled. Use your phone number.')
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
});

export const passwordResetConfirmSchema = z.object({
  target: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => !v.includes('@'), 'Email password reset is disabled. Use your phone number.')
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.'),
  code: z.string().trim().regex(/^\d{4,8}$/, 'Enter the verification code.'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(16, 'Refresh token is required.'),
});

export const firebasePhoneVerifySchema = z.object({
  firebaseIdToken: z.string().min(6, 'Firebase ID token is required.'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
    .optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
});

export const firebaseOAuthSchema = z.object({
  firebaseIdToken: z.string().min(6, 'Firebase ID token is required.'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
    .optional(),
  fullName: z.string().trim().min(1).optional(),
  role: z.enum(['customer', 'captain']).default('customer'),
});
