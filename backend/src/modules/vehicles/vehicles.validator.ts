import { z } from 'zod';

const categoryEnum = z.enum(['bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van']);

const vehicleBaseSchema = z.object({
  registrationNumber: z.string().trim().min(4).max(20).optional(),
  plateNumber: z.string().trim().min(4).max(20).optional(),
  vehicleCategory: categoryEnum.optional(),
  category: categoryEnum.optional(),
  brand: z.string().trim().min(1).optional(),
  make: z.string().trim().min(1).optional(),
  model: z.string().trim().min(1),
  color: z.string().trim().optional(),
  manufactureYear: z.coerce.number().int().min(1995).max(2030).optional(),
  year: z.coerce.number().int().min(1995).max(2030).optional(),
  insurancePolicyNo: z.string().trim().optional(),
  insuranceExpiry: z.string().trim().optional(),
  permitNumber: z.string().trim().optional(),
  permitExpiry: z.string().trim().optional(),
});

export const createVehicleSchema = vehicleBaseSchema
  .refine((d) => Boolean(d.registrationNumber || d.plateNumber), {
    message: 'registrationNumber or plateNumber is required.',
  })
  .refine((d) => Boolean(d.brand || d.make), {
    message: 'brand or make is required.',
  });

export const updateVehicleSchema = vehicleBaseSchema.partial();

export const toggleServiceSchema = z.object({
  services: z
    .array(
      z.object({
        serviceCode: z.string().min(2),
        isEnabled: z.boolean(),
      })
    )
    .min(1),
});
