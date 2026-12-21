import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { driverRidesService } from './driverRides.service.js';

const rejectSchema = z.object({
  reason: z.string().trim().optional(),
});

const verifyOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, 'Enter a valid 4-digit OTP.'),
});

const completeSchema = z.object({
  actualDistanceKm: z.number().positive().optional(),
  actualDurationMins: z.number().int().positive().optional(),
  waitingMinutes: z.number().int().nonnegative().optional(),
  tollsInr: z.number().nonnegative().optional(),
  idempotencyKey: z.string().min(3),
});

const cancelSchema = z.object({
  reason: z.string().trim().min(2).default('Cancelled'),
  cancelledBy: z.enum(['customer', 'driver']).default('driver'),
});

const gpsSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  heading: z.number().optional(),
  speedKmh: z.number().optional(),
  accuracyMeters: z.number().optional(),
  rideId: z.string().optional(),
});

export const driverRidesRouter = Router();

driverRidesRouter.use(authenticate, requireRole('captain', 'admin'));

driverRidesRouter.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const data = await driverRidesService.getDashboard(req.user!.userId);
    res.json(data);
  })
);

driverRidesRouter.get(
  '/rides/requests',
  asyncHandler(async (req, res) => {
    const requests = await driverRidesService.getEligibleRideRequests(req.user!.userId);
    res.json({ requests });
  })
);

driverRidesRouter.get(
  '/rides',
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.listRides(
      req.user!.userId,
      req.query as Record<string, string>
    );
    res.json(result);
  })
);

driverRidesRouter.get(
  '/rides/:rideId',
  asyncHandler(async (req, res) => {
    const ride = await driverRidesService.getRideDetail(req.user!.userId, req.params.rideId);
    res.json(ride);
  })
);

driverRidesRouter.get(
  '/rides/:rideId/receipt',
  asyncHandler(async (req, res) => {
    const ride = await driverRidesService.getRideDetail(req.user!.userId, req.params.rideId);
    res.json({
      rideId: ride.id,
      orderCode: ride.orderCode,
      status: ride.status,
      pickupAddress: ride.pickupAddress,
      dropAddress: ride.dropAddress,
      distanceKm: ride.actualDistanceKm ?? ride.estimatedDistanceKm,
      durationMins: ride.actualDurationMins ?? ride.estimatedDurationMins,
      fareBreakdown: ride.fareBreakdown,
      driverEarning: ride.earnings[0] ?? null,
      completedAtIso: ride.completedAt?.toISOString() ?? null,
    });
  })
);

driverRidesRouter.post(
  '/rides/:rideId/accept',
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.acceptRide(req.user!.userId, req.params.rideId);
    res.json(result);
  })
);

driverRidesRouter.post(
  '/rides/:rideId/reject',
  validateBody(rejectSchema),
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.rejectRide(
      req.user!.userId,
      req.params.rideId,
      req.body.reason
    );
    res.json(result);
  })
);

driverRidesRouter.post(
  '/rides/:rideId/arrived',
  asyncHandler(async (req, res) => {
    const updated = await driverRidesService.markArrived(req.user!.userId, req.params.rideId);
    res.json(updated);
  })
);

driverRidesRouter.post(
  '/rides/:rideId/verify-otp',
  validateBody(verifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.verifyOtpAndStartRide(
      req.user!.userId,
      req.params.rideId,
      req.body.otp
    );
    res.status(result.httpStatus).json(result.body);
  })
);

driverRidesRouter.post(
  '/rides/:rideId/start',
  validateBody(verifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.verifyOtpAndStartRide(
      req.user!.userId,
      req.params.rideId,
      req.body.otp
    );
    res.status(result.httpStatus).json(result.body);
  })
);

driverRidesRouter.post(
  '/rides/:rideId/location',
  validateBody(gpsSchema),
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.updateDriverLocation(req.user!.userId, {
      ...req.body,
      rideId: req.params.rideId,
    });
    res.status(201).json(result);
  })
);

driverRidesRouter.get(
  '/rides/:rideId/locations',
  asyncHandler(async (req, res) => {
    const locations = await driverRidesService.listLocationHistory(
      req.user!.userId,
      req.params.rideId
    );
    res.json({ locations });
  })
);

driverRidesRouter.post(
  '/rides/:rideId/complete',
  validateBody(completeSchema),
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.completeTrip(
      req.user!.userId,
      req.params.rideId,
      req.body
    );
    res.json(result);
  })
);

driverRidesRouter.post(
  '/rides/:rideId/cancel',
  validateBody(cancelSchema),
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.cancelRide(
      req.user!.userId,
      req.params.rideId,
      req.body
    );
    res.json(result);
  })
);

// Driver GPS location & ratings
driverRidesRouter.post(
  '/location',
  validateBody(gpsSchema),
  asyncHandler(async (req, res) => {
    const result = await driverRidesService.updateDriverLocation(req.user!.userId, req.body);
    res.status(201).json(result);
  })
);

driverRidesRouter.get(
  '/location/history',
  asyncHandler(async (req, res) => {
    const locations = await driverRidesService.listLocationHistory(req.user!.userId);
    res.json({ locations });
  })
);

driverRidesRouter.get(
  '/ratings',
  asyncHandler(async (req, res) => {
    const summary = await driverRidesService.getRatingsSummary(req.user!.userId);
    res.json(summary);
  })
);
