import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/db.js';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generateOpaqueToken, generatePrefixedId } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';

const contactSchema = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().min(10).max(16),
  relationship: z.string().trim().min(2).default('Family'),
});

const sosSchema = z.object({
  tripId: z.string().optional(),
  locationLabel: z.string().trim().min(2),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

const shareRideSchema = z.object({
  tripId: z.string().min(2),
  contactIds: z.array(z.string()).default([]),
});

const confirmSafePlaceSchema = z.object({
  safePlaceId: z.string().min(1),
  tripId: z.string().optional(),
});

export const safetyRouter = Router();
safetyRouter.use(authenticate);

safetyRouter.get(
  '/trusted-contacts',
  asyncHandler(async (req, res) => {
    const result = await query(
      'SELECT * FROM trusted_contacts WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user!.userId]
    );
    res.json(result.rows);
  })
);

safetyRouter.post(
  '/trusted-contacts',
  validateBody(contactSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof contactSchema>;
    const inserted = await query(
      `INSERT INTO trusted_contacts (id, user_id, name, phone, relationship)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [generatePrefixedId('tc'), req.user!.userId, body.name, body.phone, body.relationship]
    );
    res.status(201).json(inserted.rows[0]);
  })
);

safetyRouter.delete(
  '/trusted-contacts/:id',
  asyncHandler(async (req, res) => {
    const del = await query(
      'DELETE FROM trusted_contacts WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.userId]
    );
    if (del.rowCount === 0) throw new NotFoundError('Trusted contact not found.');
    res.json({ deleted: true, id: req.params.id });
  })
);

safetyRouter.post(
  '/sos',
  validateBody(sosSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof sosSchema>;
    const alertId = generatePrefixedId('SOS');
    await query(
      `INSERT INTO emergency_sos_alerts (id, user_id, trip_id, location_label, latitude, longitude, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'dispatched')`,
      [
        alertId,
        req.user!.userId,
        body.tripId ?? null,
        body.locationLabel,
        body.latitude ?? null,
        body.longitude ?? null,
      ]
    );

    const contacts = await query<{ name: string; phone: string }>(
      'SELECT name, phone FROM trusted_contacts WHERE user_id = $1',
      [req.user!.userId]
    );

    await query(
      `INSERT INTO notifications (id, user_id, role_scope, category, title, body)
       VALUES ($1, $2, 'customer', 'safety', 'Emergency SOS Alert Triggered', $3)`,
      [
        generatePrefixedId('NTF'),
        req.user!.userId,
        `SOS ${alertId} dispatched for ${body.locationLabel}. ${contacts.rowCount ?? 0} trusted contact(s) notified.`,
      ]
    );

    res.status(201).json({
      alertId,
      status: 'dispatched',
      locationLabel: body.locationLabel,
      notifiedContactsCount: contacts.rowCount ?? 0,
      emergencyDialNumber: '112',
    });
  })
);

safetyRouter.post(
  '/share-ride',
  validateBody(shareRideSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof shareRideSchema>;
    const token = generateOpaqueToken(12);
    const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    const shareId = generatePrefixedId('SHR');

    await query(
      `INSERT INTO ride_share_links (id, trip_id, user_id, share_token, shared_with_contact_ids, expires_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
      [
        shareId,
        body.tripId,
        req.user!.userId,
        token,
        JSON.stringify(body.contactIds),
        expiresAt,
      ]
    );

    res.status(201).json({
      shareId,
      shareToken: token,
      shareUrl: `https://ultrarapido.in/track/${token}`,
      expiresAtIso: expiresAt,
      sharedWithCount: body.contactIds.length,
    });
  })
);

safetyRouter.post(
  '/confirm-safe-place',
  validateBody(confirmSafePlaceSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof confirmSafePlaceSchema>;
    const spRes = await query('SELECT * FROM safe_places WHERE id = $1', [body.safePlaceId]);
    const place = spRes.rows[0];
    if (!place) throw new NotFoundError('Safe place not found.');

    if (body.tripId) {
      await query(
        `UPDATE trips SET drop_address = $1, updated_at = NOW() WHERE id = $2 AND customer_id = $3`,
        [`${place.name}, ${place.address}`, body.tripId, req.user!.userId]
      );
    }

    res.json({
      confirmed: true,
      safePlace: {
        id: place.id,
        category: place.category,
        name: place.name,
        distanceLabel: place.distance_label,
        address: place.address,
      },
    });
  })
);
