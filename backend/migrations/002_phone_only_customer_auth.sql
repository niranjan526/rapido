-- Safe, reversible migration to support phone-only Customer authentication.
-- Preserves existing email data, columns, ride/pass/payment records, and Rider/Captain rows.
--
-- Rollback (only after ensuring all rows have non-null unique email values):
--   DROP INDEX IF EXISTS users_email_unique_not_null;
--   ALTER TABLE users ALTER COLUMN email SET NOT NULL;
--   ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_key;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_not_null
  ON users (email)
  WHERE email IS NOT NULL;
