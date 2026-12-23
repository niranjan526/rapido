import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { BadRequestError } from '../../utils/errors.js';
import * as vehiclesService from './vehicles.service.js';
import {
  createVehicleSchema,
  toggleServiceSchema,
  updateVehicleSchema,
} from './vehicles.validator.js';

export const vehiclesRouter = Router();

vehiclesRouter.use(authenticate, requireRole('captain', 'admin'));

vehiclesRouter.get(
  '/vehicles',
  asyncHandler(async (req, res) => {
    const data = await vehiclesService.listDriverVehicles(req.user!.userId);
    res.json(data);
  })
);

vehiclesRouter.post(
  '/vehicles',
  validateBody(createVehicleSchema),
  asyncHandler(async (req, res) => {
    const created = await vehiclesService.addDriverVehicle(req.user!.userId, req.body);
    res.status(201).json(created);
  })
);

vehiclesRouter.put(
  '/vehicles/:vehicleId',
  validateBody(updateVehicleSchema),
  asyncHandler(async (req, res) => {
    const updated = await vehiclesService.updateDriverVehicle(
      req.user!.userId,
      req.params.vehicleId,
      req.body
    );
    res.json(updated);
  })
);

vehiclesRouter.patch(
  '/vehicles/:vehicleId',
  validateBody(updateVehicleSchema),
  asyncHandler(async (req, res) => {
    const updated = await vehiclesService.updateDriverVehicle(
      req.user!.userId,
      req.params.vehicleId,
      req.body
    );
    res.json(updated);
  })
);

vehiclesRouter.post(
  '/vehicles/:vehicleId/documents',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new BadRequestError('Document file is required (field name: file).');
    }
    const kindRaw = String(req.body?.docKind ?? 'rc');
    const docKind =
      kindRaw === 'insurance' || kindRaw === 'permit' ? kindRaw : 'rc';
    const updated = await vehiclesService.uploadVehicleDocument(
      req.user!.userId,
      req.params.vehicleId,
      docKind,
      req.file
    );
    res.status(201).json(updated);
  })
);

vehiclesRouter.post(
  '/vehicles/:vehicleId/images',
  upload.fields([
    { name: 'frontView', maxCount: 1 },
    { name: 'sideView', maxCount: 1 },
    { name: 'rearView', maxCount: 1 },
    { name: 'file', maxCount: 1 },
  ]),
  asyncHandler(async (req, res) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const result = await vehiclesService.uploadVehicleImages(
      req.user!.userId,
      req.params.vehicleId,
      files
    );
    res.status(201).json(result);
  })
);

vehiclesRouter.get(
  '/services',
  asyncHandler(async (req, res) => {
    const data = await vehiclesService.listDriverVehicles(req.user!.userId);
    res.json({ services: data.services });
  })
);

vehiclesRouter.patch(
  '/services',
  validateBody(toggleServiceSchema),
  asyncHandler(async (req, res) => {
    const data = await vehiclesService.updateDriverServices(
      req.user!.userId,
      req.body.services
    );
    res.json(data);
  })
);
