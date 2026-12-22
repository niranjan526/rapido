import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody, validateQuery } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authController } from './auth.controller.js';
import {
  changePasswordSchema,
  firebaseOAuthSchema,
  firebasePhoneVerifySchema,
  forgotPasswordSchema,
  loginDriverSchema,
  oauthAppleSchema,
  oauthGoogleSchema,
  oauthUnifiedSchema,
  otpStatusQuerySchema,
  refreshSessionSchema,
  registerDriverSchema,
  resetPasswordSchema,
  sendOtpSchema,
  signupVerifyOtpSchema,
  verifyOtpSchema,
} from './auth.validator.js';

export const authRouter = Router();

authRouter.post('/register', validateBody(registerDriverSchema), asyncHandler(authController.register));
authRouter.post('/send-otp', validateBody(sendOtpSchema), asyncHandler(authController.sendOtp));
authRouter.post('/resend-otp', validateBody(sendOtpSchema), asyncHandler(authController.sendOtp));
authRouter.get('/otp/status', validateQuery(otpStatusQuerySchema), asyncHandler(authController.getOtpStatus));
authRouter.post('/verify-otp', validateBody(verifyOtpSchema), asyncHandler(authController.verifyOtp));
authRouter.post('/signup/verify-otp', validateBody(signupVerifyOtpSchema), asyncHandler(authController.verifySignupOtps));
authRouter.post('/firebase/phone/verify', validateBody(firebasePhoneVerifySchema), asyncHandler(authController.firebasePhoneVerify));
authRouter.post('/firebase/oauth', validateBody(firebaseOAuthSchema), asyncHandler(authController.firebaseOAuth));
authRouter.post('/google', validateBody(oauthGoogleSchema), asyncHandler(authController.googleAuth));
authRouter.post('/apple', validateBody(oauthAppleSchema), asyncHandler(authController.appleAuth));
authRouter.post('/oauth', validateBody(oauthUnifiedSchema), asyncHandler(authController.oauthAuth));
authRouter.post('/login', validateBody(loginDriverSchema), asyncHandler(authController.login));
authRouter.post('/refresh', validateBody(refreshSessionSchema), asyncHandler(authController.refresh));
authRouter.post('/forgot-password', validateBody(forgotPasswordSchema), asyncHandler(authController.forgotPassword));
authRouter.post('/reset-password', validateBody(resetPasswordSchema), asyncHandler(authController.resetPassword));

// Authenticated Session & Password Management
authRouter.post('/logout', authenticate, asyncHandler(authController.logout));
authRouter.post('/logout-all', authenticate, asyncHandler(authController.logoutAll));
authRouter.get('/sessions', authenticate, asyncHandler(authController.listSessions));
authRouter.delete('/sessions/:sessionId', authenticate, asyncHandler(authController.revokeSession));
authRouter.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  asyncHandler(authController.changePassword)
);
