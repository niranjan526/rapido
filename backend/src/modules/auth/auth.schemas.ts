import { z } from 'zod';
import { isPlausibleMobileNumber } from '../../utils/phoneVerification.js';

const phoneRegex = /^\+?\d{10,13}$/;
const INVALID_MOBILE_MSG =
  'Enter a valid active mobile number (dummy, repeated, or invalid numbers are not allowed).';

const optionalPhoneField = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
  .refine((v) => isPlausibleMobileNumber(v), INVALID_MOBILE_MSG)
  .optional();

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
    email: z.string().trim().email('Enter a valid email address.').toLowerCase().optional(),
    phone: optionalPhoneField,
    password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
    role: z.enum(['customer', 'captain']).default('customer'),
  })
  .refine((data) => Boolean(data.phone || data.email), {
    message: 'Provide a phone number or email address.',
    path: ['phone'],
  });

// Customer login supports Phone + SMS OTP OR Email/Phone + Password.
export const loginSchema = z
  .object({
    role: z.enum(['customer', 'captain']).default('customer'),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, ''))
      .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
      .optional(),
    identifier: z.string().trim().min(3).optional(),
    password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'customer' && !data.password) {
      const candidate = data.phone ?? data.identifier;
      if (!candidate || candidate.includes('@')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: 'Enter a phone number for OTP login, or enter your email/phone with a password.',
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

    const idVal = data.identifier ?? data.phone;
    if (!idVal) {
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
    emailCode: z
      .string()
      .trim()
      .regex(/^\d{4}$/, 'Enter a valid 4-digit email OTP.')
      .optional(),
  })
  .refine((data) => Boolean((data.phone && data.smsCode) || (data.email && data.emailCode)), {
    message: 'Provide phone + smsCode and/or email + emailCode.',
  });

const otpTargetSchema = z
  .object({
    target: z.string().trim().min(3),
    channel: z.enum(['sms', 'email']).default('sms'),
    purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
  })
  .superRefine((data, ctx) => {
    if (data.channel === 'email') {
      if (!z.string().email().safeParse(data.target.trim().toLowerCase()).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target'],
          message: 'Enter a valid email address.',
        });
      }
      return;
    }
    const compact = data.target.replace(/[\s-]/g, '');
    if (!phoneRegex.test(compact)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['target'],
        message: 'Phone number must be 10 to 13 digits.',
      });
    }
  });

export const sendOtpSchema = otpTargetSchema;

export const verifyOtpSchema = z
  .object({
    target: z.string().trim().min(3),
    code: z.string().trim().regex(/^\d{4,8}$/, 'Enter a valid verification code.'),
    channel: z.enum(['sms', 'email']).default('sms'),
    purpose: z.enum(['signup', 'login', 'reset']).default('signup'),
  })
  .superRefine((data, ctx) => {
    if (data.channel === 'email') {
      if (!z.string().email().safeParse(data.target.trim().toLowerCase()).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target'],
          message: 'Enter a valid email address.',
        });
      }
      if (!/^\d{4}$/.test(data.code)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['code'],
          message: 'Enter a valid 4-digit email verification code.',
        });
      }
      return;
    }
    const compact = data.target.replace(/[\s-]/g, '');
    if (!phoneRegex.test(compact)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['target'],
        message: 'Phone number must be 10 to 13 digits.',
      });
    }
  });

export const otpStatusQuerySchema = otpTargetSchema;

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

const oauthBaseSchema = z.object({
  idToken: z.string().min(6, 'Provider ID token is required.'),
  authorizationCode: z.string().optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  fullName: z.string().trim().min(1).optional(),
  firstName: z.string().trim().min(1).optional(),
  lastName: z.string().trim().min(1).optional(),
  avatarUrl: z.string().url().optional(),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => phoneRegex.test(v), 'Phone number must be 10 to 13 digits.')
    .optional(),
  role: z.enum(['customer', 'captain']).default('customer'),
});

export const googleOAuthSchema = oauthBaseSchema;
export const appleOAuthSchema = oauthBaseSchema;
export const unifiedOAuthSchema = oauthBaseSchema.extend({
  provider: z.enum(['google', 'apple']),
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
