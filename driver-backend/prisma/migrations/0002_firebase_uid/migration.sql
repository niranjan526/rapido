-- Add Firebase UID column for Firebase Phone Auth and Firebase OAuth login
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "firebase_uid" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "users_firebase_uid_key" ON "users"("firebase_uid");
