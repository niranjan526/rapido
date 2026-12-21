import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { fareEngineService } from './fareEngine.service.js';
import { financeService } from './finance.service.js';

const payoutSchema = z.object({
  amountInr: z.number().min(100, 'Minimum withdrawal amount is ₹100.'),
  payoutAccountId: z.string().optional(),
  destinationLabel: z.string().trim().min(3).optional(),
  idempotencyKey: z.string().min(4),
});

const payoutAccountSchema = z.object({
  accountType: z.enum(['bank', 'upi']),
  accountHolderName: z.string().trim().optional(),
  bankName: z.string().trim().optional(),
  accountNumber: z.string().trim().optional(),
  ifscCode: z.string().trim().optional(),
  upiId: z.string().trim().optional(),
  isDefault: z.boolean().default(true),
});

const rateEstimateSchema = z.object({
  vehicleCategory: z.enum(['bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van']),
  distanceKm: z.number().positive(),
  durationMins: z.number().nonnegative().default(12),
  waitingMinutes: z.number().int().nonnegative().default(0),
  surgeMultiplier: z.number().min(1).max(5).optional(),
  tollsInr: z.number().nonnegative().default(0),
  discountInr: z.number().nonnegative().default(0),
  isNightTrip: z.boolean().optional(),
  accessPassActive: z.boolean().optional(),
});

const accessPassSchema = z.object({
  idempotencyKey: z.string().min(4),
});

export const financeRouter = Router();

financeRouter.use(authenticate, requireRole('captain', 'admin'));

// Earnings Endpoints
financeRouter.get(
  '/earnings',
  asyncHandler(async (req, res) => {
    const result = await financeService.getEarningsSummary(req.user!.userId, 'all');
    res.json(result);
  })
);
financeRouter.get(
  '/earnings/daily',
  asyncHandler(async (req, res) => {
    const result = await financeService.getEarningsSummary(req.user!.userId, 'daily');
    res.json(result);
  })
);
financeRouter.get(
  '/earnings/weekly',
  asyncHandler(async (req, res) => {
    const result = await financeService.getEarningsSummary(req.user!.userId, 'weekly');
    res.json(result);
  })
);
financeRouter.get(
  '/earnings/monthly',
  asyncHandler(async (req, res) => {
    const result = await financeService.getEarningsSummary(req.user!.userId, 'monthly');
    res.json(result);
  })
);

financeRouter.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const result = await financeService.listOrders(req.user!.userId, req.query as Record<string, string>);
    res.json(result);
  })
);

// Wallet & Payouts
financeRouter.get(
  '/wallet',
  asyncHandler(async (req, res) => {
    const result = await financeService.getWalletAndPayoutAccounts(req.user!.userId);
    res.json(result);
  })
);

financeRouter.get(
  '/wallet/transactions',
  asyncHandler(async (req, res) => {
    const result = await financeService.listWalletTransactions(
      req.user!.userId,
      req.query as Record<string, string>
    );
    res.json(result);
  })
);

financeRouter.post(
  '/wallet/payout-accounts',
  validateBody(payoutAccountSchema),
  asyncHandler(async (req, res) => {
    const created = await financeService.addPayoutAccount(req.user!.userId, req.body);
    res.status(201).json(created);
  })
);

financeRouter.post(
  '/payouts',
  validateBody(payoutSchema),
  asyncHandler(async (req, res) => {
    const result = await financeService.requestPayout(req.user!.userId, req.body);
    res.status(result.duplicatePrevented ? 200 : 201).json(result);
  })
);

financeRouter.get(
  '/payouts',
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const payouts = await financeService.listPayoutRequests(req.user!.userId, status);
    res.json({ payouts });
  })
);

financeRouter.get(
  '/passes/payments',
  asyncHandler(async (req, res) => {
    const payments = await financeService.listPassPayments(req.user!.userId);
    res.json({ payments });
  })
);

financeRouter.get(
  '/financial-summary',
  asyncHandler(async (req, res) => {
    const summary = await financeService.getFinancialSummary(req.user!.userId);
    res.json(summary);
  })
);

// Rate Card & Incentives
financeRouter.get(
  '/rate-card',
  asyncHandler(async (_req, res) => {
    const configs = await fareEngineService.listAllPricingConfigs();
    res.json({ pricingConfigs: configs });
  })
);

financeRouter.post(
  '/rate-card/estimate',
  validateBody(rateEstimateSchema),
  asyncHandler(async (req, res) => {
    const result = await fareEngineService.estimateRateCard(req.body);
    res.json(result);
  })
);

financeRouter.get(
  '/incentives',
  asyncHandler(async (req, res) => {
    const result = await financeService.getIncentivesOverview(req.user!.userId);
    res.json(result);
  })
);

financeRouter.post(
  '/incentives/access-pass/activate',
  validateBody(accessPassSchema),
  asyncHandler(async (req, res) => {
    const result = await financeService.activateAccessPass(
      req.user!.userId,
      req.body.idempotencyKey
    );
    res.status(result.duplicatePrevented ? 200 : 201).json(result);
  })
);
