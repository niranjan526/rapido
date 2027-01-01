-- Full Admin Operations, Governance, City Config, Commission Rules & Audit Log Support

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "account_status" TEXT NOT NULL DEFAULT 'active';
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "admin_zone" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "admin_meta" JSONB;

ALTER TABLE "emergency_sos_alerts" ADD COLUMN IF NOT EXISTS "assigned_to" TEXT;
ALTER TABLE "emergency_sos_alerts" ADD COLUMN IF NOT EXISTS "resolution_note" TEXT;

ALTER TABLE "rides" ADD COLUMN IF NOT EXISTS "dispute_status" TEXT NOT NULL DEFAULT 'none';
ALTER TABLE "rides" ADD COLUMN IF NOT EXISTS "dispute_reason" TEXT;

ALTER TABLE "passes" ADD COLUMN IF NOT EXISTS "allow_overrun_top_up" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "passes" ADD COLUMN IF NOT EXISTS "refund_amount_inr" DECIMAL(10, 2);

ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "assigned_to" TEXT;
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "resolution_note" TEXT;

CREATE TABLE IF NOT EXISTS "city_configs" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "zones" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "service_available" BOOLEAN NOT NULL DEFAULT true,
  "pass_enabled" BOOLEAN NOT NULL DEFAULT true,
  "assigned_admin_emails" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "city_configs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "city_configs_name_key" ON "city_configs"("name");

CREATE TABLE IF NOT EXISTS "commission_rules" (
  "id" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "target" TEXT NOT NULL,
  "commission_pct" DECIMAL(5, 2) NOT NULL,
  "pass_fixed_payout_per_ride" DECIMAL(10, 2) NOT NULL DEFAULT 42.00,
  "pass_fixed_payout_per_km" DECIMAL(10, 2) NOT NULL DEFAULT 8.50,
  "updated_by" TEXT NOT NULL DEFAULT 'Super Admin',
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commission_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
  "id" TEXT NOT NULL,
  "actor_user_id" TEXT,
  "actor_email" TEXT NOT NULL,
  "actor_name" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "event_type" TEXT NOT NULL DEFAULT 'Sensitive Action',
  "action" TEXT NOT NULL,
  "target" TEXT NOT NULL,
  "ip_or_device" TEXT NOT NULL DEFAULT 'Admin Portal Web',
  "detail" TEXT NOT NULL DEFAULT '',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "admin_audit_logs_created_at_idx" ON "admin_audit_logs"("created_at");
CREATE INDEX IF NOT EXISTS "admin_audit_logs_event_type_created_at_idx" ON "admin_audit_logs"("event_type", "created_at");

CREATE TABLE IF NOT EXISTS "admin_settings" (
  "key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updated_by_admin_id" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_settings_pkey" PRIMARY KEY ("key")
);
