import { z } from 'zod';

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).optional(),
  phone: z.string().trim().min(10).max(15).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  gender: z.string().trim().optional(),
  dob: z.string().trim().optional(),
  languagesSpoken: z.string().trim().optional(),
  emergencyContact: z.string().trim().min(10).max(20).optional(),
  bloodGroup: z.string().trim().optional(),
  addressLine: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  postalCode: z.string().trim().optional(),
  autoAcceptRides: z.boolean().optional(),
});

export const updateDriverSettingsSchema = z.object({
  autoAcceptRides: z.boolean().optional(),
  appLanguage: z.string().trim().min(2).optional(),
  notificationLanguage: z.string().trim().min(2).optional(),
});
