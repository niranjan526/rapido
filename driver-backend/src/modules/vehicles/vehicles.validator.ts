import { z } from 'zod';

const VEHICLE_CATEGORIES = [
  'bike',
  'bike_lite',
  'auto',
  'car',
  'maxi_cab',
  'travels_van',
] as const;

export const createOrUpdateVehicleSchema = z.object({
  vehicleCategory: z.enum(VEHICLE_CATEGORIES),
  make: z.string().trim().min(2, 'Enter the vehicle make (e.g. Honda).'),
  model: z.string().trim().min(2, 'Enter the vehicle model (e.g. Activa 6G).'),
  plateNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, '').toUpperCase())
    .refine(
      (v) => v.length >= 6 && /^[A-Z0-9]+$/.test(v),
      'Enter a valid registration plate number.'
    ),
  color: z.string().trim().min(2, 'Enter the vehicle color.'),
  manufactureYear: z.coerce
    .number()
    .int()
    .min(2008, 'Vehicle must be 2008 or newer.')
    .max(new Date().getFullYear() + 1),
  seatingCapacity: z.string().trim().optional(),
  operatingZone: z.string().trim().optional(),
  insurancePolicy: z.string().trim().optional(),
  insuranceValidUntil: z.string().optional(),
  permitNumber: z.string().trim().optional(),
  permitValidUntil: z.string().optional(),
});

export const toggleServicesSchema = z.object({
  services: z.record(z.string(), z.boolean()),
});
