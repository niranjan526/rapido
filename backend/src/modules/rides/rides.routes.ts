import { Router } from 'express';
import { z } from 'zod';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as rideOtpService from '../rideOtp/rideOtp.service.js';
import * as ridesService from './rides.service.js';

const vehicleEnum = z.enum(['bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van']);

const selectedLocationSchema = z
  .object({
    placeId: z.string().optional(),
    locationName: z.string().min(1),
    address: z.string().min(1),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    locationType: z.enum(['pickup', 'drop']).optional(),
  })
  .optional();

const quotesSchema = z.object({
  pickupAddress: z.string().min(2),
  dropAddress: z.string().min(2),
  pickupLat: z.number().min(-90).max(90).optional(),
  pickupLng: z.number().min(-180).max(180).optional(),
  dropLat: z.number().min(-90).max(90).optional(),
  dropLng: z.number().min(-180).max(180).optional(),
  stops: z.array(z.string().min(2)).max(2).optional(),
  routeDistanceKm: z.number().positive().optional(),
  promoCode: z.string().optional(),
});

const bookRideSchema = z.object({
  pickupAddress: z.string().min(2),
  dropAddress: z.string().min(2),
  pickupLat: z.number().min(-90).max(90).optional(),
  pickupLng: z.number().min(-180).max(180).optional(),
  dropLat: z.number().min(-90).max(90).optional(),
  dropLng: z.number().min(-180).max(180).optional(),
  pickupLocation: selectedLocationSchema,
  dropLocation: selectedLocationSchema,
  stops: z.array(z.string().min(2)).max(2).optional(),
  vehicleId: vehicleEnum,
  paymentMethodId: z.string().min(1),
  gatewayPaymentId: z.string().trim().min(1).optional(),
  quotedFareInr: z.number().nonnegative(),
  routeDistanceKm: z.number().positive().optional(),
  passId: z.string().optional(),
  promoCode: z.string().optional(),
  bookingFor: z.enum(['self', 'someone_else']).optional(),
  scheduledDateIso: z.string().optional(),
  scheduledTimeLabel: z.string().optional(),
});

const completeRideSchema = z.object({
  actualDistanceKm: z.number().positive().optional(),
  actualDurationMins: z.number().int().positive().optional(),
  waitingMinutes: z.number().int().nonnegative().optional(),
  tollsInr: z.number().nonnegative().optional(),
  idempotencyKey: z.string().min(3),
});

const cancelRideSchema = z.object({
  reason: z.string().trim().min(2).default('Changed travel plans'),
});

const rateRideSchema = z.object({
  rating: z.number().int().min(1).max(5),
  feedback: z.string().max(500).optional(),
});

const changeDropSchema = z.object({
  dropAddress: z.string().trim().min(2),
});

export const ridesRouter = Router();

ridesRouter.post(
  '/quotes',
  optionalAuthenticate,
  validateBody(quotesSchema),
  asyncHandler(async (req, res) => {
    const result = await ridesService.generateVehicleQuotes(req.user?.userId, req.body);
    res.json(result);
  })
);

ridesRouter.post(
  '/book',
  optionalAuthenticate,
  validateBody(bookRideSchema),
  asyncHandler(async (req, res) => {
    const customerId = req.user?.userId ?? 'usr-101';
    const result = await ridesService.bookRide(customerId, req.body);
    res.status(201).json(result);
  })
);

ridesRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const trips = await ridesService.listCustomerTrips(req.user!.userId, status);
    res.json(trips);
  })
);

ridesRouter.get(
  '/:rideId',
  authenticate,
  asyncHandler(async (req, res) => {
    const trip = await ridesService.getTripById(req.user!.userId, req.params.rideId);
    res.json(trip);
  })
);

ridesRouter.get(
  '/:rideId/otp',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const bookingType = req.query.bookingType as
      | 'standard'
      | 'route_pass'
      | 'distance_pass'
      | undefined;
    const journeySlot = req.query.journeySlot as 'morning' | 'evening' | 'single' | undefined;
    const otp = await rideOtpService.getCustomerRideOtp({
      rideId: req.params.rideId,
      bookingType,
      passId: typeof req.query.passId === 'string' ? req.query.passId : undefined,
      scheduledDateIso:
        typeof req.query.scheduledDateIso === 'string' ? req.query.scheduledDateIso : undefined,
      scheduledTimeLabel:
        typeof req.query.scheduledTimeLabel === 'string'
          ? req.query.scheduledTimeLabel
          : undefined,
      journeySlot,
    });
    res.json(otp);
  })
);

ridesRouter.post(
  '/:rideId/complete',
  optionalAuthenticate,
  validateBody(completeRideSchema),
  asyncHandler(async (req, res) => {
    const result = await ridesService.completeRide(req.params.rideId, req.body, 'customer');
    res.json(result);
  })
);

ridesRouter.post(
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

ridesRouter.patch(
  '/:rideId/drop',
  authenticate,
  validateBody(changeDropSchema),
  asyncHandler(async (req, res) => {
    const updated = await ridesService.updateTripDrop(
      req.user!.userId,
      req.params.rideId,
      req.body.dropAddress
    );
    res.json(updated);
  })
);

ridesRouter.post(
  '/:rideId/rate',
  authenticate,
  validateBody(rateRideSchema),
  asyncHandler(async (req, res) => {
    const updated = await ridesService.rateTrip(
      req.user!.userId,
      req.params.rideId,
      req.body
    );
    res.json(updated);
  })
);
