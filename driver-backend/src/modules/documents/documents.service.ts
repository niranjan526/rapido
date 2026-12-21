import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { maskDocumentNumber } from './documents.validator.js';

export const documentsService = {
  async listDocuments(driverId: string) {
    const docs = await getPrisma().driverDocument.findMany({
      where: { driverId },
      orderBy: { uploadedAt: 'desc' },
    });
    const now = Date.now();
    return docs.map((d) => ({
      ...d,
      isExpired: d.expiryDate ? d.expiryDate.getTime() < now : false,
    }));
  },

  async upsertDocument(
    driverId: string,
    file: Express.Multer.File,
    input: {
      docType: string;
      documentNumber?: string;
      expiryDate?: string;
    }
  ) {
    const stored = await storageService.saveUploadedFile(file, `drivers/${driverId}/docs`);
    const parsedExpiry = input.expiryDate ? new Date(input.expiryDate) : null;
    const masked = maskDocumentNumber(input.documentNumber);

    return getPrisma().driverDocument.upsert({
      where: { driverId_docType: { driverId, docType: input.docType } },
      update: {
        fileUrl: stored.url,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        fileSizeBytes: stored.sizeBytes,
        storageProvider: stored.provider,
        ...(masked ? { documentNumberMasked: masked } : {}),
        ...(parsedExpiry ? { expiryDate: parsedExpiry } : {}),
        verificationStatus: 'pending_review',
        rejectionReason: null,
        uploadedAt: new Date(),
      },
      create: {
        driverId,
        docType: input.docType,
        documentNumberMasked: masked,
        fileUrl: stored.url,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        fileSizeBytes: stored.sizeBytes,
        storageProvider: stored.provider,
        expiryDate: parsedExpiry,
        verificationStatus: 'pending_review',
      },
    });
  },

  async replaceDocumentById(
    driverId: string,
    documentId: string,
    file: Express.Multer.File,
    input: { documentNumber?: string; expiryDate?: string }
  ) {
    const existing = await getPrisma().driverDocument.findFirst({
      where: { id: documentId, driverId },
    });
    if (!existing) throw new NotFoundError('Driver document not found.');

    return this.upsertDocument(driverId, file, {
      docType: existing.docType,
      documentNumber: input.documentNumber,
      expiryDate: input.expiryDate,
    });
  },
};
