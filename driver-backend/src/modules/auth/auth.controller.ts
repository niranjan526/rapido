import type { Request, Response } from 'express';
import { authService } from './auth.service.js';

export const authController = {
  async register(req: Request, res: Response) {
    const result = await authService.registerDriver(req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.status(201).json(result);
  },

  async sendOtp(req: Request, res: Response) {
    const result = await authService.sendOtp(req.body);
    res.json(result);
  },

  async getOtpStatus(req: Request, res: Response) {
    const result = await authService.getOtpStatus(
      req.query as {
        target: string;
        channel: 'sms' | 'email';
        purpose: 'signup' | 'login' | 'reset_password';
      }
    );
    res.json(result);
  },

  async verifyOtp(req: Request, res: Response) {
    const result = await authService.verifyOtp(req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.json(result);
  },

  async verifySignupOtps(req: Request, res: Response) {
    const result = await authService.verifySignupOtps(req.body);
    res.json(result);
  },

  async googleAuth(req: Request, res: Response) {
    const result = await authService.oauthSignInOrSignUp('google', req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  },

  async appleAuth(req: Request, res: Response) {
    const result = await authService.oauthSignInOrSignUp('apple', req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  },

  async firebasePhoneVerify(req: Request, res: Response) {
    const result = await authService.verifyFirebasePhoneOtp(req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.json(result);
  },

  async firebaseOAuth(req: Request, res: Response) {
    const result = await authService.firebaseOAuthSignIn(req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  },

  async oauthAuth(req: Request, res: Response) {
    const { provider, ...rest } = req.body as { provider: 'google' | 'apple'; [key: string]: unknown };
    const result = await authService.oauthSignInOrSignUp(provider, rest as never, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.status(result.isNewUser ? 201 : 200).json(result);
  },

  async login(req: Request, res: Response) {
    const result = await authService.login(req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.json(result);
  },

  async refresh(req: Request, res: Response) {
    const result = await authService.refreshToken(req.body.refreshToken, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.json(result);
  },

  async logout(req: Request, res: Response) {
    const result = await authService.logout(req.user!.sessionId, req.user!.userId);
    res.json(result);
  },

  async logoutAll(req: Request, res: Response) {
    const result = await authService.logoutAll(req.user!.userId);
    res.json(result);
  },

  async listSessions(req: Request, res: Response) {
    const result = await authService.listSessions(req.user!.userId);
    res.json({ sessions: result });
  },

  async revokeSession(req: Request, res: Response) {
    const result = await authService.revokeSessionById(req.user!.userId, req.params.sessionId);
    res.json(result);
  },

  async forgotPassword(req: Request, res: Response) {
    const result = await authService.forgotPassword(req.body.target);
    res.json(result);
  },

  async resetPassword(req: Request, res: Response) {
    const result = await authService.resetPassword(req.body);
    res.json(result);
  },

  async changePassword(req: Request, res: Response) {
    const result = await authService.changePassword(req.user!.userId, req.body);
    res.json(result);
  },
};
