ALTER TABLE otp_challenges
  ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS otp_challenges_user_purpose_idx
  ON otp_challenges (user_id, purpose, created_at DESC);
