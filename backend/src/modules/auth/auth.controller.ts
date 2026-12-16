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

  async verifyOtp(req: Request, res: Response) {
    const result = await authService.verifyOtp(req.body);
    res.json(result);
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
