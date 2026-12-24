-- Track active portal role ('customer' | 'captain' | 'admin') per session so a user
-- can sign in with the same email across Customer and Captain apps concurrently.
ALTER TABLE "user_sessions"
ADD COLUMN IF NOT EXISTS "session_role" TEXT NOT NULL DEFAULT 'customer';

UPDATE "user_sessions" s
SET "session_role" = u."role"
FROM "users" u
WHERE s."user_id" = u."id"
  AND u."role" IN ('captain', 'admin');
