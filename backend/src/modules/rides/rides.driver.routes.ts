import { Router } from 'express';
import { z } from 'zod';
import { optionalAuthenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as rideOtpService from '../rideOtp/rideOtp.service.js';
import * as ridesService from './rides.service.js';

const verifyOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, 'Enter a valid 4-digit OTP.'),
  riderId: z.string().min(1),
  bookingType: z.enum(['standard', 'route_pass', 'distance_pass']).optional(),
  passId: z.string().optional(),
  scheduledDateIso: z.string().optional(),
  journeySlot: z.enum(['morning', 'evening', 'single']).optional(),
});

const completeRideSchema = z.object({
  actualDistanceKm: z.number().positive().optional(),
  idempotencyKey: z.string().min(3),
});

const cancelRideSchema = z.object({
  reason: z.string().trim().min(2).default('Cancelled by captain'),
});

export const ridesDriverRouter = Router();

ridesDriverRouter.post(
  '/:rideId/verify-otp',
  optionalAuthenticate,
  validateBody(verifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await rideOtpService.verifyRiderRideOtp({
      rideId: req.params.rideId,
      ...req.body,
    });
    res.status(result.httpStatus).json(result.body);
  })
);

ridesDriverRouter.post(
  '/:rideId/complete',
  optionalAuthenticate,
  validateBody(completeRideSchema),
  asyncHandler(async (req, res) => {
    const result = await ridesService.completeRide(req.params.rideId, req.body);
    res.json(result);
  })
);

ridesDriverRouter.post(
  '/:rideId/cancel',
  optionalAuthenticate,
  validateBody(cancelRideSchema),
  asyncHandler(async (req, res) => {
    const result = await ridesService.cancelRideWithoutDeduction(
      req.params.rideId,
      req.body.reason
    );
    res.json(result);
  })
);
