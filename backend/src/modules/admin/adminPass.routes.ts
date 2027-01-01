import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as adminPassesService from './adminPasses.service.js';

const createPassPlanSchema = z.object({
  name: z.string().trim().min(2),
  duration: z.enum(['Daily', 'Weekly', 'Monthly']).optional(),
  passType: z.enum(['Route Pass', 'Distance Pass']),
  vehicleType: z.string().trim().optional(),
  price: z.coerce.number().nonnegative(),
  validityDays: z.coerce.number().int().positive(),
  kmLimit: z.coerce.number().positive().nullable().optional(),
});

const updatePassPlanSchema = z.object({
  name: z.string().trim().min(2).optional(),
  price: z.coerce.number().nonnegative().optional(),
  validityDays: z.coerce.number().int().positive().optional(),
  kmLimit: z.coerce.number().positive().nullable().optional(),
  active: z.boolean().optional(),
});

const createPassRouteSchema = z.object({
  pointA: z.string().trim().min(2),
  pointB: z.string().trim().min(2),
  pointACoords: z.string().trim().optional(),
  pointBCoords: z.string().trim().optional(),
  radiusKm: z.coerce.number().positive().optional(),
  distanceKm: z.coerce.number().positive(),
  city: z.string().trim().optional(),
  linkedPlanIds: z.array(z.string()).optional(),
});

const extendPassSchema = z.object({
  extraDays: z.coerce.number().int().positive(),
});

const bonusPassSchema = z.object({
  bonusAmount: z.coerce.number().positive(),
});

const refundPassSchema = z.object({
  mode: z.enum(['full', 'pro-rata']).default('pro-rata'),
});

const assignPassDriverSchema = z
  .object({
    captainId: z.string().trim().optional(),
    captainName: z.string().trim().optional(),
  })
  .refine((d) => Boolean(d.captainId || d.captainName), {
    message: 'captainId or captainName is required.',
  });

const updatePassScheduleSchema = z.object({
  scheduleWindow: z.string().trim().optional(),
  pickupLocation: z.string().trim().optional(),
  dropLocation: z.string().trim().optional(),
});

export const adminPassRouter = Router();

adminPassRouter.get(
  '/passes',
  asyncHandler(async (_req, res) => {
    const data = await adminPassesService.getAdminPassesSnapshot();
    res.json({ ok: true, data });
  })
);

adminPassRouter.get(
  '/pass-subscribers',
  asyncHandler(async (_req, res) => {
    const data = await adminPassesService.getAdminPassesSnapshot();
    res.json({
      ok: true,
      routePasses: data.routePasses,
      distancePasses: data.distancePasses,
      data: {
        routePasses: data.routePasses,
        distancePasses: data.distancePasses,
      },
    });
  })
);

adminPassRouter.get(
  '/pass-reports',
  asyncHandler(async (_req, res) => {
    const data = await adminPassesService.getAdminPassesSnapshot();
    res.json({
      ok: true,
      usageHistory: data.passUsageHistory,
      requests: data.passRequests,
      substituteEvents: data.substituteEvents,
    });
  })
);

adminPassRouter.post(
  '/pass-plans',
  validateBody(createPassPlanSchema),
  asyncHandler(async (req, res) => {
    const plan = await adminPassesService.createPassPlanAdmin({
      adminUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json({ ok: true, data: plan });
  })
);

adminPassRouter.patch(
  '/pass-plans/:id',
  validateBody(updatePassPlanSchema),
  asyncHandler(async (req, res) => {
    const plan = await adminPassesService.updatePassPlanAdmin({
      planId: req.params.id,
      adminUserId: req.user!.userId,
      ...req.body,
    });
    res.json({ ok: true, data: plan });
  })
);

adminPassRouter.post(
  '/pass-routes',
  validateBody(createPassRouteSchema),
  asyncHandler(async (req, res) => {
    const route = await adminPassesService.createPassRouteAdmin({
      adminUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json({ ok: true, data: route });
  })
);

adminPassRouter.patch(
  '/pass-routes/:id',
  asyncHandler(async (req, res) => {
    const route = await adminPassesService.togglePassRouteAdmin({
      routeId: req.params.id,
      adminUserId: req.user!.userId,
      active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
    });
    res.json({ ok: true, data: route });
  })
);

adminPassRouter.post(
  '/pass-subscribers/:id/extend',
  validateBody(extendPassSchema),
  asyncHandler(async (req, res) => {
    const result = await adminPassesService.extendPassValidityAdmin({
      passId: req.params.id,
      adminUserId: req.user!.userId,
      extraDays: req.body.extraDays,
    });
    res.json({ ok: true, data: result });
  })
);

adminPassRouter.post(
  '/pass-subscribers/:id/bonus',
  validateBody(bonusPassSchema),
  asyncHandler(async (req, res) => {
    const result = await adminPassesService.addBonusPassAllowanceAdmin({
      passId: req.params.id,
      adminUserId: req.user!.userId,
      bonusAmount: req.body.bonusAmount,
    });
    res.json({ ok: true, data: result });
  })
);

adminPassRouter.post(
  '/pass-subscribers/:id/refund',
  validateBody(refundPassSchema),
  asyncHandler(async (req, res) => {
    const result = await adminPassesService.cancelAndRefundPassAdmin({
      passId: req.params.id,
      adminUserId: req.user!.userId,
      mode: req.body.mode,
    });
    res.json({ ok: true, data: result });
  })
);

adminPassRouter.patch(
  '/pass-subscribers/:id/assign-driver',
  validateBody(assignPassDriverSchema),
  asyncHandler(async (req, res) => {
    const result = await adminPassesService.assignFixedDriverToPassAdmin({
      passId: req.params.id,
      adminUserId: req.user!.userId,
      ...req.body,
    });
    res.json({ ok: true, data: result });
  })
);

adminPassRouter.patch(
  '/pass-subscribers/:id/schedule',
  validateBody(updatePassScheduleSchema),
  asyncHandler(async (req, res) => {
    const result = await adminPassesService.updateRoutePassScheduleAdmin({
      passId: req.params.id,
      adminUserId: req.user!.userId,
      ...req.body,
    });
    res.json({ ok: true, data: result });
  })
);

adminPassRouter.patch(
  '/pass-subscribers/:id/overrun-policy',
  asyncHandler(async (req, res) => {
    const result = await adminPassesService.toggleDistanceOverrunAdmin({
      passId: req.params.id,
      adminUserId: req.user!.userId,
    });
    res.json({ ok: true, data: result });
  })
);
