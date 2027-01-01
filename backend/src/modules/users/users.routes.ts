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
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';

const pushTokenSchema = z.object({
  expoPushToken: z.string().trim().min(10, 'Expo push token is required.'),
  devicePushToken: z.string().trim().optional().nullable(),
  roleScope: z.enum(['customer', 'captain', 'admin']).optional().default('customer'),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
  deviceName: z.string().trim().optional().nullable(),
  appVersion: z.string().trim().optional().nullable(),
});

const pushTokenDeleteSchema = z
  .object({
    expoPushToken: z.string().trim().optional(),
  })
  .optional()
  .default({});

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
      pushNotifications: z.boolean().optional(),
      rideUpdates: z.boolean().optional(),
      upcomingReminders: z.boolean().optional(),
      driverUpdates: z.boolean().optional(),
      paymentUpdates: z.boolean().optional(),
      walletUpdates: z.boolean().optional(),
      walletAlerts: z.boolean().optional(),
      passAlerts: z.boolean().optional(),
      promoOffers: z.boolean().optional(),
      safetyAlerts: z.boolean().optional(),
      channelPush: z.boolean().optional(),
      emailNotifications: z.boolean().optional(),
      smsNotifications: z.boolean().optional(),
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
    const inPrefs = req.body.notificationPrefs ?? {};
    const resolvedWallet =
      inPrefs.walletAlerts ?? inPrefs.walletUpdates ?? prevPrefs.walletAlerts ?? true;
    const mergedPrefs = {
      pushNotifications: inPrefs.pushNotifications ?? prevPrefs.pushNotifications ?? true,
      rideUpdates: inPrefs.rideUpdates ?? prevPrefs.rideUpdates ?? true,
      upcomingReminders: inPrefs.upcomingReminders ?? prevPrefs.upcomingReminders ?? true,
      driverUpdates: inPrefs.driverUpdates ?? prevPrefs.driverUpdates ?? true,
      paymentUpdates: inPrefs.paymentUpdates ?? prevPrefs.paymentUpdates ?? true,
      walletUpdates: inPrefs.walletUpdates ?? resolvedWallet,
      walletAlerts: resolvedWallet,
      passAlerts: inPrefs.passAlerts ?? prevPrefs.passAlerts ?? true,
      promoOffers: inPrefs.promoOffers ?? prevPrefs.promoOffers ?? true,
      channelPush: inPrefs.channelPush ?? prevPrefs.channelPush ?? true,
      emailNotifications: inPrefs.emailNotifications ?? prevPrefs.emailNotifications ?? true,
      smsNotifications: inPrefs.smsNotifications ?? prevPrefs.smsNotifications ?? true,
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

usersRouter.get(
  '/me/push-status',
  authenticate,
  asyncHandler(async (req, res) => {
    const status = await pushNotificationsService.getUserPushTokenStatus(req.user!.userId);
    res.json(status);
  })
);

usersRouter.post(
  '/me/push-token',
  authenticate,
  validateBody(pushTokenSchema),
  asyncHandler(async (req, res) => {
    const saved = await pushNotificationsService.registerPushDeviceToken(
      req.user!.userId,
      req.body
    );
    res.status(201).json({
      registered: true,
      id: saved.id,
      roleScope: saved.roleScope,
      platform: saved.platform,
    });
  })
);

usersRouter.delete(
  '/me/push-token',
  authenticate,
  validateBody(pushTokenDeleteSchema),
  asyncHandler(async (req, res) => {
    const result = await pushNotificationsService.unregisterPushDeviceToken(
      req.user!.userId,
      req.body?.expoPushToken
    );
    res.json({ unregistered: true, ...result });
  })
);

usersRouter.post(
  '/me/notifications/test',
  authenticate,
  asyncHandler(async (req, res) => {
    const roleScope = req.user!.role === 'captain' ? 'captain' : 'customer';
    const result = await pushNotificationsService.dispatchUserNotification({
      userId: req.user!.userId,
      roleScope,
      kind: 'ride_status',
      title: 'Ultra Rapido Push Active',
      body: 'Live device push notifications are configured for your account.',
      screen: roleScope === 'captain' ? 'RiderNotifications' : 'Notifications',
      bypassPrefs: true,
    });
    res.status(201).json({
      sent: result.pushResult.sentCount > 0,
      pushResult: result.pushResult,
      notification: result.notification,
    });
  })
);
