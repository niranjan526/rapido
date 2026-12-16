import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { uploadMiddleware } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { vehiclesService } from './vehicles.service.js';
import { createOrUpdateVehicleSchema, toggleServicesSchema } from './vehicles.validator.js';

export const vehiclesRouter = Router();

vehiclesRouter.use(authenticate, requireRole('captain', 'admin'));

vehiclesRouter.get(
  '/vehicles',
  asyncHandler(async (req, res) => {
    const result = await vehiclesService.listDriverVehicles(req.user!.userId);
    res.json(result);
  })
);

vehiclesRouter.post(
  '/vehicles',
  validateBody(createOrUpdateVehicleSchema),
  asyncHandler(async (req, res) => {
    const vehicle = await vehiclesService.addOrAssignVehicle(req.user!.userId, req.body);
    res.status(201).json(vehicle);
  })
);

vehiclesRouter.put(
  '/vehicles/:vehicleId',
  validateBody(createOrUpdateVehicleSchema.partial()),
  asyncHandler(async (req, res) => {
    const updated = await vehiclesService.updateVehicle(
      req.user!.userId,
      req.params.vehicleId,
      req.body
    );
    res.json(updated);
  })
);

vehiclesRouter.post(
  '/vehicles/:vehicleId/images',
  uploadMiddleware.fields([
    { name: 'frontView', maxCount: 1 },
    { name: 'sideView', maxCount: 1 },
    { name: 'rearView', maxCount: 1 },
  ]),
  asyncHandler(async (req, res) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const updated = await vehiclesService.uploadVehicleImages(
      req.user!.userId,
      req.params.vehicleId,
      files
    );
    res.status(201).json(updated);
  })
);

vehiclesRouter.patch(
  '/services',
  validateBody(toggleServicesSchema),
  asyncHandler(async (req, res) => {
    const services = await vehiclesService.updateDriverServices(
      req.user!.userId,
      req.body.services
    );
    res.json({ services });
  })
);
