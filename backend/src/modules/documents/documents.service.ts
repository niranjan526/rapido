import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { recalculateProfileCompletion } from '../profile/profile.service.js';

function parseOptionalExpiryDate(raw?: string): Date | null {
  if (!raw) return null;
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) {
    throw new BadRequestError('Invalid expiryDate format. Use ISO-8601 (YYYY-MM-DD).');
  }
  return dt;
}

async function syncProfileAvatarIfNeeded(
  userId: string,
  documentType: string,
  frontFileUrl: string | null | undefined
): Promise<void> {
  if (documentType !== 'profile_photo' || !frontFileUrl) {
    return;
  }
  await getPrisma().user.update({
    where: { id: userId },
    data: { avatarUrl: frontFileUrl },
  });
}

export async function listDriverDocuments(userId: string) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const docs = await prisma.driverDocument.findMany({
    where: { driverId: driver.id },
    orderBy: { createdAt: 'desc' },
  });

  const requiredTypes = ['driving_license', 'identity_aadhaar_pan', 'address_proof', 'vehicle_rc'];
  const checklist = requiredTypes.map((docType) => {
    const match = docs.find((d) => d.documentType === docType);
    return {
      documentType: docType,
      uploaded: Boolean(match),
      status: match?.status ?? 'missing',
      rejectionReason: match?.rejectionReason ?? null,
    };
  });

  return { documents: docs, checklist };
}

export async function uploadDriverDocument(
  userId: string,
  body: {
    documentType?: string;
    docType?: string;
    documentNumber?: string;
    expiryDate?: string;
    frontImageUrl?: string;
    backImageUrl?: string;
  },
  files?: {
    front?: Express.Multer.File[];
    back?: Express.Multer.File[];
    file?: Express.Multer.File[];
  }
) {
  const prisma = getPrisma();
  const resolvedDocType = body.documentType ?? body.docType;
  if (!resolvedDocType) {
    throw new BadRequestError('documentType or docType is required.');
  }
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const frontFile = files?.front?.[0] ?? files?.file?.[0];
  const backFile = files?.back?.[0];

  if (!frontFile && !body.frontImageUrl) {
    throw new BadRequestError(
      'Upload a front document file (JPG, PNG, WEBP, PDF up to 10 MB) or provide frontImageUrl.'
    );
  }

  let frontFileUrl = body.frontImageUrl ?? '';
  let frontFileKey: string | null = null;
  let mimeType = 'image/jpeg';
  let fileSizeBytes = 0;

  if (frontFile) {
    const stored = await storageService.saveBuffer({
      folder: `documents/${driver.id}`,
      originalName: frontFile.originalname,
      mimeType: frontFile.mimetype,
      buffer: frontFile.buffer,
    });
    frontFileUrl = stored.publicUrl;
    frontFileKey = stored.fileKey;
    mimeType = stored.mimeType;
    fileSizeBytes = stored.sizeBytes;
  }

  let backFileUrl: string | null = body.backImageUrl ?? null;
  let backFileKey: string | null = null;
  if (backFile) {
    const storedBack = await storageService.saveBuffer({
      folder: `documents/${driver.id}`,
      originalName: backFile.originalname,
      mimeType: backFile.mimetype,
      buffer: backFile.buffer,
    });
    backFileUrl = storedBack.publicUrl;
    backFileKey = storedBack.fileKey;
  }

  const parsedExpiry = parseOptionalExpiryDate(body.expiryDate);
  const isExpired = parsedExpiry ? parsedExpiry.getTime() < Date.now() : false;

  const doc = await prisma.driverDocument.create({
    data: {
      id: generatePrefixedId('DOC'),
      driverId: driver.id,
      documentType: resolvedDocType,
      documentNumber: body.documentNumber ?? null,
      frontFileKey,
      frontFileUrl,
      backFileKey,
      backFileUrl,
      mimeType,
      fileSizeBytes,
      expiryDate: parsedExpiry,
      status: isExpired ? 'expired' : 'pending_review',
    },
  });

  await syncProfileAvatarIfNeeded(userId, resolvedDocType, frontFileUrl);
  await recalculateProfileCompletion(driver.id);
  return { ...doc, verificationStatus: doc.status };
}

export async function reuploadDriverDocument(
  userId: string,
  documentId: string,
  body: { documentNumber?: string; expiryDate?: string; frontImageUrl?: string; backImageUrl?: string },
  files?: {
    front?: Express.Multer.File[];
    back?: Express.Multer.File[];
    file?: Express.Multer.File[];
  }
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const existing = await prisma.driverDocument.findUnique({ where: { id: documentId } });
  if (!existing || existing.driverId !== driver.id) {
    throw new NotFoundError('Document not found.');
  }

  const frontFile = files?.front?.[0] ?? files?.file?.[0];
  const backFile = files?.back?.[0];

  let frontFileUrl = body.frontImageUrl ?? existing.frontFileUrl;
  let frontFileKey = existing.frontFileKey;
  let mimeType = existing.mimeType;
  let fileSizeBytes = existing.fileSizeBytes;

  if (frontFile) {
    const stored = await storageService.saveBuffer({
      folder: `documents/${driver.id}`,
      originalName: frontFile.originalname,
      mimeType: frontFile.mimetype,
      buffer: frontFile.buffer,
    });
    frontFileUrl = stored.publicUrl;
    frontFileKey = stored.fileKey;
    mimeType = stored.mimeType;
    fileSizeBytes = stored.sizeBytes;
  }

  let backFileUrl = body.backImageUrl ?? existing.backFileUrl;
  let backFileKey = existing.backFileKey;
  if (backFile) {
    const storedBack = await storageService.saveBuffer({
      folder: `documents/${driver.id}`,
      originalName: backFile.originalname,
      mimeType: backFile.mimetype,
      buffer: backFile.buffer,
    });
    backFileUrl = storedBack.publicUrl;
    backFileKey = storedBack.fileKey;
  }

  const parsedExpiry = body.expiryDate
    ? parseOptionalExpiryDate(body.expiryDate)
    : existing.expiryDate;

  const updated = await prisma.driverDocument.update({
    where: { id: existing.id },
    data: {
      documentNumber: body.documentNumber ?? existing.documentNumber,
      frontFileKey,
      frontFileUrl,
      backFileKey,
      backFileUrl,
      mimeType,
      fileSizeBytes,
      expiryDate: parsedExpiry,
      status: 'pending_review',
      rejectionReason: null,
      reviewedAt: null,
      reviewedByUserId: null,
    },
  });

  await syncProfileAvatarIfNeeded(userId, existing.documentType, frontFileUrl);
  return { ...updated, verificationStatus: updated.status };
}

export async function deleteDriverDocument(userId: string, documentId: string) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }
  const existing = await prisma.driverDocument.findUnique({ where: { id: documentId } });
  if (!existing || existing.driverId !== driver.id) {
    throw new NotFoundError('Document not found.');
  }

  if (existing.frontFileKey) await storageService.deleteFile(existing.frontFileKey);
  if (existing.backFileKey) await storageService.deleteFile(existing.backFileKey);

  await prisma.driverDocument.delete({ where: { id: existing.id } });
  await recalculateProfileCompletion(driver.id);
  return { deleted: true };
}
