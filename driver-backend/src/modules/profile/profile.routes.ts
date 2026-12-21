import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { uploadMiddleware } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { BadRequestError } from '../../utils/errors.js';
import { profileService } from './profile.service.js';
import { updateDriverSettingsSchema, updateProfileSchema } from './profile.validator.js';

export const profileRouter = Router();

profileRouter.use(authenticate, requireRole('captain', 'admin'));

profileRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const result = await profileService.getProfile(req.user!.userId);
    res.json(result);
  })
);

profileRouter.put(
  '/profile',
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const result = await profileService.updateProfile(req.user!.userId, req.body);
    res.json(result);
  })
);

profileRouter.patch(
  '/profile',
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const result = await profileService.updateProfile(req.user!.userId, req.body);
    res.json(result);
  })
);

profileRouter.post(
  '/profile/photo',
  uploadMiddleware.single('photo'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new BadRequestError('Profile photo file is required.');
    const result = await profileService.uploadProfilePhoto(req.user!.userId, req.file);
    res.status(201).json(result);
  })
);

profileRouter.get(
  '/id-card',
  asyncHandler(async (req, res) => {
    const result = await profileService.getIdCard(req.user!.userId);
    res.json(result);
  })
);

profileRouter.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const result = await profileService.getSettings(req.user!.userId);
    res.json(result);
  })
);

profileRouter.patch(
  '/settings',
  validateBody(updateDriverSettingsSchema),
  asyncHandler(async (req, res) => {
    const result = await profileService.updateSettings(req.user!.userId, req.body);
    res.json(result);
  })
);

profileRouter.get(
  '/onboarding/status',
  asyncHandler(async (req, res) => {
    const result = await profileService.getOnboardingStatus(req.user!.userId);
    res.json(result);
  })
);

profileRouter.post(
  '/onboarding/submit',
  asyncHandler(async (req, res) => {
    const result = await profileService.submitOnboarding(req.user!.userId);
    res.json(result);
  })
);
