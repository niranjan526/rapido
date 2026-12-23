import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { driverPassesService } from './driverPasses.service.js';

const rejectSchema = z.object({
  reason: z.string().trim().optional(),
});

const reassignSchema = z.object({
  rideId: z.string().min(1),
  mode: z.enum(['colleague', 'dispatcher']),
  targetRiderId: z.string().optional(),
  unavailableWindow: z.string().trim().min(2),
  reason: z.string().trim().min(2),
  note: z.string().max(140).optional(),
});

export const driverPassesRouter = Router();

driverPassesRouter.use(authenticate, requireRole('captain', 'admin'));

driverPassesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const passes = await driverPassesService.listPasses(req.user!.userId, 'all');
    res.json({ passes });
  })
);

driverPassesRouter.get(
  '/available',
  asyncHandler(async (req, res) => {
    const passes = await driverPassesService.listPasses(req.user!.userId, 'available');
    res.json({ passes });
  })
);

driverPassesRouter.get(
  '/accepted',
  asyncHandler(async (req, res) => {
    const passes = await driverPassesService.listPasses(req.user!.userId, 'accepted');
    res.json({ passes });
  })
);

driverPassesRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const history = await driverPassesService.getPassHistory(req.user!.userId);
    res.json({ history });
  })
);

driverPassesRouter.get(
  '/eligible-colleagues',
  asyncHandler(async (req, res) => {
    const colleagues = await driverPassesService.listEligibleColleagues(req.user!.userId);
    res.json({ colleagues });
  })
);

driverPassesRouter.get(
  '/:passId',
  asyncHandler(async (req, res) => {
    const pass = await driverPassesService.getPassById(req.user!.userId, req.params.passId);
    res.json(pass);
  })
);

driverPassesRouter.post(
  '/:passId/accept',
  asyncHandler(async (req, res) => {
    const result = await driverPassesService.acceptPass(req.user!.userId, req.params.passId);
    res.json(result);
  })
);

driverPassesRouter.post(
  '/:passId/reject',
  validateBody(rejectSchema),
  asyncHandler(async (req, res) => {
    const result = await driverPassesService.rejectPass(
      req.user!.userId,
      req.params.passId,
      req.body.reason
    );
    res.json(result);
  })
);

driverPassesRouter.get(
  '/:passId/usage',
  asyncHandler(async (req, res) => {
    const usage = await driverPassesService.getPassUsage(req.user!.userId, req.params.passId);
    res.json({ usage });
  })
);

driverPassesRouter.post(
  '/:passId/reassignment',
  validateBody(reassignSchema),
  asyncHandler(async (req, res) => {
    const result = await driverPassesService.reassignPassRide(
      req.user!.userId,
      req.params.passId,
      req.body
    );
    res.json(result);
  })
);
