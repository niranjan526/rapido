import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { moneyNumber } from '../../utils/decimal.js';
import * as distancePassService from './distancePass.service.js';
import * as routePassService from './routePass.service.js';

const vehicleEnum = z.enum(['bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van']);

const purchaseRouteSchema = z.object({
  planId: z.string().min(1),
  tier: z.string().trim().optional(),
  vehicleId: vehicleEnum.optional(),
  pickupStop: z.string().trim().min(2).optional(),
  dropStop: z.string().trim().min(2).optional(),
  pickupAddress: z.string().trim().min(2).optional(),
  dropAddress: z.string().trim().min(2).optional(),
  routeName: z.string().trim().optional(),
  morningTime: z.string().trim().optional(),
  eveningTime: z.string().trim().optional(),
  scheduledTimeLabel: z.string().trim().optional(),
  vehicleCategory: vehicleEnum.optional(),
  pickupLat: z.number().optional(),
  pickupLng: z.number().optional(),
  dropLat: z.number().optional(),
  dropLng: z.number().optional(),
  paymentMethodId: z.string().optional(),
  paymentMethod: z.string().optional(),
});

const purchaseDistanceSchema = z.object({
  planId: z.string().min(1),
  tier: z.string().trim().optional(),
  vehicleId: vehicleEnum.optional(),
  vehicleCategory: vehicleEnum.optional(),
  kmLimit: z.number().positive().optional(),
  paymentMethodId: z.string().optional(),
  paymentMethod: z.string().optional(),
});

const quoteCoverageSchema = z.object({
  passId: z.string().optional(),
  pickupAddress: z.string().optional(),
  dropAddress: z.string().optional(),
  vehicleId: vehicleEnum.optional(),
  distanceKm: z.number().positive().optional(),
  routeDistanceKm: z.number().positive().optional(),
  estimatedFareInr: z.number().nonnegative().optional(),
  quotedFareInr: z.number().nonnegative().optional(),
});

const bookDailySchema = z.object({
  slot: z.enum(['morning', 'evening']).default('morning'),
  rideDateIso: z.string().optional(),
  scheduledTimeLabel: z.string().optional(),
});

const updateScheduleSchema = z
  .object({
    slot: z.enum(['morning', 'evening']).optional(),
    requestedTimeLabel: z.string().trim().min(2).optional(),
    scheduledTimeLabel: z.string().trim().min(2).optional(),
    newTimeLabel: z.string().trim().min(2).optional(),
    action: z.string().trim().optional(),
    reason: z.string().trim().optional(),
    rideId: z.string().optional(),
  })
  .refine((d) => Boolean(d.requestedTimeLabel || d.scheduledTimeLabel || d.newTimeLabel), {
    message: 'requestedTimeLabel, scheduledTimeLabel, or newTimeLabel is required.',
  });

const cancelDailySchema = z.object({
  slot: z.enum(['morning', 'evening']),
  rideDateIso: z.string().optional(),
  reason: z.string().optional(),
});

export const passesRouter = Router();

const listPlansHandler = asyncHandler(async (_req, res) => {
  const prisma = getPrisma();
  const plans = await prisma.passPlan.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });
  const mapped = plans.map((p) => ({
    ...p,
    passType: p.passKind === 'distance_pass' ? 'distance' : 'route',
    badgeLabel: p.badge,
    durationDays: p.validityDays,
    priceInr: moneyNumber(p.priceInr),
    totalKm: p.totalKm ? Number(p.totalKm) : null,
  }));
  res.json({ plans: mapped });
});

passesRouter.get('/plans', listPlansHandler);
passesRouter.get('/catalog', listPlansHandler);

passesRouter.get(
  '/overview',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user?.userId ?? 'usr-101';
    const [plans, routePasses, distancePasses] = await Promise.all([
      prisma.passPlan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      routePassService.listCustomerRoutePasses(userId),
      distancePassService.listCustomerDistancePasses(userId),
    ]);
    res.json({
      plans: plans.map((p) => ({
        ...p,
        priceInr: moneyNumber(p.priceInr),
        totalKm: p.totalKm ? Number(p.totalKm) : null,
      })),
      routePasses,
      distancePasses,
      activeRoutePassCount: routePasses.filter((r) => r.status === 'active').length,
      activeDistancePassCount: distancePasses.filter((d) => d.status === 'active').length,
    });
  })
);

passesRouter.get(
  '/route',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const userId = req.user?.userId ?? 'usr-101';
    const routePasses = await routePassService.listCustomerRoutePasses(userId);
    res.json({ routePasses });
  })
);

passesRouter.get(
  '/route/active',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const userId = req.user?.userId ?? 'usr-101';
    const routePasses = await routePassService.listCustomerRoutePasses(userId);
    const active = routePasses.filter((r) => r.status === 'active');
    res.json({ routePasses: active, activePass: active[0] ?? null });
  })
);

passesRouter.post(
  '/route/purchase',
  authenticate,
  validateBody(purchaseRouteSchema),
  asyncHandler(async (req, res) => {
    const created = await routePassService.purchaseRoutePass(req.user!.userId, req.body);
    res.status(201).json(created);
  })
);

passesRouter.get(
  '/route/:passId/schedule',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const schedule = await routePassService.getRoutePassSchedule(req.params.passId);
    res.json(schedule);
  })
);

passesRouter.get(
  '/route/:passId/daily-rides',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const items = await routePassService.getDailyRidesArray(req.params.passId, date);
    res.json(items);
  })
);

passesRouter.get(
  '/route/:passId/usage',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const usages = await prisma.passUsage.findMany({
      where: { passId: req.params.passId },
      orderBy: { usedAt: 'desc' },
      take: 50,
    });
    res.json({ usage: usages });
  })
);

passesRouter.post(
  '/route/:passId/book-daily',
  authenticate,
  validateBody(bookDailySchema),
  asyncHandler(async (req, res) => {
    const booking = await routePassService.bookDailyRoutePassRide(
      req.user!.userId,
      req.params.passId,
      req.body
    );
    res.status(201).json(booking);
  })
);

passesRouter.patch(
  '/route/:passId/schedule',
  authenticate,
  validateBody(updateScheduleSchema),
  asyncHandler(async (req, res) => {
    const updated = await routePassService.updateRoutePassSchedule(
      req.user!.userId,
      req.params.passId,
      req.body
    );
    res.json(updated);
  })
);

passesRouter.post(
  '/route/:passId/cancel-daily',
  authenticate,
  validateBody(cancelDailySchema),
  asyncHandler(async (req, res) => {
    const result = await routePassService.cancelDailyRoutePassRide(
      req.params.passId,
      req.body
    );
    res.json(result);
  })
);

passesRouter.post(
  '/route/:passId/renew',
  authenticate,
  asyncHandler(async (req, res) => {
    const days = Number(req.body?.days) || 30;
    const renewed = await routePassService.renewRoutePass(
      req.user!.userId,
      req.params.passId,
      days
    );
    res.json(renewed);
  })
);

passesRouter.get(
  '/distance',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const userId = req.user?.userId ?? 'usr-101';
    const distancePasses = await distancePassService.listCustomerDistancePasses(userId);
    res.json({ distancePasses });
  })
);

passesRouter.post(
  '/distance/purchase',
  authenticate,
  validateBody(purchaseDistanceSchema),
  asyncHandler(async (req, res) => {
    const created = await distancePassService.purchaseDistancePass(req.user!.userId, req.body);
    res.status(201).json(created);
  })
);

const evaluateCoverageHandler = asyncHandler(async (req, res) => {
  const distanceKm = req.body.distanceKm ?? req.body.routeDistanceKm ?? 15;
  const estimatedFareInr = req.body.estimatedFareInr ?? req.body.quotedFareInr ?? 200;
  const quote = await distancePassService.quoteDistancePassCoverage({
    userId: req.user?.userId ?? 'usr-101',
    passId: req.body.passId,
    distanceKm,
    estimatedFareInr,
  });
  res.json({
    ...quote,
    coverageStatus: quote.passCoverageStatus,
  });
});

passesRouter.post(
  '/distance/quote-coverage',
  optionalAuthenticate,
  validateBody(quoteCoverageSchema),
  evaluateCoverageHandler
);

passesRouter.post(
  '/distance/evaluate-coverage',
  optionalAuthenticate,
  validateBody(quoteCoverageSchema),
  evaluateCoverageHandler
);
