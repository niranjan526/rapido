import { Router } from 'express';
import { z } from 'zod';
import { SUPPORTED_LANGUAGES } from '../../config/catalog.js';
import { query } from '../../config/db.js';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { NotFoundError, ConflictError, BadRequestError } from '../../utils/errors.js';
import {
  buildInPlaceholders,
  getPhoneLookupCandidates,
  isPlausibleMobileNumber,
} from '../../utils/phoneVerification.js';

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().min(10).max(15).optional(),
  emergencyContact: z.string().trim().min(10).max(20).optional(),
  avatarUrl: z.string().url().optional(),
});

const supportedCodes = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

const updateSettingsSchema = z.object({
  selectedLanguageCode: z
    .string()
    .refine((code) => supportedCodes.has(code), 'Unsupported language code.')
    .optional(),
  notificationPrefs: z
    .record(z.boolean())
    .transform((prefs) => ({
      ...prefs,
      // Safety Alerts toggle is mandatory and always kept active
      safetyAlerts: true,
    }))
    .optional(),
});

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const result = await query<{
      id: string;
      full_name: string;
      email: string;
      phone: string;
      avatar_url: string | null;
      emergency_contact_phone: string | null;
      customer_rating: string;
      total_rides: number;
      is_phone_verified: boolean;
      is_email_verified: boolean;
    }>('SELECT * FROM users WHERE id = $1', [req.user!.userId]);

    const user = result.rows[0];
    if (!user) throw new NotFoundError('User profile not found.');

    res.json({
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatar_url ?? undefined,
      emergencyContact: user.emergency_contact_phone ?? undefined,
      rating: Number(user.customer_rating),
      totalRides: user.total_rides,
      isPhoneVerified: user.is_phone_verified,
      isEmailVerified: user.is_email_verified,
    });
  })
);

usersRouter.patch(
  '/me',
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof updateProfileSchema>;
    const existing = await query('SELECT * FROM users WHERE id = $1', [req.user!.userId]);
    if (existing.rowCount === 0) throw new NotFoundError('User not found.');
    const cur = existing.rows[0];

    const nextEmail = body.email ?? cur.email;
    const nextPhone = body.phone ? body.phone.replace(/[\s-]/g, '') : cur.phone;
    const emailChanged = Boolean(
      body.email && body.email.toLowerCase() !== String(cur.email ?? '').toLowerCase()
    );
    const phoneChanged = Boolean(
      body.phone &&
        !getPhoneLookupCandidates(nextPhone).includes(String(cur.phone ?? ''))
    );

    if (phoneChanged) {
      if (!isPlausibleMobileNumber(nextPhone)) {
        throw new BadRequestError(
          'Enter a valid active mobile number (dummy, repeated, or invalid numbers are not allowed).'
        );
      }
      const candidates = getPhoneLookupCandidates(nextPhone);
      const conflict = await query<{ id: string }>(
        `SELECT id FROM users WHERE phone IN (${buildInPlaceholders(candidates.length, 1)}) AND id <> $${candidates.length + 1}`,
        [...candidates, req.user!.userId]
      );
      if (conflict.rowCount && conflict.rowCount > 0) {
        throw new ConflictError('This mobile number is already registered to another account.');
      }
    }

    if (emailChanged) {
      const emailConflict = await query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(email) = $1 AND id <> $2',
        [nextEmail.toLowerCase(), req.user!.userId]
      );
      if (emailConflict.rowCount && emailConflict.rowCount > 0) {
        throw new ConflictError('This email address is already registered to another account.');
      }
    }

    const updated = await query(
      `UPDATE users SET
         full_name = $1,
         email = $2,
         phone = $3,
         is_email_verified = $4,
         is_phone_verified = $5,
         emergency_contact_phone = $6,
         avatar_url = $7,
         updated_at = NOW()
       WHERE id = $8
       RETURNING id, full_name, email, phone, is_email_verified, is_phone_verified, avatar_url, emergency_contact_phone, customer_rating, total_rides`,
      [
        body.fullName ?? cur.full_name,
        nextEmail,
        nextPhone,
        emailChanged ? false : cur.is_email_verified,
        phoneChanged ? false : cur.is_phone_verified,
        body.emergencyContact ?? cur.emergency_contact_phone,
        body.avatarUrl ?? cur.avatar_url,
        req.user!.userId,
      ]
    );

    const row = updated.rows[0];
    res.json({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      isEmailVerified: row.is_email_verified,
      isPhoneVerified: row.is_phone_verified,
      ...(phoneChanged ? { phoneVerificationRequired: true } : {}),
      ...(emailChanged ? { emailVerificationRequired: true } : {}),
      avatarUrl: row.avatar_url ?? undefined,
      emergencyContact: row.emergency_contact_phone ?? undefined,
      rating: Number(row.customer_rating),
      totalRides: row.total_rides,
    });
  })
);

usersRouter.get(
  '/me/settings',
  asyncHandler(async (req, res) => {
    const resSettings = await query(
      'SELECT * FROM user_settings WHERE user_id = $1',
      [req.user!.userId]
    );
    if (resSettings.rowCount === 0) {
      await query('INSERT INTO user_settings (user_id) VALUES ($1)', [req.user!.userId]);
      const reload = await query('SELECT * FROM user_settings WHERE user_id = $1', [
        req.user!.userId,
      ]);
      const row = reload.rows[0];
      res.json({
        selectedLanguageCode: row.app_language_code,
        notificationPrefs: row.notification_prefs,
        supportedLanguages: SUPPORTED_LANGUAGES,
      });
      return;
    }
    const row = resSettings.rows[0];
    res.json({
      selectedLanguageCode: row.app_language_code,
      notificationPrefs: row.notification_prefs,
      supportedLanguages: SUPPORTED_LANGUAGES,
    });
  })
);

usersRouter.patch(
  '/me/settings',
  validateBody(updateSettingsSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof updateSettingsSchema>;
    const existing = await query('SELECT * FROM user_settings WHERE user_id = $1', [
      req.user!.userId,
    ]);
    const current = existing.rows[0];
    const nextPrefs = body.notificationPrefs
      ? { ...(current?.notification_prefs ?? {}), ...body.notificationPrefs, safetyAlerts: true }
      : current?.notification_prefs ?? { safetyAlerts: true };

    const updated = await query(
      `UPDATE user_settings
       SET app_language_code = $1, notification_prefs = $2::jsonb, updated_at = NOW()
       WHERE user_id = $3
       RETURNING *`,
      [
        body.selectedLanguageCode ?? current?.app_language_code ?? 'en',
        JSON.stringify(nextPrefs),
        req.user!.userId,
      ]
    );

    res.json({
      selectedLanguageCode: updated.rows[0].app_language_code,
      notificationPrefs: updated.rows[0].notification_prefs,
    });
  })
);

usersRouter.get(
  '/me/notifications',
  asyncHandler(async (req, res) => {
    const roleScope = req.query.scope === 'captain' ? 'captain' : 'customer';
    const result = await query(
      `SELECT id, category, title, body, is_read, created_at
       FROM notifications
       WHERE user_id = $1 AND role_scope = $2
       ORDER BY created_at DESC`,
      [req.user!.userId, roleScope]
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

usersRouter.patch(
  '/me/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const updated = await query(
      `UPDATE notifications SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_read`,
      [req.params.id, req.user!.userId]
    );
    if (updated.rowCount === 0) throw new NotFoundError('Notification not found.');
    res.json({ id: updated.rows[0].id, read: true });
  })
);

usersRouter.post(
  '/me/notifications/read-all',
  asyncHandler(async (req, res) => {
    const roleScope = req.body?.scope === 'captain' ? 'captain' : 'customer';
    await query(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND role_scope = $2',
      [req.user!.userId, roleScope]
    );
    res.json({ markedAllRead: true });
  })
);
