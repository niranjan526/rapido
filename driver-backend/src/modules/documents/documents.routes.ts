import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { uploadMiddleware } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { BadRequestError } from '../../utils/errors.js';
import { documentsService } from './documents.service.js';
import { uploadDocumentBodySchema } from './documents.validator.js';

export const documentsRouter = Router();

documentsRouter.use(authenticate, requireRole('captain', 'admin'));

documentsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const docs = await documentsService.listDocuments(req.user!.userId);
    res.json({ documents: docs });
  })
);

documentsRouter.post(
  '/',
  uploadMiddleware.single('file'),
  validateBody(uploadDocumentBodySchema),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new BadRequestError('Document file is required (JPG, PNG, WEBP, or PDF).');
    const doc = await documentsService.upsertDocument(req.user!.userId, req.file, req.body);
    res.status(201).json(doc);
  })
);

documentsRouter.put(
  '/:documentId',
  uploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new BadRequestError('Replacement document file is required.');
    const doc = await documentsService.replaceDocumentById(
      req.user!.userId,
      req.params.documentId,
      req.file,
      req.body ?? {}
    );
    res.json(doc);
  })
);
