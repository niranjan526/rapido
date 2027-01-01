import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { moneyNumber } from '../../utils/decimal.js';
import { NotFoundError } from '../../utils/errors.js';
import * as adminGovernanceService from './adminGovernance.service.js';
import * as adminOpsService from './adminOps.service.js';
import { adminPassRouter } from './adminPass.routes.js';
import * as adminPortalService from './adminPortal.service.js';
import { requireSuperAdmin } from './adminShared.js';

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

const portalPayoutStatusSchema = z.object({
  status: z.enum(['Processed', 'Held', 'Pending']),
  failureReason: z.string().trim().optional(),
});

const walletCreditSchema = z.object({
  amount: z.coerce.number().positive(),
  reason: z.string().trim().optional(),
});

const customerStatusSchema = z.object({
  status: z.enum(['Active', 'Flagged', 'Suspended']),
});

const rideAssignSchema = z
  .object({
    captainId: z.string().trim().optional(),
    captainName: z.string().trim().optional(),
    isReassignment: z.boolean().optional(),
  })
  .refine((d) => Boolean(d.captainId || d.captainName), {
    message: 'captainId or captainName is required.',
  });

const rideStatusSchema = z.object({
  status: z.string().trim().min(2),
  reason: z.string().trim().optional(),
});

const rideDisputeSchema = z.object({
  disputeStatus: z.enum(['Open', 'Resolved']),
  reason: z.string().trim().optional(),
});

const safetyAssignSchema = z.object({
  assignedTo: z.string().trim().min(2),
});

const safetyStatusSchema = z.object({
  status: z.enum(['Open', 'Investigating', 'Resolved']),
  resolutionNote: z.string().trim().optional(),
});

const penaltySchema = z.object({
  driverId: z.string().trim().optional(),
  captainName: z.string().trim().optional(),
  amount: z.coerce.number().positive(),
  reason: z.string().trim().min(3),
});

const refundDisputeSchema = z.object({
  transactionId: z.string().trim().optional(),
  customerId: z.string().trim().optional(),
  amount: z.coerce.number().nonnegative().optional(),
  note: z.string().trim().min(2),
});

const portalFareUpdateSchema = z.object({
  zone: z.string().trim().optional(),
  baseFare: z.coerce.number().nonnegative().optional(),
  perKmRate: z.coerce.number().nonnegative().optional(),
  perMinRate: z.coerce.number().nonnegative().optional(),
  waitingChargePerMin: z.coerce.number().nonnegative().optional(),
  minFare: z.coerce.number().nonnegative().optional(),
  surgeMultiplier: z.coerce.number().min(1).optional(),
});

const createPromoSchema = z.object({
  code: z.string().trim().min(2),
  title: z.string().trim().optional(),
  discountAmount: z.coerce.number().positive(),
  discountPercent: z.coerce.number().int().min(1).max(100).optional(),
  minFare: z.coerce.number().nonnegative().optional(),
});

const createAdminUserSchema = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).optional(),
  role: z.enum(['ADMIN', 'SUPER_ADMIN']).default('ADMIN'),
  subRole: z
    .enum(['SUPER_ADMIN', 'OPERATIONS_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_AGENT'])
    .optional(),
  zone: z.string().trim().default('Hyderabad'),
  permissions: z.array(z.string()).default([]),
  restrictedModules: z.array(z.string()).optional(),
});

const updateAdminUserSchema = z.object({
  name: z.string().trim().min(2).optional(),
  zone: z.string().trim().optional(),
  role: z.enum(['ADMIN', 'SUPER_ADMIN']).optional(),
  subRole: z
    .enum(['SUPER_ADMIN', 'OPERATIONS_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_AGENT'])
    .optional(),
  permissions: z.array(z.string()).optional(),
  restrictedModules: z.array(z.string()).optional(),
});

const createRoleSchema = z.object({
  roleKey: z
    .enum(['SUPER_ADMIN', 'OPERATIONS_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_AGENT'])
    .optional(),
  displayName: z.string().trim().min(2),
  description: z.string().trim().default('Scoped operational role'),
  modules: z.array(z.string()).default([]),
});

const createCitySchema = z.object({
  name: z.string().trim().min(2),
  state: z.string().trim().min(2),
  zones: z.array(z.string()).default(['Central Zone']),
  active: z.boolean().optional(),
  serviceAvailable: z.boolean().optional(),
  passEnabled: z.boolean().optional(),
  assignedAdminEmails: z.array(z.string()).optional(),
});

const createCommissionSchema = z.object({
  scope: z.enum(['Global', 'City', 'Ride Type']),
  target: z.string().trim().min(2),
  commissionPct: z.coerce.number().min(0).max(50),
  passFixedPayoutPerRide: z.coerce.number().nonnegative().default(42),
  passFixedPayoutPerKm: z.coerce.number().nonnegative().default(8.5),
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
    const updated = await adminOpsService.processAdminPayoutDecision({
      payoutId: req.params.payoutId,
      adminUserId: req.user!.userId,
      action: req.body.action,
      failureReason: req.body.failureReason,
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

// ============================================================================
// PORTAL OPERATIONS: OVERVIEW, CUSTOMERS, RIDES, SAFETY, FINANCE & FARES
// ============================================================================

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const overview = await adminOpsService.getAdminOverviewSnapshot();
    res.json({ ok: true, data: overview });
  })
);

adminRouter.get(
  '/customers',
  asyncHandler(async (_req, res) => {
    const customers = await adminOpsService.listPortalCustomers();
    res.json({ ok: true, customers, data: customers });
  })
);

adminRouter.post(
  '/customers/:id/wallet-credit',
  validateBody(walletCreditSchema),
  asyncHandler(async (req, res) => {
    const data = await adminOpsService.creditCustomerWalletAdmin({
      customerId: req.params.id,
      adminUserId: req.user!.userId,
      amount: req.body.amount,
      reason: req.body.reason,
    });
    res.json({ ok: true, message: 'Customer wallet credited.', data });
  })
);

adminRouter.patch(
  '/customers/:id/status',
  validateBody(customerStatusSchema),
  asyncHandler(async (req, res) => {
    const customer = await adminOpsService.updateCustomerStatusAdmin({
      customerId: req.params.id,
      adminUserId: req.user!.userId,
      status: req.body.status,
    });
    res.json({ ok: true, message: `Customer status updated to ${customer.status}.`, data: customer });
  })
);

adminRouter.get(
  '/rides',
  asyncHandler(async (_req, res) => {
    const rides = await adminOpsService.listPortalRides();
    res.json({ ok: true, rides, data: rides });
  })
);

adminRouter.patch(
  '/rides/:id/assign',
  validateBody(rideAssignSchema),
  asyncHandler(async (req, res) => {
    const ride = await adminOpsService.assignCaptainToRideAdmin({
      rideId: req.params.id,
      adminUserId: req.user!.userId,
      captainId: req.body.captainId,
      captainName: req.body.captainName,
      isReassignment: req.body.isReassignment,
    });
    res.json({ ok: true, message: 'Captain assigned to ride.', data: ride });
  })
);

adminRouter.patch(
  '/rides/:id/status',
  validateBody(rideStatusSchema),
  asyncHandler(async (req, res) => {
    const ride = await adminOpsService.updateRideStatusAdmin({
      rideId: req.params.id,
      adminUserId: req.user!.userId,
      status: req.body.status,
      reason: req.body.reason,
    });
    res.json({ ok: true, message: `Ride status updated to ${ride.status}.`, data: ride });
  })
);

adminRouter.patch(
  '/rides/:id/dispute',
  validateBody(rideDisputeSchema),
  asyncHandler(async (req, res) => {
    const ride = await adminOpsService.resolveRideDisputeAdmin({
      rideId: req.params.id,
      adminUserId: req.user!.userId,
      disputeStatus: req.body.disputeStatus,
      reason: req.body.reason,
    });
    res.json({ ok: true, message: `Ride dispute marked ${req.body.disputeStatus}.`, data: ride });
  })
);

adminRouter.get(
  '/safety',
  asyncHandler(async (_req, res) => {
    const tickets = await adminOpsService.listPortalSafetyTickets();
    res.json({ ok: true, tickets, data: tickets });
  })
);

adminRouter.patch(
  '/safety/:id/assign',
  validateBody(safetyAssignSchema),
  asyncHandler(async (req, res) => {
    const ticket = await adminOpsService.assignSafetyTicketAdmin({
      id: req.params.id,
      adminUserId: req.user!.userId,
      assignedTo: req.body.assignedTo,
    });
    res.json({ ok: true, message: 'Ticket assignee updated.', data: ticket });
  })
);

adminRouter.patch(
  '/safety/:id/status',
  validateBody(safetyStatusSchema),
  asyncHandler(async (req, res) => {
    const ticket = await adminOpsService.updateSafetyTicketStatusAdmin({
      id: req.params.id,
      adminUserId: req.user!.userId,
      status: req.body.status,
      resolutionNote: req.body.resolutionNote,
    });
    res.json({ ok: true, message: `Ticket status updated to ${ticket.status}.`, data: ticket });
  })
);

adminRouter.get(
  '/payments',
  asyncHandler(async (_req, res) => {
    const data = await adminOpsService.listPortalPaymentsAndPayouts();
    res.json({ ok: true, data });
  })
);

adminRouter.patch(
  '/payouts/:payoutId',
  validateBody(portalPayoutStatusSchema),
  asyncHandler(async (req, res) => {
    const action = req.body.status === 'Processed' ? 'complete' : 'reject';
    await adminOpsService.processAdminPayoutDecision({
      payoutId: req.params.payoutId,
      adminUserId: req.user!.userId,
      action,
      failureReason: req.body.failureReason ?? 'Placed on hold by administrator',
    });
    const { payouts } = await adminOpsService.listPortalPaymentsAndPayouts();
    const updated = payouts.find((p) => p.id === req.params.payoutId);
    res.json({ ok: true, message: `Payout marked ${req.body.status}.`, data: updated });
  })
);

adminRouter.post(
  '/penalties',
  validateBody(penaltySchema),
  asyncHandler(async (req, res) => {
    const data = await adminOpsService.recordDriverPenaltyAdmin({
      adminUserId: req.user!.userId,
      driverId: req.body.driverId,
      captainName: req.body.captainName,
      amount: req.body.amount,
      reason: req.body.reason,
    });
    res.status(201).json({ ok: true, message: 'Penalty deduction recorded.', data });
  })
);

adminRouter.post(
  '/refunds',
  validateBody(refundDisputeSchema),
  asyncHandler(async (req, res) => {
    const data = await adminOpsService.resolvePaymentDisputeAdmin({
      adminUserId: req.user!.userId,
      transactionId: req.body.transactionId,
      customerId: req.body.customerId,
      amount: req.body.amount,
      note: req.body.note,
    });
    res.json({ ok: true, message: 'Dispute refund processed.', data });
  })
);

adminRouter.get(
  '/fares',
  asyncHandler(async (_req, res) => {
    const data = await adminOpsService.listPortalFaresAndPromos();
    res.json({ ok: true, data });
  })
);

adminRouter.patch(
  '/fares/:vehicleCategory',
  validateBody(portalFareUpdateSchema),
  asyncHandler(async (req, res) => {
    const updated = await adminOpsService.updatePortalRateCardAdmin({
      vehicleKey: req.params.vehicleCategory,
      adminUserId: req.user!.userId,
      ...req.body,
    });
    res.json({ ok: true, message: 'Rate card updated.', data: updated });
  })
);

adminRouter.get(
  '/promos',
  asyncHandler(async (_req, res) => {
    const { promos } = await adminOpsService.listPortalFaresAndPromos();
    res.json({ ok: true, promos, data: promos });
  })
);

adminRouter.post(
  '/promos',
  validateBody(createPromoSchema),
  asyncHandler(async (req, res) => {
    const promo = await adminOpsService.createPromoCodeAdmin({
      adminUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json({ ok: true, message: 'Promo code created.', data: promo });
  })
);

adminRouter.patch(
  '/promos/:code',
  asyncHandler(async (req, res) => {
    const promo = await adminOpsService.togglePromoCodeAdmin({
      code: req.params.code,
      adminUserId: req.user!.userId,
      active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
    });
    res.json({ ok: true, message: 'Promo code updated.', data: promo });
  })
);

// Passes & Subscriptions Admin Module
adminRouter.use(adminPassRouter);

// ============================================================================
// SUPER ADMIN GOVERNANCE (/api/admin/super/*)
// ============================================================================

adminRouter.get(
  '/super/overview',
  asyncHandler(async (_req, res) => {
    const data = await adminGovernanceService.getSuperAdminGovernanceSnapshot();
    res.json({ ok: true, data });
  })
);

adminRouter.get(
  '/super/monitoring',
  asyncHandler(async (_req, res) => {
    const serviceHealth = await adminGovernanceService.getSystemHealthDiagnostics();
    res.json({ ok: true, data: serviceHealth });
  })
);

adminRouter.post(
  '/super/admins',
  requireSuperAdmin,
  validateBody(createAdminUserSchema),
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.createPortalAdminUser({
      actorAdminUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json({ ok: true, message: 'Administrator created.', data });
  })
);

adminRouter.patch(
  '/super/admins/:id',
  requireSuperAdmin,
  validateBody(updateAdminUserSchema),
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.updatePortalAdminUser({
      actorAdminUserId: req.user!.userId,
      adminId: req.params.id,
      ...req.body,
    });
    res.json({ ok: true, message: 'Administrator updated.', data });
  })
);

adminRouter.patch(
  '/super/admins/:id/status',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.togglePortalAdminUserStatus({
      actorAdminUserId: req.user!.userId,
      adminId: req.params.id,
    });
    res.json({ ok: true, message: `Administrator ${data.status.toLowerCase()}.`, data });
  })
);

adminRouter.post(
  '/super/roles',
  requireSuperAdmin,
  validateBody(createRoleSchema),
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.createPortalRole({
      actorAdminUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json({ ok: true, data });
  })
);

adminRouter.patch(
  '/super/roles/:id',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.updatePortalRoleModules({
      actorAdminUserId: req.user!.userId,
      roleId: req.params.id,
      modules: Array.isArray(req.body?.modules) ? req.body.modules.map(String) : [],
    });
    res.json({ ok: true, data });
  })
);

adminRouter.delete(
  '/super/roles/:id',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.deletePortalRole({
      actorAdminUserId: req.user!.userId,
      roleId: req.params.id,
    });
    res.json({ ok: true, data });
  })
);

adminRouter.post(
  '/super/cities',
  requireSuperAdmin,
  validateBody(createCitySchema),
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.createPortalCity({
      actorAdminUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json({ ok: true, data });
  })
);

adminRouter.patch(
  '/super/cities/:id',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.updatePortalCity({
      actorAdminUserId: req.user!.userId,
      cityId: req.params.id,
      ...(Array.isArray(req.body?.zones) ? { zones: req.body.zones.map(String) } : {}),
      ...(typeof req.body?.active === 'boolean' ? { active: req.body.active } : {}),
      ...(typeof req.body?.serviceAvailable === 'boolean'
        ? { serviceAvailable: req.body.serviceAvailable }
        : {}),
      ...(typeof req.body?.passEnabled === 'boolean'
        ? { passEnabled: req.body.passEnabled }
        : {}),
      ...(Array.isArray(req.body?.assignedAdminEmails)
        ? { assignedAdminEmails: req.body.assignedAdminEmails.map(String) }
        : {}),
    });
    res.json({ ok: true, data });
  })
);

adminRouter.post(
  '/super/commissions',
  requireSuperAdmin,
  validateBody(createCommissionSchema),
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.createPortalCommissionRule({
      actorAdminUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json({ ok: true, data });
  })
);

adminRouter.patch(
  '/super/commissions/:id',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.updatePortalCommissionRule({
      actorAdminUserId: req.user!.userId,
      ruleId: req.params.id,
      ...(req.body?.commissionPct !== undefined
        ? { commissionPct: Number(req.body.commissionPct) }
        : {}),
      ...(req.body?.passFixedPayoutPerRide !== undefined
        ? { passFixedPayoutPerRide: Number(req.body.passFixedPayoutPerRide) }
        : {}),
      ...(req.body?.passFixedPayoutPerKm !== undefined
        ? { passFixedPayoutPerKm: Number(req.body.passFixedPayoutPerKm) }
        : {}),
    });
    res.json({ ok: true, data });
  })
);

adminRouter.patch(
  '/super/settings',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const data = await adminGovernanceService.updatePlatformGovernanceSettings({
      actorAdminUserId: req.user!.userId,
      featureFlags: req.body?.featureFlags,
      globalPolicies: req.body?.globalPolicies,
    });
    res.json({ ok: true, data });
  })
);
