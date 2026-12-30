import { z } from 'zod';

const DOC_TYPE_ALIASES: Record<string, string> = {
  driving_license: 'driving_license',
  drivingLicense: 'driving_license',
  drivingLicence: 'driving_license',
  dl: 'driving_license',
  identity_aadhaar_pan: 'identity_aadhaar_pan',
  identityAadhaarPan: 'identity_aadhaar_pan',
  identity: 'identity_aadhaar_pan',
  aadhaar: 'identity_aadhaar_pan',
  aadhaarCard: 'identity_aadhaar_pan',
  pan: 'identity_aadhaar_pan',
  panCard: 'identity_aadhaar_pan',
  address_proof: 'address_proof',
  addressProof: 'address_proof',
  vehicle_rc: 'vehicle_rc',
  vehicleRc: 'vehicle_rc',
  rc: 'vehicle_rc',
  vehicle_insurance: 'vehicle_insurance',
  vehicleInsurance: 'vehicle_insurance',
  insurance: 'vehicle_insurance',
  vehicle_permit: 'vehicle_permit',
  vehiclePermit: 'vehicle_permit',
  permit: 'vehicle_permit',
  profile_photo: 'profile_photo',
  profilePhoto: 'profile_photo',
  selfie_id: 'profile_photo',
  selfieId: 'profile_photo',
};

const normalizedDocTypeSchema = z
  .string()
  .trim()
  .transform((val) => DOC_TYPE_ALIASES[val] ?? val)
  .refine(
    (val) =>
      [
        'driving_license',
        'identity_aadhaar_pan',
        'address_proof',
        'vehicle_rc',
        'vehicle_insurance',
        'vehicle_permit',
        'profile_photo',
      ].includes(val),
    'Unsupported KYC document type.'
  );

export const uploadDocumentSchema = z
  .object({
    documentType: normalizedDocTypeSchema.optional(),
    docType: normalizedDocTypeSchema.optional(),
    documentNumber: z.string().trim().min(3).max(60).optional(),
    expiryDate: z.string().trim().optional(),
    frontImageUrl: z.string().trim().optional(),
    backImageUrl: z.string().trim().optional(),
  })
  .refine((d) => Boolean(d.documentType || d.docType), {
    message: 'documentType or docType is required.',
  });
