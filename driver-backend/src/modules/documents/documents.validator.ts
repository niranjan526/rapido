import { z } from 'zod';

export const ALLOWED_DOC_TYPES = [
  'drivingLicence',
  'vehicleRc',
  'insurance',
  'aadhaarCard',
  'panCard',
  'profilePhoto',
  'addressProof',
] as const;

export const uploadDocumentBodySchema = z.object({
  docType: z.enum(ALLOWED_DOC_TYPES),
  documentNumber: z.string().trim().optional(),
  expiryDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
});

export function maskDocumentNumber(raw?: string): string | null {
  if (!raw) return null;
  const clean = raw.trim();
  if (clean.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}
