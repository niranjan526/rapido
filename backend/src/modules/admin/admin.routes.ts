import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { emitToDriver } from '../../realtime/socket.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import * as adminPortalService from './adminPortal.service.js';

const verifyDriverSchema = z.object({
  status: z.enum(['verified', 'action_required', 'rejected', 'suspended']),
  rejectionReason: z.string().trim().optional(),
});

const portalRiderKycSchema = z.object({
  status: z.enum([
    'Approved',
    'Rejected',
    'Pending',
    'Suspended',
    'verified',
    'rejected',
    'action_required',
    'pending_verification',
    'suspended',
  ]),
  rejectionReason: z.string().trim().optional(),
});

const verifyDocumentSchema = z.object({
  status: z.enum(['verified', 'rejected', 'expired']),
  rejectionReason: z.string().trim().optional(),
});

const verifyVehicleSchema = z.object({
  approvalStatus: z.enum(['verified', 'rejected']),
  rejectionReason: z.string().trim().optional(),
});

const processPayoutSchema = z.object({
  action: z.enum(['complete', 'fail', 'reject']),
  failureReason: z.string().trim().optional(),
});

const updatePricingSchema = z.object({
  baseFareInr: z.number().nonnegative().optional(),
  baseDistanceKm: z.number().nonnegative().optional(),
  perKmRateInr: z.number().nonnegative().optional(),
  perMinuteRateInr: z.number().nonnegative().optional(),
  waitingChargePerMinInr: z.number().nonnegative().optional(),
  freeWaitingMinutes: z.number().int().nonnegative().optional(),
  minimumFareInr: z.number().nonnegative().optional(),
  surgeMultiplierMax: z.number().min(1).optional(),
  nightChargePercent: z.number().nonnegative().optional(),
  gstPercent: z.number().nonnegative().optional(),
  commissionPercent: z.number().min(0).max(50).optional(),
  cancellationFeeInr: z.number().nonnegative().optional(),
  cancellationFreeWaitMins: z.number().int().nonnegative().optional(),
  accessPassFeeInr: z.number().nonnegative().optional(),
  accessPassDurationMode: z.enum(['end_of_day', 'rolling_24h']).optional(),
  accessPassAppliesToPassRides: z.boolean().optional(),
  passRideIncentiveDefaultInr: z.number().nonnegative().optional(),
});

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

adminRouter.get(
  '/drivers',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const drivers = await prisma.driver.findMany({
      include: {
        user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
        documents: true,
        vehicles: { include: { vehicle: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ drivers });
  })
);

adminRouter.patch(
  '/drivers/:driverId/verify',
  validateBody(verifyDriverSchema),
  asyncHandler(async (req, res) => {
    const { driver } = await adminPortalService.applyDriverVerificationDecision({
      driverId: req.params.driverId,
      adminUserId: req.user!.userId,
      targetStatus: req.body.status,
      rejectionReason: req.body.rejectionReason,
    });
    res.json(driver);
  })
);

adminRouter.get(
  '/riders',
  asyncHandler(async (_req, res) => {
    const riders = await adminPortalService.listPortalRiders();
    res.json({
      ok: true,
      riders,
      data: riders,
    });
  })
);

adminRouter.patch(
  '/riders/:id/kyc',
  validateBody(portalRiderKycSchema),
  asyncHandler(async (req, res) => {
    const targetStatus = adminPortalService.resolvePortalKycStatusToDb(req.body.status);
    const { portalRider } = await adminPortalService.applyDriverVerificationDecision({
      driverId: req.params.id,
      adminUserId: req.user!.userId,
      targetStatus,
      rejectionReason: req.body.rejectionReason,
    });
    res.json({
      ok: true,
      message: `Rider KYC updated to ${portalRider.kycStatus}.`,
      data: portalRider,
    });
  })
);

adminRouter.patch(
  '/riders/:id/suspend',
  asyncHandler(async (req, res) => {
    const { portalRider } = await adminPortalService.applyDriverVerificationDecision({
      driverId: req.params.id,
      adminUserId: req.user!.userId,
      targetStatus: 'suspended',
      rejectionReason:
        typeof req.body?.reason === 'string'
          ? req.body.reason
          : 'Suspended by administrator.',
    });
    res.json({
      ok: true,
      message: 'Rider suspended successfully.',
      data: portalRider,
    });
  })
);

adminRouter.patch(
  '/riders/:id/unsuspend',
  asyncHandler(async (req, res) => {
    const { portalRider } = await adminPortalService.unsuspendPortalRider(
      req.params.id,
      req.user!.userId
    );
    res.json({
      ok: true,
      message: 'Rider unsuspended successfully.',
      data: portalRider,
    });
  })
);

adminRouter.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const notifications = await adminPortalService.listAdminPortalNotifications(req.user!.userId);
    res.json(notifications);
  })
);

adminRouter.patch(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await getPrisma().notification.updateMany({
      where: { userId: req.user!.userId, roleScope: 'admin', isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true, readAll: true });
  })
);

adminRouter.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    await getPrisma().notification.updateMany({
      where: { id: req.params.id, userId: req.user!.userId, roleScope: 'admin' },
      data: { isRead: true },
    });
    res.json({ ok: true, read: true });
  })
);

adminRouter.patch(
  '/documents/:docId/verify',
  validateBody(verifyDocumentSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const doc = await prisma.driverDocument.findUnique({ where: { id: req.params.docId } });
    if (!doc) throw new NotFoundError('Document not found.');

    const updated = await prisma.driverDocument.update({
      where: { id: doc.id },
      data: {
        status: req.body.status,
        rejectionReason: req.body.status === 'verified' ? null : req.body.rejectionReason ?? null,
        reviewedByUserId: req.user!.userId,
        reviewedAt: new Date(),
      },
    });
    res.json({ ...updated, verificationStatus: updated.status });
  })
);

adminRouter.patch(
  '/vehicles/:vehicleId/verify',
  validateBody(verifyVehicleSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const veh = await prisma.vehicle.findUnique({ where: { id: req.params.vehicleId } });
    if (!veh) throw new NotFoundError('Vehicle not found.');

    const updated = await prisma.vehicle.update({
      where: { id: veh.id },
      data: {
        approvalStatus: req.body.approvalStatus,
        rejectionReason:
          req.body.approvalStatus === 'verified' ? null : req.body.rejectionReason ?? null,
      },
    });
    res.json(updated);
  })
);

adminRouter.get(
  '/payouts',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const payouts = await prisma.payoutRequest.findMany({
      where: status ? { status } : {},
      include: { driver: { include: { user: { select: { fullName: true, phone: true } } } } },
      orderBy: { requestedAt: 'desc' },
    });
    res.json({
      payouts: payouts.map((p) => ({
        ...p,
        amountInr: moneyNumber(p.amountInr),
      })),
    });
  })
);

adminRouter.post(
  '/payouts/:payoutId/process',
  validateBody(processPayoutSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const payout = await prisma.payoutRequest.findUnique({
      where: { id: req.params.payoutId },
      include: { driver: true, wallet: true },
    });
    if (!payout) {
      throw new NotFoundError('Payout request not found.');
    }
    if (payout.status !== 'pending' && payout.status !== 'processing') {
      throw new ConflictError(`Payout is already '${payout.status}'.`);
    }

    const amount = d(payout.amountInr);
    const now = new Date();
    const isComplete = req.body.action === 'complete';
    const nextStatus = isComplete
      ? 'completed'
      : req.body.action === 'reject'
        ? 'rejected'
        : 'failed';

    const updated = await prisma.$transaction(async (tx) => {
      const nextPending = d(Math.max(0, d(payout.wallet.pendingInr).minus(amount).toNumber()));
      if (isComplete) {
        await tx.wallet.update({
          where: { id: payout.walletId },
          data: {
            pendingInr: nextPending.toFixed(2),
            lifetimeWithdrawnInr: d(payout.wallet.lifetimeWithdrawnInr).plus(amount).toFixed(2),
          },
        });
      } else {
        const before = d(payout.wallet.balanceInr);
        const refunded = before.plus(amount);
        await tx.wallet.update({
          where: { id: payout.walletId },
          data: {
            pendingInr: nextPending.toFixed(2),
            balanceInr: refunded.toFixed(2),
          },
        });
        await tx.walletTransaction.create({
          data: {
            id: generatePrefixedId('WTX'),
            walletId: payout.walletId,
            userId: payout.driver.userId,
            roleScope: 'captain',
            txType: 'credit',
            category: 'refund',
            title: 'Payout Reversal / Refund',
            subtitle: req.body.failureReason ?? 'Payout settlement unsuccessful',
            amountInr: amount.toFixed(2),
            balanceBeforeInr: before.toFixed(2),
            balanceAfterInr: refunded.toFixed(2),
            status: 'completed',
            referenceId: payout.id,
          },
        });
      }

      await tx.walletTransaction.updateMany({
        where: { referenceId: payout.id, category: 'payout', status: 'pending' },
        data: { status: isComplete ? 'completed' : 'failed' },
      });

      const updatedPayout = await tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          status: nextStatus,
          failureReason: isComplete ? null : req.body.failureReason ?? 'Rejected by admin',
          reviewedById: req.user!.userId,
          settledAt: now,
        },
      });

      await tx.financialLedger.create({
        data: {
          id: generatePrefixedId('LED'),
          driverId: payout.driverId,
          entryType: isComplete ? 'payout_settled' : 'payout_reversed',
          accountBucket: 'payout_clearing',
          direction: isComplete ? 'DEBIT' : 'CREDIT',
          amountInr: amount.toFixed(2),
          referenceId: payout.id,
        },
      });

      await tx.notification.create({
        data: {
          id: generatePrefixedId('NTF'),
          userId: payout.driver.userId,
          roleScope: 'captain',
          kind: 'payment',
          title: isComplete ? 'Payout Completed' : 'Payout Reversed to Wallet',
          body: isComplete
            ? `₹${amount.toFixed(2)} settled to ${payout.destination}.`
            : `Payout ₹${amount.toFixed(2)} was returned to your wallet balance.`,
        },
      });

      return updatedPayout;
    });

    emitToDriver(payout.driverId, 'wallet:payout_processed', {
      payoutId: updated.id,
      status: updated.status,
      amountInr: moneyNumber(updated.amountInr),
    });

    res.json({
      ...updated,
      amountInr: moneyNumber(updated.amountInr),
    });
  })
);

adminRouter.get(
  '/pricing-configs',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const configs = await prisma.pricingConfig.findMany({
      orderBy: { vehicleCategory: 'asc' },
    });
    res.json({ configs });
  })
);

adminRouter.put(
  '/pricing-configs/:vehicleCategory',
  validateBody(updatePricingSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.pricingConfig.findUnique({
      where: { vehicleCategory: req.params.vehicleCategory },
    });
    if (!existing) {
      throw new NotFoundError('Vehicle pricing configuration not found.');
    }

    const body = req.body;
    const updated = await prisma.pricingConfig.update({
      where: { id: existing.id },
      data: {
        ...(body.baseFareInr !== undefined ? { baseFareInr: body.baseFareInr.toFixed(2) } : {}),
        ...(body.baseDistanceKm !== undefined
          ? { baseDistanceKm: body.baseDistanceKm.toFixed(2) }
          : {}),
        ...(body.perKmRateInr !== undefined
          ? { perKmRateInr: body.perKmRateInr.toFixed(2) }
          : {}),
        ...(body.perMinuteRateInr !== undefined
          ? { perMinuteRateInr: body.perMinuteRateInr.toFixed(2) }
          : {}),
        ...(body.waitingChargePerMinInr !== undefined
          ? { waitingChargePerMinInr: body.waitingChargePerMinInr.toFixed(2) }
          : {}),
        ...(body.freeWaitingMinutes !== undefined
          ? { freeWaitingMinutes: body.freeWaitingMinutes }
          : {}),
        ...(body.minimumFareInr !== undefined
          ? { minimumFareInr: body.minimumFareInr.toFixed(2) }
          : {}),
        ...(body.surgeMultiplierMax !== undefined
          ? { surgeMultiplierMax: body.surgeMultiplierMax.toFixed(2) }
          : {}),
        ...(body.nightChargePercent !== undefined
          ? { nightChargePercent: body.nightChargePercent.toFixed(2) }
          : {}),
        ...(body.gstPercent !== undefined ? { gstPercent: body.gstPercent.toFixed(2) } : {}),
        ...(body.commissionPercent !== undefined
          ? { commissionPercent: body.commissionPercent.toFixed(2) }
          : {}),
        ...(body.cancellationFeeInr !== undefined
          ? { cancellationFeeInr: body.cancellationFeeInr.toFixed(2) }
          : {}),
        ...(body.cancellationFreeWaitMins !== undefined
          ? { cancellationFreeWaitMins: body.cancellationFreeWaitMins }
          : {}),
        ...(body.accessPassFeeInr !== undefined
          ? { accessPassFeeInr: body.accessPassFeeInr.toFixed(2) }
          : {}),
        ...(body.accessPassDurationMode !== undefined
          ? { accessPassDurationMode: body.accessPassDurationMode }
          : {}),
        ...(body.accessPassAppliesToPassRides !== undefined
          ? { accessPassAppliesToPassRides: body.accessPassAppliesToPassRides }
          : {}),
        ...(body.passRideIncentiveDefaultInr !== undefined
          ? { passRideIncentiveDefaultInr: body.passRideIncentiveDefaultInr.toFixed(2) }
          : {}),
        updatedByAdminId: req.user!.userId,
      },
    });
    res.json(updated);
  })
);
