import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as documentsService from './documents.service.js';
import { uploadDocumentSchema } from './documents.validator.js';

export const documentsRouter = Router();

documentsRouter.use(authenticate, requireRole('captain', 'admin'));

const docUploadFields = upload.fields([
  { name: 'front', maxCount: 1 },
  { name: 'back', maxCount: 1 },
  { name: 'file', maxCount: 1 },
]);

documentsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await documentsService.listDriverDocuments(req.user!.userId);
    res.json(result);
  })
);

documentsRouter.post(
  '/',
  docUploadFields,
  validateBody(uploadDocumentSchema),
  asyncHandler(async (req, res) => {
    const doc = await documentsService.uploadDriverDocument(
      req.user!.userId,
      req.body,
      req.files as Record<string, Express.Multer.File[]>
    );
    res.status(201).json(doc);
  })
);

documentsRouter.post(
  '/:documentId/reupload',
  docUploadFields,
  asyncHandler(async (req, res) => {
    const updated = await documentsService.reuploadDriverDocument(
      req.user!.userId,
      req.params.documentId,
      req.body,
      req.files as Record<string, Express.Multer.File[]>
    );
    res.json(updated);
  })
);

documentsRouter.delete(
  '/:documentId',
  asyncHandler(async (req, res) => {
    const resDel = await documentsService.deleteDriverDocument(
      req.user!.userId,
      req.params.documentId
    );
    res.json(resDel);
  })
);
