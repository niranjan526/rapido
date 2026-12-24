import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody, validateQuery } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as authService from './auth.service.js';
import {
  driverChangePasswordSchema,
  driverFirebaseOAuthSchema,
  driverFirebasePhoneVerifySchema,
  driverOtpStatusQuerySchema,
  driverSendOtpSchema,
  driverSignupVerifyOtpSchema,
  driverVerifyOtpSchema,
  forgotPasswordSchema,
  loginDriverSchema,
  oauthAppleSchema,
  oauthGoogleSchema,
  oauthUnifiedSchema,
  refreshSessionSchema,
  registerDriverSchema,
  resetPasswordSchema,
} from './driverAuth.validator.js';

export const driverAuthRouter = Router();

driverAuthRouter.post(
  '/register',
  validateBody(registerDriverSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.registerDriver(req.body);
    res.status(201).json(result);
  })
);

driverAuthRouter.post(
  '/send-otp',
  validateBody(driverSendOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.sendOtpChallenge({
      ...req.body,
      requireExistingAccount: req.body.purpose === 'login',
    });
    res.json(result);
  })
);

driverAuthRouter.post(
  '/resend-otp',
  validateBody(driverSendOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.sendOtpChallenge({
      ...req.body,
      bypassCooldown: true,
    });
    res.json(result);
  })
);

driverAuthRouter.get(
  '/otp/status',
  validateQuery(driverOtpStatusQuerySchema),
  asyncHandler(async (req, res) => {
    const result = await authService.getOtpVerificationStatus(
      req.query as {
        target: string;
        channel?: 'sms' | 'email';
        purpose?: 'signup' | 'login' | 'reset' | 'reset_password';
      }
    );
    res.json(result);
  })
);

driverAuthRouter.post(
  '/verify-otp',
  validateBody(driverVerifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.verifyOtpChallenge({
      ...req.body,
      role: req.body.role ?? 'captain',
      sessionMeta: {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      },
    });
    res.json(result);
  })
);

driverAuthRouter.post(
  '/signup/verify-otp',
  validateBody(driverSignupVerifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.verifySignupOtps({
      ...req.body,
      role: req.body.role ?? 'captain',
      sessionMeta: {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      },
    });
    res.json(result);
  })
);

driverAuthRouter.post(
  '/firebase/phone/verify',
  validateBody(driverFirebasePhoneVerifySchema),
  asyncHandler(async (req, res) => {
    const result = await authService.verifyFirebasePhoneOtp({
      ...req.body,
      role: 'captain',
    });
    res.json(result);
  })
);

driverAuthRouter.post(
  '/firebase/oauth',
  validateBody(driverFirebaseOAuthSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.firebaseOAuthSignIn({
      ...req.body,
      role: 'captain',
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

driverAuthRouter.post(
  '/google',
  validateBody(oauthGoogleSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.oauthSignInOrSignUp('google', {
      ...req.body,
      role: 'captain',
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

driverAuthRouter.post(
  '/apple',
  validateBody(oauthAppleSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.oauthSignInOrSignUp('apple', {
      ...req.body,
      role: 'captain',
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

driverAuthRouter.post(
  '/oauth',
  validateBody(oauthUnifiedSchema),
  asyncHandler(async (req, res) => {
    const { provider, ...rest } = req.body;
    const result = await authService.oauthSignInOrSignUp(provider, {
      ...rest,
      role: 'captain',
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

driverAuthRouter.post(
  '/login',
  validateBody(loginDriverSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.loginDriver({
      ...req.body,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
    res.json(result);
  })
);

driverAuthRouter.post(
  '/refresh',
  validateBody(refreshSessionSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.refreshAccessToken(req.body.refreshToken);
    res.json(result);
  })
);

driverAuthRouter.post(
  '/forgot-password',
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.requestPasswordReset(
      req.body.target,
      req.body.channel
    );
    res.json(result);
  })
);

driverAuthRouter.post(
  '/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.confirmPasswordReset(req.body);
    res.json(result);
  })
);

driverAuthRouter.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.user?.sessionId) {
      await authService.revokeSessionById(req.user.userId, req.user.sessionId);
    } else if (typeof req.body?.refreshToken === 'string') {
      await authService.revokeSessionByRefreshToken(req.body.refreshToken);
    }
    res.json({ loggedOut: true });
  })
);

driverAuthRouter.post(
  '/logout-all',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await authService.revokeAllUserSessions(req.user!.userId);
    res.json(result);
  })
);

driverAuthRouter.get(
  '/sessions',
  authenticate,
  asyncHandler(async (req, res) => {
    const sessions = await authService.listUserSessions(
      req.user!.userId,
      req.user!.sessionId
    );
    res.json({ sessions });
  })
);

driverAuthRouter.delete(
  '/sessions/:sessionId',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await authService.revokeSessionById(
      req.user!.userId,
      req.params.sessionId
    );
    res.json(result);
  })
);

driverAuthRouter.post(
  '/change-password',
  authenticate,
  validateBody(driverChangePasswordSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.changePassword(req.user!.userId, req.body);
    res.json(result);
  })
);
