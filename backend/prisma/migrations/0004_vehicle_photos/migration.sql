-- Store uploaded vehicle photo URLs for admin inspection.
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "front_image_url" TEXT;
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "side_image_url" TEXT;
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "rear_image_url" TEXT;
