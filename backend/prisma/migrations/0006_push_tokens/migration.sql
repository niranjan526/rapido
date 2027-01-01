CREATE TABLE IF NOT EXISTS "push_device_tokens" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "role_scope" TEXT NOT NULL DEFAULT 'customer',
  "expo_push_token" TEXT NOT NULL,
  "device_push_token" TEXT,
  "platform" TEXT NOT NULL,
  "device_name" TEXT,
  "app_version" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "push_device_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "push_device_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "push_device_tokens_expo_push_token_key"
ON "push_device_tokens"("expo_push_token");

CREATE INDEX IF NOT EXISTS "push_device_tokens_user_id_role_scope_is_active_idx"
ON "push_device_tokens"("user_id", "role_scope", "is_active");
