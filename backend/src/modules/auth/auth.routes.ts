import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  appleOAuthSchema,
  changePasswordSchema,
  firebaseOAuthSchema,
  firebasePhoneVerifySchema,
  googleOAuthSchema,
  loginSchema,
  otpStatusQuerySchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  refreshTokenSchema,
  registerSchema,
  sendOtpSchema,
  signupEmailUpdateSchema,
  signupVerifyOtpSchema,
  unifiedOAuthSchema,
  verifyOtpSchema,
} from './auth.schemas.js';
import * as authService from './auth.service.js';

export const authRouter = Router();

authRouter.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.registerUser(req.body);
    res.status(201).json(result);
  })
);

authRouter.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.loginUser({
      identifier: req.body.identifier ?? req.body.phone,
      phone: req.body.phone,
      password: req.body.password,
      role: req.body.role,
      sessionMeta: {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      },
    });
    res.json(result);
  })
);

authRouter.post(
  '/otp/send',
  validateBody(sendOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.sendOtpChallenge(req.body);
    res.json(result);
  })
);

authRouter.post(
  '/otp/resend',
  validateBody(sendOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.sendOtpChallenge(req.body);
    res.json(result);
  })
);

authRouter.get(
  '/otp/status',
  asyncHandler(async (req, res) => {
    const parsed = otpStatusQuerySchema.parse(req.query);
    const result = await authService.getOtpVerificationStatus(parsed);
    res.json(result);
  })
);

authRouter.post(
  '/otp/verify',
  validateBody(verifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.verifyOtpChallenge({
      ...req.body,
      sessionMeta: {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      },
    });
    res.json(result);
  })
);

authRouter.post(
  '/signup/verify-otp',
  validateBody(signupVerifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.verifySignupOtps({
      ...req.body,
      sessionMeta: {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      },
    });
    res.json(result);
  })
);

authRouter.post(
  '/signup/email',
  validateBody(signupEmailUpdateSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.updateSignupEmail(
      req.body.signupToken,
      req.body.email
    );
    res.json(result);
  })
);

authRouter.post(
  '/firebase/phone/verify',
  validateBody(firebasePhoneVerifySchema),
  asyncHandler(async (req, res) => {
    const result = await authService.verifyFirebasePhoneOtp(req.body);
    res.json(result);
  })
);

authRouter.post(
  '/firebase/oauth',
  validateBody(firebaseOAuthSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.firebaseOAuthSignIn({
      ...req.body,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

authRouter.post(
  '/google',
  validateBody(googleOAuthSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.oauthSignInOrSignUp('google', req.body);
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

authRouter.post(
  '/apple',
  validateBody(appleOAuthSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.oauthSignInOrSignUp('apple', req.body);
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

authRouter.post(
  '/oauth',
  validateBody(unifiedOAuthSchema),
  asyncHandler(async (req, res) => {
    const { provider, ...rest } = req.body;
    const result = await authService.oauthSignInOrSignUp(provider, rest);
    res.status(result.isNewUser ? 201 : 200).json(result);
  })
);

authRouter.post(
  '/password-reset/request',
  validateBody(passwordResetRequestSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.requestPasswordReset(req.body.target);
    res.json(result);
  })
);

authRouter.post(
  '/password-reset/confirm',
  validateBody(passwordResetConfirmSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.confirmPasswordReset(req.body);
    res.json(result);
  })
);

authRouter.post(
  '/refresh',
  validateBody(refreshTokenSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.refreshAccessToken(req.body.refreshToken);
    res.json(result);
  })
);

authRouter.post(
  '/logout',
  validateBody(refreshTokenSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.revokeSessionByRefreshToken(req.body.refreshToken);
    res.json(result);
  })
);

authRouter.post(
  '/logout-all',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await authService.revokeAllUserSessions(req.user!.userId);
    res.json(result);
  })
);

authRouter.get(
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

authRouter.delete(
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

authRouter.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.changePassword(req.user!.userId, req.body);
    res.json(result);
  })
);
