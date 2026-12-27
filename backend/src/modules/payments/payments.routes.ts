import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as paymentsService from './payments.service.js';

const vehicleEnum = z.enum([
  'bike',
  'bike_lite',
  'auto',
  'car',
  'maxi_cab',
  'travels_van',
]);

const createOrderSchema = z.object({
  purpose: z.enum(['wallet_topup', 'distance_pass', 'route_pass', 'ride_payment']),
  amountInr: z.number().positive().optional(),
  planId: z.string().trim().min(1).optional(),
  rideId: z.string().trim().min(1).optional(),
  paymentMethod: z.string().trim().optional(),
  createPaymentLink: z.boolean().optional(),
  callbackUrl: z.string().url().optional(),
  tier: z.string().trim().optional(),
  vehicleId: vehicleEnum.optional(),
  vehicleCategory: vehicleEnum.optional(),
  kmLimit: z.number().positive().optional(),
  pickupStop: z.string().trim().optional(),
  dropStop: z.string().trim().optional(),
  pickupAddress: z.string().trim().optional(),
  dropAddress: z.string().trim().optional(),
  morningTime: z.string().trim().optional(),
  eveningTime: z.string().trim().optional(),
});

const verifyCheckoutSchema = z.object({
  orderId: z.string().trim().min(5),
  paymentId: z.string().trim().min(5),
  signature: z.string().trim().min(10),
});

const verifyLinkSchema = z.object({
  paymentLinkId: z.string().trim().min(5),
});

export const paymentsRouter = Router();

paymentsRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    res.json(paymentsService.getPublicPaymentConfig());
  })
);

paymentsRouter.post(
  '/razorpay/order',
  authenticate,
  validateBody(createOrderSchema),
  asyncHandler(async (req, res) => {
    const result = await paymentsService.createGatewayOrder(req.user!.userId, req.body);
    res.status(201).json(result);
  })
);

paymentsRouter.post(
  '/razorpay/verify',
  authenticate,
  validateBody(verifyCheckoutSchema),
  asyncHandler(async (req, res) => {
    const result = await paymentsService.verifyAndFulfillCheckoutPayment(
      req.user!.userId,
      req.body
    );
    res.json(result);
  })
);

paymentsRouter.post(
  '/razorpay/verify-link',
  authenticate,
  validateBody(verifyLinkSchema),
  asyncHandler(async (req, res) => {
    const result = await paymentsService.verifyAndFulfillPaymentLink(
      req.user!.userId,
      req.body.paymentLinkId
    );
    res.json(result);
  })
);

paymentsRouter.get(
  '/status/:orderId',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await paymentsService.getGatewayPaymentStatus(
      req.user!.userId,
      req.params.orderId
    );
    res.json(result);
  })
);

paymentsRouter.post(
  '/razorpay/webhook',
  asyncHandler(async (req, res) => {
    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    const result = await paymentsService.handleRazorpayWebhook(rawBody, signature);
    res.json(result);
  })
);
