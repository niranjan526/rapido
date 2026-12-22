ALTER TABLE users
  ADD COLUMN IF NOT EXISTS signup_token_hash TEXT,
  ADD COLUMN IF NOT EXISTS signup_token_expires_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS users_signup_token_hash_unique
  ON users (signup_token_hash)
  WHERE signup_token_hash IS NOT NULL;
