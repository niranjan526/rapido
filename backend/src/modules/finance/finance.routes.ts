import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as financeService from './finance.service.js';

const payoutRequestSchema = z.object({
  amountInr: z.number().positive(),
  destination: z.string().trim().min(2).optional(),
  destinationLabel: z.string().trim().min(2).optional(),
  payoutAccountId: z.string().optional(),
  idempotencyKey: z.string().min(3),
});

const payoutAccountSchema = z.object({
  accountType: z.enum(['bank', 'upi']),
  holderName: z.string().trim().min(2).optional(),
  accountNumber: z.string().trim().min(6).max(24).optional(),
  ifscCode: z.string().trim().min(6).max(16).optional(),
  upiId: z.string().trim().min(4).optional(),
  isPrimary: z.boolean().optional(),
  isDefault: z.boolean().optional(),
});

const accessPassSchema = z.object({
  idempotencyKey: z.string().min(3).optional(),
});

export const financeRouter = Router();

financeRouter.use(authenticate, requireRole('captain', 'admin'));

financeRouter.get(
  '/earnings',
  asyncHandler(async (req, res) => {
    const data = await financeService.getEarningsSummary(req.user!.userId, 'lifetime');
    res.json(data);
  })
);

financeRouter.get(
  '/earnings/daily',
  asyncHandler(async (req, res) => {
    const data = await financeService.getEarningsSummary(req.user!.userId, 'daily');
    res.json(data);
  })
);

financeRouter.get(
  '/earnings/weekly',
  asyncHandler(async (req, res) => {
    const data = await financeService.getEarningsSummary(req.user!.userId, 'weekly');
    res.json(data);
  })
);

financeRouter.get(
  '/earnings/monthly',
  asyncHandler(async (req, res) => {
    const data = await financeService.getEarningsSummary(req.user!.userId, 'monthly');
    res.json(data);
  })
);

financeRouter.get(
  '/wallet',
  asyncHandler(async (req, res) => {
    const wallet = await financeService.getDriverWallet(req.user!.userId);
    res.json(wallet);
  })
);

financeRouter.get(
  '/wallet/transactions',
  asyncHandler(async (req, res) => {
    const data = await financeService.listDriverWalletTransactions(
      req.user!.userId,
      req.query as Record<string, string>
    );
    res.json(data);
  })
);

financeRouter.get(
  '/payout-accounts',
  asyncHandler(async (req, res) => {
    const accounts = await financeService.listPayoutAccounts(req.user!.userId);
    res.json({ payoutAccounts: accounts });
  })
);

financeRouter.post(
  '/payout-accounts',
  validateBody(payoutAccountSchema),
  asyncHandler(async (req, res) => {
    const created = await financeService.addPayoutAccount(req.user!.userId, req.body);
    res.status(201).json(created);
  })
);

financeRouter.delete(
  '/payout-accounts/:accountId',
  asyncHandler(async (req, res) => {
    const result = await financeService.deletePayoutAccount(
      req.user!.userId,
      req.params.accountId
    );
    res.json(result);
  })
);

financeRouter.get(
  '/wallet/payout-accounts',
  asyncHandler(async (req, res) => {
    const accounts = await financeService.listPayoutAccounts(req.user!.userId);
    res.json({ payoutAccounts: accounts });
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

financeRouter.delete(
  '/wallet/payout-accounts/:accountId',
  asyncHandler(async (req, res) => {
    const result = await financeService.deletePayoutAccount(
      req.user!.userId,
      req.params.accountId
    );
    res.json(result);
  })
);

financeRouter.post(
  '/payouts',
  validateBody(payoutRequestSchema),
  asyncHandler(async (req, res) => {
    const result = await financeService.requestPayout(req.user!.userId, req.body);
    res.status(result.idempotent ? 200 : 201).json(result);
  })
);

financeRouter.get(
  '/payouts',
  asyncHandler(async (req, res) => {
    const data = await financeService.listPayouts(
      req.user!.userId,
      req.query as Record<string, string>
    );
    res.json(data);
  })
);

financeRouter.post(
  '/payouts/:payoutId/sync',
  asyncHandler(async (req, res) => {
    const data = await financeService.syncPayoutStatus(
      req.user!.userId,
      req.params.payoutId
    );
    res.json(data);
  })
);

financeRouter.get(
  '/passes/payments',
  asyncHandler(async (req, res) => {
    const data = await financeService.listDriverPassPayments(req.user!.userId);
    res.json(data);
  })
);

financeRouter.get(
  '/financial-summary',
  asyncHandler(async (req, res) => {
    const data = await financeService.getFinancialSummary(req.user!.userId);
    res.json(data);
  })
);

financeRouter.get(
  '/rate-card',
  asyncHandler(async (_req, res) => {
    const data = await financeService.getRateCard();
    res.json(data);
  })
);

financeRouter.post(
  '/incentives/access-pass/activate',
  validateBody(accessPassSchema),
  asyncHandler(async (req, res) => {
    const result = await financeService.activateAccessPass(
      req.user!.userId,
      req.body?.idempotencyKey
    );
    res.status(201).json(result);
  })
);
