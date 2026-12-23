import { z } from 'zod';

const categoryEnum = z.enum(['bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van']);

export const createVehicleSchema = z.object({
  registrationNumber: z.string().trim().min(4).max(20),
  vehicleCategory: categoryEnum,
  brand: z.string().trim().min(1),
  model: z.string().trim().min(1),
  color: z.string().trim().optional(),
  manufactureYear: z.coerce.number().int().min(1995).max(2030).optional(),
  insurancePolicyNo: z.string().trim().optional(),
  insuranceExpiry: z.string().trim().optional(),
  permitNumber: z.string().trim().optional(),
  permitExpiry: z.string().trim().optional(),
});

export const updateVehicleSchema = createVehicleSchema.partial();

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
