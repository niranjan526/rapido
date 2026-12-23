import type { Request } from 'express';
import multer, { type FileFilterCallback } from 'multer';
import { env } from '../config/env.js';
import { BadRequestError } from '../utils/errors.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
): void {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(
      new BadRequestError(
        `Unsupported file type '${file.mimetype}'. Upload JPG, PNG, WEBP, or PDF files up to 10 MB.`
      )
    );
    return;
  }
  cb(null, true);
}

export const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_FILE_BYTES,
  },
  fileFilter,
});

export const upload = memoryUpload;
