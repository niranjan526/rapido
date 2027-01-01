import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { BadRequestError } from '../../utils/errors.js';
import * as profileService from './profile.service.js';
import { updateDriverSettingsSchema, updateProfileSchema } from './profile.validator.js';

export const profileRouter = Router();

profileRouter.use(authenticate, requireRole('captain', 'admin'));

profileRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const profile = await profileService.getDriverProfile(req.user!.userId);
    res.json(profile);
  })
);

profileRouter.put(
  '/profile',
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const updated = await profileService.updateDriverProfile(req.user!.userId, req.body);
    res.json(updated);
  })
);

profileRouter.patch(
  '/profile',
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const updated = await profileService.updateDriverProfile(req.user!.userId, req.body);
    res.json(updated);
  })
);

profileRouter.post(
  '/profile/photo',
  upload.single('photo'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new BadRequestError('Profile image file is required (field name: photo).');
    }
    const result = await profileService.uploadDriverPhoto(req.user!.userId, req.file);
    res.status(201).json(result);
  })
);

profileRouter.get(
  '/id-card',
  asyncHandler(async (req, res) => {
    const card = await profileService.getDriverIdCard(req.user!.userId);
    res.json(card);
  })
);

profileRouter.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const profile = await profileService.getDriverProfile(req.user!.userId);
    res.json({
      autoAcceptRides: profile.autoAcceptRides,
      appLanguage: profile.appLanguage,
      notificationLanguage: profile.notificationLanguage,
    });
  })
);

profileRouter.patch(
  '/settings',
  validateBody(updateDriverSettingsSchema),
  asyncHandler(async (req, res) => {
    const updated = await profileService.updateDriverSettings(req.user!.userId, req.body);
    res.json(updated);
  })
);

profileRouter.post(
  '/onboarding/submit',
  asyncHandler(async (req, res) => {
    const result = await profileService.submitDriverOnboarding(req.user!.userId);
    res.json(result);
  })
);
