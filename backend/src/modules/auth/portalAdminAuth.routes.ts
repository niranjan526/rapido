import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';
import {
  authenticate,
  optionalAuthenticate,
  requireRole,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { AppError } from '../../utils/errors.js';
import * as authService from './auth.service.js';
import * as portalAdminAuthService from './portalAdminAuth.service.js';

const adminLoginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required.'),
  password: z.string().min(1, 'Password is required.'),
  preferredRole: z.enum(['ADMIN', 'SUPER_ADMIN']).optional(),
});

const forgotPasswordSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    target: z.string().trim().min(3).optional(),
  })
  .refine((d) => Boolean(d.identifier || d.target), {
    message: 'Email or phone identifier is required.',
  });

const verifyOtpSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    target: z.string().trim().min(3).optional(),
    otp: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits.').optional(),
    code: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits.').optional(),
  })
  .refine((d) => Boolean((d.identifier || d.target) && (d.otp || d.code)), {
    message: 'Identifier and OTP are required.',
  });

const resetPasswordSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    target: z.string().trim().min(3).optional(),
    otp: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits.').optional(),
    code: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits.').optional(),
    newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
  })
  .refine((d) => Boolean((d.identifier || d.target) && (d.otp || d.code)), {
    message: 'Identifier, OTP, and new password are required.',
  });

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).optional(),
  fullName: z.string().trim().min(2).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().min(10).max(16).optional(),
  photoUrl: z.string().trim().optional(),
  zone: z.string().trim().optional(),
  twoFactorEnabled: z.boolean().optional(),
  notificationPrefs: z
    .object({
      rideAlerts: z.boolean().optional(),
      passAlerts: z.boolean().optional(),
      sosEscalations: z.boolean().optional(),
      substituteEvents: z.boolean().optional(),
    })
    .optional(),
  superSecurityPrefs: z
    .object({
      failedLoginAlerts: z.boolean().optional(),
      roleMutationAlerts: z.boolean().optional(),
      sensitiveActionConfirm: z.boolean().optional(),
    })
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});

const adminSignupSchema = z.object({
  name: z.string().trim().min(2, 'Name is required.'),
  email: z.string().trim().email('Valid email is required.').toLowerCase(),
  phone: z.string().trim().min(10).max(16).optional(),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  zone: z.string().trim().optional(),
  inviteCode: z.string().trim().optional(),
});

export const portalAdminAuthRouter = Router();

portalAdminAuthRouter.post(
  '/login',
  validateBody(adminLoginSchema),
  asyncHandler(async (req, res) => {
    const data = await portalAdminAuthService.loginAdminPortal({
      identifier: req.body.identifier,
      password: req.body.password,
      preferredRole: req.body.preferredRole,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
    res.json({
      ok: true,
      message: 'Signed in successfully.',
      data,
    });
  })
);

portalAdminAuthRouter.post(
  '/forgot-password',
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const identifier = req.body.identifier ?? req.body.target;
    const data = await portalAdminAuthService.requestAdminForgotPassword(identifier);
    res.json({
      ok: true,
      message: 'Verification OTP sent.',
      data,
    });
  })
);

portalAdminAuthRouter.post(
  '/verify-otp',
  validateBody(verifyOtpSchema),
  asyncHandler(async (req, res) => {
    const identifier = req.body.identifier ?? req.body.target;
    const otp = req.body.otp ?? req.body.code;
    await portalAdminAuthService.verifyAdminResetOtp({ identifier, otp });
    res.json({
      ok: true,
      message: 'OTP verified successfully.',
    });
  })
);

portalAdminAuthRouter.post(
  '/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const identifier = req.body.identifier ?? req.body.target;
    const otp = req.body.otp ?? req.body.code;
    const result = await portalAdminAuthService.resetAdminPasswordWithOtp({
      identifier,
      otp,
      newPassword: req.body.newPassword,
    });
    res.json({
      ok: true,
      message: result.message,
    });
  })
);

portalAdminAuthRouter.get(
  '/profile',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const bearerToken = (req.headers.authorization || '').slice('Bearer '.length).trim();
    const data = await portalAdminAuthService.getAdminPortalProfile(
      req.user!.userId,
      bearerToken
    );
    res.json({
      ok: true,
      data,
    });
  })
);

portalAdminAuthRouter.patch(
  '/profile',
  authenticate,
  requireRole('admin'),
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const bearerToken = (req.headers.authorization || '').slice('Bearer '.length).trim();
    const data = await portalAdminAuthService.updateAdminPortalProfile(
      req.user!.userId,
      bearerToken,
      req.body
    );
    res.json({
      ok: true,
      message: 'Profile updated successfully.',
      data,
    });
  })
);

portalAdminAuthRouter.post(
  '/change-password',
  authenticate,
  requireRole('admin'),
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    await authService.changePassword(req.user!.userId, req.body);
    res.json({
      ok: true,
      message: 'Password changed successfully.',
    });
  })
);

async function handleAdminSignup(
  accountRole: portalAdminAuthService.PortalAccountRole,
  req: Request,
  res: Response
) {
  const data = await portalAdminAuthService.signupAdminPortalAccount({
    accountRole,
    name: req.body.name,
    email: req.body.email,
    phone: req.body.phone,
    password: req.body.password,
    zone: req.body.zone,
    inviteCode: req.body.inviteCode,
    requesterRole: req.user?.role,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') ?? undefined,
  });
  res.status(201).json({
    ok: true,
    message: `${accountRole === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'} account created successfully.`,
    data,
  });
}

portalAdminAuthRouter.post(
  '/admin/signup',
  optionalAuthenticate,
  validateBody(adminSignupSchema),
  asyncHandler(async (req, res) => {
    await handleAdminSignup('ADMIN', req, res);
  })
);

portalAdminAuthRouter.post(
  '/super-admin/signup',
  optionalAuthenticate,
  validateBody(adminSignupSchema),
  asyncHandler(async (req, res) => {
    await handleAdminSignup('SUPER_ADMIN', req, res);
  })
);

portalAdminAuthRouter.use(
  (err: unknown, _req: Request, res: Response, next: NextFunction): void => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        ok: false,
        message: err.message,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      });
      return;
    }
    next(err);
  }
);
