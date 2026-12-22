import { z } from 'zod';
import { isPlausibleMobileNumber } from '../../utils/phoneVerification.js';

const phoneRegex = /^\+?\d{10,13}$/;
const INVALID_MOBILE_MSG =
  'Enter a valid active mobile number (dummy, repeated, or invalid numbers are not allowed).';
export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
    .refine((v) => isPlausibleMobileNumber(v), INVALID_MOBILE_MSG),
  password: z.string().optional(),
  role: z.enum(['customer', 'captain']).default('customer'),
}).superRefine((data, ctx) => {
  if (data.role === 'customer') {
    if (!data.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Password is required.',
      });
    } else if (data.password.length < 8 || !/[A-Za-z]/.test(data.password) || !/\d/.test(data.password)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Password must be at least 8 characters and include a letter and a number.',
      });
    }
  }
  if (data.role === 'captain' && !data.email) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['email'],
      message: 'Email address is required for captain accounts.',
    });
  }
  if (data.role === 'captain' && !data.password) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['password'],
      message: 'Password is required for captain accounts.',
    });
  }
});

export const signupEmailUpdateSchema = z.object({
  signupToken: z.string().min(32, 'Signup session token is required.'),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address.')
    .toLowerCase()
    .or(z.literal('')),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone number is required.').optional(),
  phone: z.string().trim().min(7, 'Phone number is required.').optional(),
  password: z.string().min(1, 'Password is required.').optional(),
  role: z.enum(['customer', 'captain']).default('customer'),
}).superRefine((data, ctx) => {
  if (!data.identifier && !data.phone) {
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
      message: 'Password is required.',
    });
  }
  const identifier = data.identifier ?? data.phone ?? '';
  if (identifier.includes('@')) {
    if (!z.string().email().safeParse(identifier).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['identifier'],
        message: 'Enter a valid email address.',
      });
    }
  } else if (!phoneRegex.test(identifier.replace(/[\s-]/g, ''))) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['identifier'],
      message: 'Enter a valid phone number.',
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
