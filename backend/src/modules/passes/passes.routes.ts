import { Router } from 'express';
import { z } from 'zod';
import { optionalAuthenticate, authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as distancePassService from './distancePass.service.js';
import * as routePassService from './routePass.service.js';

const vehicleEnum = z.enum(['bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van']);
const tierEnum = z.enum(['daily', 'weekly', 'monthly']);

const purchaseRoutePassSchema = z.object({
  planId: z.string().min(1),
  tier: tierEnum,
  vehicleId: vehicleEnum,
  paymentMethodId: z.string().min(1),
  pickupAddress: z.string().optional(),
  dropAddress: z.string().optional(),
  scheduledTimeLabel: z.string().optional(),
  commutePreference: z.enum(['self', 'shared']).optional(),
  dailyRideLimit: z.union([z.literal(1), z.literal(2)]).optional(),
  assignedRiderId: z.string().optional(),
});

const purchaseDistancePassSchema = z.object({
  planId: z.string().min(1),
  tier: tierEnum,
  vehicleId: vehicleEnum,
  kmLimit: z.number().min(1).max(200),
  paymentMethodId: z.string().min(1),
  pricePaidInr: z.number().positive().optional(),
});

const evaluateCoverageSchema = z.object({
  pickupAddress: z.string().min(1),
  dropAddress: z.string().min(1),
  vehicleId: vehicleEnum,
  quotedFareInr: z.number().nonnegative(),
  routeDistanceKm: z.number().positive().optional(),
});

const schedulePatchSchema = z.object({
  rideId: z.string().min(1),
  action: z.enum(['reschedule', 'cancel']),
  newTimeLabel: z.string().optional(),
  reason: z.string().optional(),
});

export const passesRouter = Router();

// Catalog
passesRouter.get(
  '/catalog',
  asyncHandler(async (_req, res) => {
    const plans = await routePassService.listPassCatalog();
    res.json({
      vehicleCategories: [
        { id: 'bike', name: 'Bike', tagline: 'Fastest solo city commute', startingPriceInr: 79, maxDistanceKm: 12 },
        { id: 'bike_lite', name: 'Bike Lite', tagline: 'Economical short-hop rides', startingPriceInr: 59, maxDistanceKm: 8 },
        { id: 'auto', name: 'Auto', tagline: 'Covered comfort for up to 3 riders', startingPriceInr: 149, maxDistanceKm: 15 },
        { id: 'car', name: 'Cab / Maxi', tagline: 'AC hatchback & sedan commutes', startingPriceInr: 249, maxDistanceKm: 20 },
      ],
      plans,
    });
  })
);

// Route Pass endpoints (supporting existing backendContract.ts routes)
passesRouter.get(
  '/route/active',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const customerId = req.user?.userId ?? 'usr-101';
    const passes = await routePassService.listActiveRoutePasses(customerId);
    res.json(passes);
  })
);

passesRouter.post(
  '/route/purchase',
  optionalAuthenticate,
  validateBody(purchaseRoutePassSchema),
  asyncHandler(async (req, res) => {
    const customerId = req.user?.userId ?? 'usr-101';
    const created = await routePassService.purchaseRoutePass(customerId, req.body);
    res.status(201).json(created);
  })
);

passesRouter.get(
  '/route/:passId/daily-rides',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const rides = await routePassService.listRoutePassDailyRides(req.params.passId, date);
    res.json(rides);
  })
);

passesRouter.patch(
  '/route/:passId/schedule',
  authenticate,
  validateBody(schedulePatchSchema),
  asyncHandler(async (req, res) => {
    const result = await routePassService.updateRoutePassSchedule(
      req.user!.userId,
      req.params.passId,
      req.body
    );
    res.json(result);
  })
);

passesRouter.get(
  '/route/:passId/usage',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await routePassService.getRoutePassUsageAndBenefits(
      req.user!.userId,
      req.params.passId
    );
    res.json(result);
  })
);

// Distance Pass endpoints
passesRouter.get(
  '/distance',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const customerId = req.user?.userId ?? 'usr-101';
    const passes = await distancePassService.listDistancePasses(customerId);
    res.json(passes);
  })
);

passesRouter.post(
  '/distance/purchase',
  optionalAuthenticate,
  validateBody(purchaseDistancePassSchema),
  asyncHandler(async (req, res) => {
    const customerId = req.user?.userId ?? 'usr-101';
    const created = await distancePassService.purchaseDistancePass(customerId, req.body);
    res.status(201).json(created);
  })
);

passesRouter.post(
  '/distance/evaluate-coverage',
  optionalAuthenticate,
  validateBody(evaluateCoverageSchema),
  asyncHandler(async (req, res) => {
    const customerId = req.user?.userId ?? 'usr-101';
    const coverage = await distancePassService.evaluateDistanceCoverage(customerId, req.body);
    res.json(coverage);
  })
);
