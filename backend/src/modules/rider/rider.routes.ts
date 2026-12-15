import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/db.js';
import { authenticate, optionalAuthenticate, requireRole } from '../../middlewares/auth.js';
import { uploadMiddleware } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import * as ridesService from '../rides/rides.service.js';
import * as riderService from './rider.service.js';

const applicationSchema = z.object({
  firstName: z.string().trim().min(2),
  lastName: z.string().trim().min(1),
  dob: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, 'Date of birth must be DD/MM/YYYY.'),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(10).max(15),
  password: z.string().min(6).default('captain123'),
  city: z.string().optional(),
  avatarUrl: z.string().optional(),
});

const vehicleSchema = z.object({
  riderUserId: z.string().optional(),
  vehicleCategory: z.enum(['bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van']),
  make: z.string().trim().min(1),
  model: z.string().trim().min(1),
  plateNumber: z.string().trim().min(4),
  color: z.string().trim().min(2),
  manufactureYear: z.coerce.number().int().min(2008),
});

const availabilitySchema = z.object({
  isOnline: z.boolean().optional(),
  currentHubId: z.string().optional(),
});

const reassignmentSchema = z.object({
  rideId: z.string().min(1),
  passId: z.string().optional(),
  mode: z.enum(['colleague', 'dispatcher']),
  targetRiderId: z.string().optional(),
  reason: z.string().trim().min(3),
});

const withdrawSchema = z.object({
  amountInr: z.number().min(100, 'Minimum withdrawal amount is ₹100.'),
  payoutMethod: z.enum(['upi', 'bank']),
  destinationLabel: z.string().trim().min(3),
});

const updateServicesSchema = z.object({
  services: z.record(z.boolean()),
});

const updateRiderProfileSchema = z.object({
  fullName: z.string().trim().min(2).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().min(10).max(15).optional(),
  city: z.string().trim().min(2).optional(),
});

const updateRiderSettingsSchema = z.object({
  riderAppLanguage: z.string().trim().min(2).optional(),
  riderVoiceLanguage: z.string().trim().min(2).optional(),
});

const createRiderTicketSchema = z.object({
  topic: z.string().trim().min(2),
  description: z.string().trim().min(5),
  tripId: z.string().optional(),
});

export const riderRouter = Router();

// Onboarding / KYC Endpoints
riderRouter.post(
  '/onboarding/applications',
  validateBody(applicationSchema),
  asyncHandler(async (req, res) => {
    const result = await riderService.submitRiderApplication(req.body);
    res.status(201).json(result);
  })
);

riderRouter.post(
  '/onboarding/documents',
  optionalAuthenticate,
  uploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    const riderUserId = req.user?.userId ?? (req.body?.riderUserId as string | undefined);
    const docType = req.body?.docType as
      | 'drivingLicence'
      | 'vehicleRc'
      | 'aadhaarCard'
      | 'panCard'
      | 'profilePhoto'
      | undefined;

    if (!riderUserId) {
      throw new BadRequestError('Authenticated captain or riderUserId is required.');
    }
    if (!docType || !['drivingLicence', 'vehicleRc', 'aadhaarCard', 'panCard', 'profilePhoto'].includes(docType)) {
      throw new BadRequestError('Valid docType is required.');
    }
    if (!req.file) {
      throw new BadRequestError('Document file is required.');
    }

    const doc = await riderService.upsertRiderDocument(riderUserId, {
      docType,
      fileUrl: `/uploads/${req.file.filename}`,
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSizeBytes: req.file.size,
    });
    res.status(201).json(doc);
  })
);

riderRouter.post(
  '/onboarding/vehicle',
  optionalAuthenticate,
  uploadMiddleware.fields([
    { name: 'frontView', maxCount: 1 },
    { name: 'sideView', maxCount: 1 },
    { name: 'rearView', maxCount: 1 },
  ]),
  validateBody(vehicleSchema),
  asyncHandler(async (req, res) => {
    const riderUserId = req.user?.userId ?? req.body.riderUserId;
    if (!riderUserId) {
      throw new BadRequestError('Authenticated captain or riderUserId is required.');
    }
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const images = {
      ...(files.frontView?.[0] ? { frontView: `/uploads/${files.frontView[0].filename}` } : {}),
      ...(files.sideView?.[0] ? { sideView: `/uploads/${files.sideView[0].filename}` } : {}),
      ...(files.rearView?.[0] ? { rearView: `/uploads/${files.rearView[0].filename}` } : {}),
    };
    const vehicle = await riderService.upsertRiderVehicle(riderUserId, {
      ...req.body,
      images,
    });
    res.status(201).json(vehicle);
  })
);

riderRouter.get(
  '/onboarding/status/:applicationId',
  asyncHandler(async (req, res) => {
    const status = await riderService.getApplicationStatus(req.params.applicationId);
    res.json(status);
  })
);

// Authenticated Captain Endpoints
riderRouter.use(authenticate, requireRole('captain'));

riderRouter.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const data = await riderService.getRiderDashboard(req.user!.userId);
    res.json(data);
  })
);

riderRouter.patch(
  '/availability',
  validateBody(availabilitySchema),
  asyncHandler(async (req, res) => {
    const result = await riderService.updateRiderAvailability(req.user!.userId, req.body);
    res.json(result);
  })
);

riderRouter.post(
  '/requests/:rideId/accept',
  asyncHandler(async (req, res) => {
    const result = await riderService.acceptRideRequest(req.user!.userId, req.params.rideId);
    res.json(result);
  })
);

riderRouter.post(
  '/requests/:rideId/decline',
  asyncHandler(async (req, res) => {
    res.json({ declined: true, rideId: req.params.rideId });
  })
);

riderRouter.post(
  '/rides/:rideId/complete',
  asyncHandler(async (req, res) => {
    const result = await ridesService.completeRide(req.params.rideId, {
      actualDistanceKm: req.body?.actualDistanceKm,
      idempotencyKey: req.body?.idempotencyKey ?? `cap-complete-${req.params.rideId}`,
    });
    res.json(result);
  })
);

riderRouter.post(
  '/rides/:rideId/cancel',
  asyncHandler(async (req, res) => {
    const result = await ridesService.cancelRideWithoutDeduction(
      req.params.rideId,
      req.body?.reason ?? 'Cancelled by captain'
    );
    res.json(result);
  })
);

riderRouter.get(
  '/passes',
  asyncHandler(async (req, res) => {
    const data = await riderService.listRiderPassesAndColleagues(req.user!.userId);
    res.json(data);
  })
);

riderRouter.post(
  '/passes/reassignment',
  validateBody(reassignmentSchema),
  asyncHandler(async (req, res) => {
    const result = await riderService.requestPassReassignment(req.user!.userId, req.body);
    res.json(result);
  })
);

riderRouter.get(
  '/earnings',
  asyncHandler(async (req, res) => {
    const period = typeof req.query.period === 'string' ? req.query.period : 'today';
    const data = await riderService.getRiderEarningsAndOrders(req.user!.userId, period);
    res.json(data);
  })
);

riderRouter.get(
  '/rate-card',
  asyncHandler(async (req, res) => {
    const data = await riderService.getRiderRateCardAndIncentives(req.user!.userId);
    res.json(data);
  })
);

riderRouter.post(
  '/access-pass/activate',
  asyncHandler(async (req, res) => {
    const result = await riderService.activateDailyZeroCommissionAccessPass(req.user!.userId);
    res.status(201).json(result);
  })
);

riderRouter.post(
  '/wallet/withdraw',
  validateBody(withdrawSchema),
  asyncHandler(async (req, res) => {
    const result = await riderService.withdrawCaptainWallet(req.user!.userId, req.body);
    res.status(201).json(result);
  })
);

riderRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const rpRes = await query(
      `SELECT rp.*, u.full_name, u.email, u.phone, u.avatar_url
       FROM rider_profiles rp JOIN users u ON u.id = rp.user_id
       WHERE rp.user_id = $1`,
      [req.user!.userId]
    );
    if (rpRes.rowCount === 0) throw new NotFoundError('Captain profile not found.');

    const docs = await query('SELECT * FROM rider_documents WHERE rider_user_id = $1', [
      req.user!.userId,
    ]);
    const veh = await query('SELECT * FROM vehicles WHERE rider_user_id = $1 AND is_active = TRUE LIMIT 1', [
      req.user!.userId,
    ]);
    const services = await query('SELECT service_key, enabled FROM rider_services WHERE rider_user_id = $1', [
      req.user!.userId,
    ]);

    const p = rpRes.rows[0];
    res.json({
      userId: p.user_id,
      fullName: p.full_name,
      email: p.email,
      phone: p.phone,
      avatarUrl: p.avatar_url,
      captainCode: p.captain_code,
      city: p.city,
      kycStatus: p.kyc_status,
      rating: Number(p.rating),
      totalTrips: p.total_trips,
      referralCode: p.referral_code,
      vehicle: veh.rows[0] ?? null,
      documents: docs.rows,
      services: services.rows,
    });
  })
);

riderRouter.get(
  '/id-card',
  asyncHandler(async (req, res) => {
    const rpRes = await query(
      `SELECT rp.captain_code, rp.kyc_status, rp.rating, u.full_name, u.phone, v.plate_number, v.make, v.model
       FROM rider_profiles rp
       JOIN users u ON u.id = rp.user_id
       LEFT JOIN vehicles v ON v.rider_user_id = rp.user_id AND v.is_active = TRUE
       WHERE rp.user_id = $1`,
      [req.user!.userId]
    );
    if (rpRes.rowCount === 0) throw new NotFoundError('Captain ID card unavailable.');
    const row = rpRes.rows[0];
    res.json({
      captainCode: row.captain_code,
      fullName: row.full_name,
      phone: row.phone,
      kycStatus: row.kyc_status,
      rating: Number(row.rating),
      vehicleLabel: row.plate_number ? `${row.make} ${row.model} • ${row.plate_number}` : 'Pending vehicle',
      qrVerificationPayload: `ULTRA_RAPIDO_CAPTAIN:${row.captain_code}:${req.user!.userId}`,
    });
  })
);

riderRouter.patch(
  '/services',
  validateBody(updateServicesSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof updateServicesSchema>;
    for (const [serviceKey, enabled] of Object.entries(body.services)) {
      await query(
        `UPDATE rider_services SET enabled = $1 WHERE rider_user_id = $2 AND service_key = $3`,
        [enabled, req.user!.userId, serviceKey]
      );
    }
    const updated = await query('SELECT service_key, enabled FROM rider_services WHERE rider_user_id = $1', [
      req.user!.userId,
    ]);
    res.json(updated.rows);
  })
);

riderRouter.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const data = await riderService.getRiderEarningsAndOrders(req.user!.userId, 'all');
    res.json(data.orders);
  })
);

riderRouter.patch(
  '/profile',
  validateBody(updateRiderProfileSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof updateRiderProfileSchema>;
    const curUser = await query('SELECT full_name, email, phone FROM users WHERE id = $1', [
      req.user!.userId,
    ]);
    const curRider = await query('SELECT city FROM rider_profiles WHERE user_id = $1', [
      req.user!.userId,
    ]);
    if (curUser.rowCount === 0 || curRider.rowCount === 0) {
      throw new NotFoundError('Captain profile not found.');
    }

    await query(
      `UPDATE users SET full_name = $1, email = $2, phone = $3, updated_at = NOW() WHERE id = $4`,
      [
        body.fullName ?? curUser.rows[0].full_name,
        body.email ?? curUser.rows[0].email,
        body.phone ?? curUser.rows[0].phone,
        req.user!.userId,
      ]
    );
    await query(
      `UPDATE rider_profiles SET city = $1, updated_at = NOW() WHERE user_id = $2`,
      [body.city ?? curRider.rows[0].city, req.user!.userId]
    );

    res.json({
      fullName: body.fullName ?? curUser.rows[0].full_name,
      email: body.email ?? curUser.rows[0].email,
      phone: body.phone ?? curUser.rows[0].phone,
      city: body.city ?? curRider.rows[0].city,
    });
  })
);

riderRouter.patch(
  '/settings',
  validateBody(updateRiderSettingsSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof updateRiderSettingsSchema>;
    const existing = await query(
      'SELECT rider_app_language, rider_voice_language FROM user_settings WHERE user_id = $1',
      [req.user!.userId]
    );
    const cur = existing.rows[0];
    const updated = await query(
      `UPDATE user_settings
       SET rider_app_language = $1, rider_voice_language = $2, updated_at = NOW()
       WHERE user_id = $3
       RETURNING rider_app_language, rider_voice_language`,
      [
        body.riderAppLanguage ?? cur?.rider_app_language ?? 'en',
        body.riderVoiceLanguage ?? cur?.rider_voice_language ?? 'en',
        req.user!.userId,
      ]
    );
    res.json({
      riderAppLanguage: updated.rows[0].rider_app_language,
      riderVoiceLanguage: updated.rows[0].rider_voice_language,
    });
  })
);

riderRouter.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT id, category, title, body, is_read, created_at
       FROM notifications
       WHERE user_id = $1 AND role_scope = 'captain'
       ORDER BY created_at DESC`,
      [req.user!.userId]
    );
    res.json(
      result.rows.map((row) => ({
        id: row.id,
        category: row.category,
        title: row.title,
        body: row.body,
        read: row.is_read,
        timestampLabel: new Date(row.created_at).toLocaleString('en-IN'),
      }))
    );
  })
);

riderRouter.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const updated = await query(
      `UPDATE notifications SET is_read = TRUE
       WHERE id = $1 AND user_id = $2 AND role_scope = 'captain'
       RETURNING id`,
      [req.params.id, req.user!.userId]
    );
    if (updated.rowCount === 0) throw new NotFoundError('Notification not found.');
    res.json({ id: updated.rows[0].id, read: true });
  })
);

riderRouter.get(
  '/tickets',
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT * FROM support_tickets
       WHERE user_id = $1 AND role_scope = 'captain'
       ORDER BY created_at DESC`,
      [req.user!.userId]
    );
    res.json(result.rows);
  })
);

riderRouter.post(
  '/tickets',
  uploadMiddleware.single('attachment'),
  validateBody(createRiderTicketSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createRiderTicketSchema>;
    const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const inserted = await query(
      `INSERT INTO support_tickets (id, user_id, role_scope, trip_id, topic, description, attachment_url, status)
       VALUES ($1, $2, 'captain', $3, $4, $5, $6, 'open')
       RETURNING *`,
      [
        generatePrefixedId('TKT'),
        req.user!.userId,
        body.tripId ?? null,
        body.topic,
        body.description,
        attachmentUrl,
      ]
    );
    res.status(201).json(inserted.rows[0]);
  })
);
