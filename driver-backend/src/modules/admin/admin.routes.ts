import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { emitToDriver } from '../../realtime/socket.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { d, moneyString, roundMoney } from '../../utils/decimal.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';

const verifyDriverSchema = z.object({
  status: z.enum(['active', 'rejected', 'suspended']),
  rejectionReason: z.string().optional(),
});

const verifyDocumentSchema = z.object({
  status: z.enum(['verified', 'action_required', 'rejected']),
  rejectionReason: z.string().optional(),
});

const verifyVehicleSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  rejectionReason: z.string().optional(),
  unlockAutoCabUpgrade: z.boolean().optional(),
});

const updatePricingSchema = z.object({
  baseFareInr: z.number().nonnegative().optional(),
  baseDistanceKm: z.number().nonnegative().optional(),
  perKmRateInr: z.number().nonnegative().optional(),
  perMinuteRateInr: z.number().nonnegative().optional(),
  waitingChargePerMinInr: z.number().nonnegative().optional(),
  freeWaitingMinutes: z.number().int().nonnegative().optional(),
  minimumFareInr: z.number().nonnegative().optional(),
  surgeMultiplierMin: z.number().min(1).optional(),
  surgeMultiplierMax: z.number().min(1).optional(),
  nightChargePercent: z.number().nonnegative().optional(),
  nightWindowStart: z.string().optional(),
  nightWindowEnd: z.string().optional(),
  gstPercent: z.number().nonnegative().optional(),
  commissionPercent: z.number().min(0).max(50).optional(),
  cancellationFeeInr: z.number().nonnegative().optional(),
  cancellationFreeWaitMins: z.number().int().nonnegative().optional(),
  accessPassFeeInr: z.number().nonnegative().optional(),
  accessPassDurationMode: z.enum(['rolling_24h', 'end_of_day']).optional(),
  accessPassAppliesToPassRides: z.boolean().optional(),
});

const processPayoutSchema = z.object({
  action: z.enum(['complete', 'fail', 'reject']),
  failureReason: z.string().optional(),
});

const adjustmentSchema = z.object({
  adjustmentType: z.enum(['bonus', 'incentive', 'penalty', 'dispute_credit']),
  amountInr: z.number().positive(),
  reason: z.string().trim().min(3),
  rideId: z.string().optional(),
});

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

adminRouter.patch(
  '/drivers/:driverId/verify',
  validateBody(verifyDriverSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof verifyDriverSchema>;
    const driver = await getPrisma().driver.findUnique({
      where: { userId: req.params.driverId },
    });
    if (!driver) throw new NotFoundError('Driver not found.');

    const updated = await getPrisma().driver.update({
      where: { userId: req.params.driverId },
      data: {
        accountStatus: body.status,
        verifiedAt: body.status === 'active' ? new Date() : null,
        rejectionReason: body.rejectionReason ?? null,
      },
    });

    await getPrisma().notification.create({
      data: {
        driverId: updated.userId,
        kind: 'account_status',
        title: `Driver Account ${body.status.toUpperCase()}`,
        detail:
          body.status === 'active'
            ? 'Your KYC verification is complete. You can now go online.'
            : body.rejectionReason ?? 'Please review your verification status.',
      },
    });

    emitToDriver(updated.userId, 'driver:account_status', {
      accountStatus: updated.accountStatus,
    });
    res.json(updated);
  })
);

adminRouter.patch(
  '/documents/:documentId/verify',
  validateBody(verifyDocumentSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof verifyDocumentSchema>;
    const doc = await getPrisma().driverDocument.findUnique({
      where: { id: req.params.documentId },
    });
    if (!doc) throw new NotFoundError('Document not found.');

    const updated = await getPrisma().driverDocument.update({
      where: { id: req.params.documentId },
      data: {
        verificationStatus: body.status,
        rejectionReason: body.rejectionReason ?? null,
        verifiedByAdminId: req.user!.userId,
        verifiedAt: body.status === 'verified' ? new Date() : null,
      },
    });
    res.json(updated);
  })
);

adminRouter.patch(
  '/vehicles/:vehicleId/verify',
  validateBody(verifyVehicleSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof verifyVehicleSchema>;
    const vehicle = await getPrisma().vehicle.findUnique({
      where: { id: req.params.vehicleId },
      include: { driverVehicles: true },
    });
    if (!vehicle) throw new NotFoundError('Vehicle not found.');

    const updated = await getPrisma().vehicle.update({
      where: { id: req.params.vehicleId },
      data: {
        approvalStatus: body.status,
        rejectionReason: body.rejectionReason ?? null,
        approvedAt: body.status === 'approved' ? new Date() : null,
      },
    });

    if (body.unlockAutoCabUpgrade && body.status === 'approved') {
      for (const dv of vehicle.driverVehicles) {
        await getPrisma().driverService.updateMany({
          where: { driverId: dv.driverId, serviceKey: 'svc-auto' },
          data: { locked: false, enabled: true },
        });
      }
    }

    res.json(updated);
  })
);

adminRouter.put(
  '/pricing-configs/:vehicleCategory',
  validateBody(updatePricingSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof updatePricingSchema>;
    const prisma = getPrisma();
    const existing = await prisma.pricingConfig.findUnique({
      where: { vehicleCategory: req.params.vehicleCategory },
    });
    if (!existing) throw new NotFoundError('Pricing config not found.');

    const updated = await prisma.pricingConfig.update({
      where: { vehicleCategory: req.params.vehicleCategory },
      data: {
        ...(body.baseFareInr !== undefined ? { baseFareInr: String(body.baseFareInr) } : {}),
        ...(body.baseDistanceKm !== undefined ? { baseDistanceKm: String(body.baseDistanceKm) } : {}),
        ...(body.perKmRateInr !== undefined ? { perKmRateInr: String(body.perKmRateInr) } : {}),
        ...(body.perMinuteRateInr !== undefined ? { perMinuteRateInr: String(body.perMinuteRateInr) } : {}),
        ...(body.waitingChargePerMinInr !== undefined ? { waitingChargePerMinInr: String(body.waitingChargePerMinInr) } : {}),
        ...(body.freeWaitingMinutes !== undefined ? { freeWaitingMinutes: body.freeWaitingMinutes } : {}),
        ...(body.minimumFareInr !== undefined ? { minimumFareInr: String(body.minimumFareInr) } : {}),
        ...(body.surgeMultiplierMin !== undefined ? { surgeMultiplierMin: String(body.surgeMultiplierMin) } : {}),
        ...(body.surgeMultiplierMax !== undefined ? { surgeMultiplierMax: String(body.surgeMultiplierMax) } : {}),
        ...(body.nightChargePercent !== undefined ? { nightChargePercent: String(body.nightChargePercent) } : {}),
        ...(body.nightWindowStart ? { nightWindowStart: body.nightWindowStart } : {}),
        ...(body.nightWindowEnd ? { nightWindowEnd: body.nightWindowEnd } : {}),
        ...(body.gstPercent !== undefined ? { gstPercent: String(body.gstPercent) } : {}),
        ...(body.commissionPercent !== undefined ? { commissionPercent: String(body.commissionPercent) } : {}),
        ...(body.cancellationFeeInr !== undefined ? { cancellationFeeInr: String(body.cancellationFeeInr) } : {}),
        ...(body.cancellationFreeWaitMins !== undefined ? { cancellationFreeWaitMins: body.cancellationFreeWaitMins } : {}),
        ...(body.accessPassFeeInr !== undefined ? { accessPassFeeInr: String(body.accessPassFeeInr) } : {}),
        ...(body.accessPassDurationMode ? { accessPassDurationMode: body.accessPassDurationMode } : {}),
        ...(body.accessPassAppliesToPassRides !== undefined ? { accessPassAppliesToPassRides: body.accessPassAppliesToPassRides } : {}),
        updatedByAdminId: req.user!.userId,
      },
    });
    res.json(updated);
  })
);

adminRouter.post(
  '/payouts/:payoutId/process',
  validateBody(processPayoutSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof processPayoutSchema>;
    const prisma = getPrisma();

    const updated = await prisma.$transaction(async (tx) => {
      const payout = await tx.payoutRequest.findUnique({ where: { id: req.params.payoutId } });
      if (!payout) throw new NotFoundError('Payout request not found.');
      if (payout.status !== 'pending' && payout.status !== 'approved') {
        throw new ConflictError(`Payout is already finalized (${payout.status}).`);
      }

      const wallet = await tx.wallet.findUnique({ where: { id: payout.walletId } });
      if (!wallet) throw new NotFoundError('Wallet not found.');

      const amt = d(payout.amountInr);
      const nextPending = roundMoney(d(wallet.pendingBalanceInr).minus(amt));
      const finalStatus =
        body.action === 'complete' ? 'completed' : body.action === 'fail' ? 'failed' : 'rejected';

      if (finalStatus === 'completed') {
        await tx.wallet.update({
          where: { id: wallet.id },
          data: { pendingBalanceInr: moneyString(nextPending) },
        });
        await tx.walletTransaction.updateMany({
          where: { referenceId: payout.id, category: 'payout' },
          data: { status: 'completed', subtitle: `Settled to ${payout.destinationLabel}` },
        });
      } else {
        const refunded = roundMoney(d(wallet.balanceInr).plus(amt));
        await tx.wallet.update({
          where: { id: wallet.id },
          data: {
            balanceInr: moneyString(refunded),
            pendingBalanceInr: moneyString(nextPending),
          },
        });
        await tx.walletTransaction.updateMany({
          where: { referenceId: payout.id, category: 'payout' },
          data: { status: 'failed', subtitle: body.failureReason ?? 'Payout failed/refunded' },
        });
        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            driverId: payout.driverId,
            txType: 'credit',
            category: 'refund',
            title: `Payout Reversal (${payout.destinationLabel})`,
            subtitle: body.failureReason ?? 'Returned to wallet balance',
            amountInr: moneyString(amt),
            balanceBeforeInr: moneyString(wallet.balanceInr),
            balanceAfterInr: moneyString(refunded),
            status: 'completed',
            referenceId: payout.id,
          },
        });
      }

      return tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          status: finalStatus,
          failureReason: body.failureReason ?? null,
          processedByAdminId: req.user!.userId,
          processedAt: new Date(),
        },
      });
    });

    emitToDriver(updated.driverId, 'wallet:payout_updated', {
      payoutId: updated.id,
      status: updated.status,
    });
    res.json(updated);
  })
);

adminRouter.post(
  '/drivers/:driverId/adjustments',
  validateBody(adjustmentSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof adjustmentSchema>;
    const prisma = getPrisma();

    const result = await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { driverId: req.params.driverId } });
      if (!wallet) throw new NotFoundError('Driver wallet not found.');

      const isDebit = body.adjustmentType === 'penalty';
      const amt = roundMoney(body.amountInr);
      const before = d(wallet.balanceInr);
      const after = roundMoney(isDebit ? before.minus(amt) : before.plus(amt));

      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceInr: moneyString(after) },
      });

      const adj = await tx.financialAdjustment.create({
        data: {
          driverId: req.params.driverId,
          rideId: body.rideId ?? null,
          adjustmentType: body.adjustmentType,
          amountInr: moneyString(amt),
          reason: body.reason,
          createdByAdminId: req.user!.userId,
        },
      });

      await tx.driverEarning.create({
        data: {
          driverId: req.params.driverId,
          rideId: body.rideId ?? null,
          earningType: body.adjustmentType === 'incentive' ? 'incentive' : 'adjustment',
          grossFareInr: '0.00',
          incentiveInr: body.adjustmentType === 'incentive' ? moneyString(amt) : '0.00',
          bonusInr: body.adjustmentType === 'bonus' ? moneyString(amt) : '0.00',
          adjustmentInr: isDebit ? `-${moneyString(amt)}` : moneyString(amt),
          netEarningInr: isDebit ? `-${moneyString(amt)}` : moneyString(amt),
        },
      });

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          driverId: req.params.driverId,
          txType: isDebit ? 'debit' : 'credit',
          category: body.adjustmentType === 'incentive' ? 'incentive' : 'adjustment',
          title: `${body.adjustmentType.replace(/_/g, ' ').toUpperCase()}`,
          subtitle: body.reason,
          amountInr: moneyString(amt),
          balanceBeforeInr: moneyString(before),
          balanceAfterInr: moneyString(after),
          status: 'completed',
          referenceId: adj.id,
        },
      });

      const groupId = crypto.randomUUID();
      await tx.financialLedger.create({
        data: {
          entryGroupId: groupId,
          accountSide: 'driver_wallet',
          direction: isDebit ? 'debit' : 'credit',
          amountInr: moneyString(amt),
          referenceType: 'financial_adjustment',
          referenceId: adj.id,
          description: body.reason,
        },
      });

      return adj;
    });

    res.status(201).json(result);
  })
);
