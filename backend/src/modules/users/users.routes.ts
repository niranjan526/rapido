import { Router } from 'express';
import { z } from 'zod';
import { SUPPORTED_LANGUAGES } from '../../config/catalog.js';
import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { authenticate } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().min(10).max(15).optional(),
  emergencyContactPhone: z.string().trim().min(10).max(20).optional(),
});

const updateSettingsSchema = z.object({
  selectedLanguageCode: z.string().trim().min(2).optional(),
  appLanguageCode: z.string().trim().min(2).optional(),
  riderAppLanguage: z.string().trim().min(2).optional(),
  riderVoiceLanguage: z.string().trim().min(2).optional(),
  notificationPrefs: z
    .object({
      rideUpdates: z.boolean().optional(),
      promoOffers: z.boolean().optional(),
      walletAlerts: z.boolean().optional(),
      safetyAlerts: z.boolean().optional(),
    })
    .optional(),
});

export const usersRouter = Router();

usersRouter.get(
  '/languages',
  asyncHandler(async (_req, res) => {
    res.json({ languages: SUPPORTED_LANGUAGES });
  })
);

usersRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      include: { settings: true },
    });
    if (!user) {
      throw new NotFoundError('User profile not found.');
    }
    const settings = user.settings ?? {
      appLanguageCode: 'en',
      riderAppLanguage: 'English',
      riderVoiceLanguage: 'English',
      notificationPrefs: {
        rideUpdates: true,
        promoOffers: true,
        walletAlerts: true,
        safetyAlerts: true,
      },
    };
    res.json({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: req.user!.role,
      isPhoneVerified: user.isPhoneVerified,
      isEmailVerified: user.isEmailVerified,
      avatarUrl: user.avatarUrl,
      emergencyContactPhone: user.emergencyContactPhone,
      rating: Number(user.ratingAvg),
      totalRides: user.totalRides,
      settings: {
        selectedLanguageCode: settings.appLanguageCode,
        appLanguageCode: settings.appLanguageCode,
        riderAppLanguage: settings.riderAppLanguage,
        riderVoiceLanguage: settings.riderVoiceLanguage,
        notificationPrefs: settings.notificationPrefs,
      },
    });
  })
);

usersRouter.patch(
  '/me',
  authenticate,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!existing) {
      throw new NotFoundError('User profile not found.');
    }
    const phoneChanged =
      req.body.phone !== undefined && req.body.phone.trim() !== existing.phone;

    const updated = await prisma.user.update({
      where: { id: req.user!.userId },
      data: {
        ...(req.body.fullName !== undefined ? { fullName: req.body.fullName } : {}),
        ...(req.body.email !== undefined ? { email: req.body.email } : {}),
        ...(req.body.phone !== undefined
          ? {
              phone: req.body.phone.trim(),
              ...(phoneChanged ? { isPhoneVerified: false } : {}),
            }
          : {}),
        ...(req.body.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: req.body.emergencyContactPhone }
          : {}),
      },
    });
    res.json({
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      phone: updated.phone,
      role: req.user!.role,
      isPhoneVerified: updated.isPhoneVerified,
      phoneVerificationRequired: phoneChanged,
      avatarUrl: updated.avatarUrl,
      emergencyContactPhone: updated.emergencyContactPhone,
      rating: Number(updated.ratingAvg),
      totalRides: updated.totalRides,
    });
  })
);

usersRouter.post(
  '/me/photo',
  authenticate,
  upload.single('photo'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new BadRequestError('Profile image file is required (field name: photo).');
    }
    if (!req.file.mimetype.startsWith('image/')) {
      throw new BadRequestError('Profile photo must be a JPG, PNG, or WEBP image.');
    }
    const stored = await storageService.saveBuffer({
      folder: `avatars/${req.user!.userId}`,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      buffer: req.file.buffer,
    });
    await getPrisma().user.update({
      where: { id: req.user!.userId },
      data: { avatarUrl: stored.publicUrl },
    });
    res.status(201).json({
      avatarUrl: stored.publicUrl,
      provider: stored.provider,
    });
  })
);

usersRouter.get(
  '/me/settings',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const settings = await prisma.userSettings.upsert({
      where: { userId: req.user!.userId },
      update: {},
      create: { userId: req.user!.userId },
    });
    res.json({
      userId: settings.userId,
      selectedLanguageCode: settings.appLanguageCode,
      appLanguageCode: settings.appLanguageCode,
      riderAppLanguage: settings.riderAppLanguage,
      riderVoiceLanguage: settings.riderVoiceLanguage,
      notificationPrefs: settings.notificationPrefs,
    });
  })
);

usersRouter.patch(
  '/me/settings',
  authenticate,
  validateBody(updateSettingsSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.userSettings.upsert({
      where: { userId: req.user!.userId },
      update: {},
      create: { userId: req.user!.userId },
    });

    const prevPrefs = (existing.notificationPrefs ?? {}) as Record<string, boolean>;
    const mergedPrefs = {
      rideUpdates: req.body.notificationPrefs?.rideUpdates ?? prevPrefs.rideUpdates ?? true,
      promoOffers: req.body.notificationPrefs?.promoOffers ?? prevPrefs.promoOffers ?? true,
      walletAlerts: req.body.notificationPrefs?.walletAlerts ?? prevPrefs.walletAlerts ?? true,
      // Safety alerts remain mandatory
      safetyAlerts: true,
    };

    const nextLangCode =
      req.body.selectedLanguageCode ?? req.body.appLanguageCode ?? existing.appLanguageCode;

    const updated = await prisma.userSettings.update({
      where: { userId: req.user!.userId },
      data: {
        appLanguageCode: nextLangCode,
        ...(req.body.riderAppLanguage !== undefined
          ? { riderAppLanguage: req.body.riderAppLanguage }
          : {}),
        ...(req.body.riderVoiceLanguage !== undefined
          ? { riderVoiceLanguage: req.body.riderVoiceLanguage }
          : {}),
        notificationPrefs: mergedPrefs,
      },
    });

    res.json({
      userId: updated.userId,
      selectedLanguageCode: updated.appLanguageCode,
      appLanguageCode: updated.appLanguageCode,
      riderAppLanguage: updated.riderAppLanguage,
      riderVoiceLanguage: updated.riderVoiceLanguage,
      notificationPrefs: mergedPrefs,
    });
  })
);

usersRouter.get(
  '/me/notifications',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.user!.userId, roleScope: 'customer' },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.notification.count({
        where: { userId: req.user!.userId, roleScope: 'customer', isRead: false },
      }),
    ]);
    res.json({ items, unreadCount });
  })
);

usersRouter.patch(
  '/me/notifications/:id/read',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.userId },
      data: { isRead: true },
    });
    res.json({ read: true });
  })
);

usersRouter.post(
  '/me/notifications/read-all',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { userId: req.user!.userId, roleScope: 'customer', isRead: false },
      data: { isRead: true },
    });
    res.json({ readAll: true });
  })
);
