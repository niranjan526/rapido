ALTER TABLE "payout_accounts"
ADD COLUMN IF NOT EXISTS "gateway_contact_id" TEXT,
ADD COLUMN IF NOT EXISTS "gateway_fund_account_id" TEXT;

ALTER TABLE "payout_requests"
ADD COLUMN IF NOT EXISTS "gateway_payout_id" TEXT,
ADD COLUMN IF NOT EXISTS "gateway_status" TEXT,
ADD COLUMN IF NOT EXISTS "gateway_mode" TEXT,
ADD COLUMN IF NOT EXISTS "gateway_utr" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "payout_requests_gateway_payout_id_key"
ON "payout_requests"("gateway_payout_id");

CREATE TABLE IF NOT EXISTS "gateway_payments" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'razorpay',
  "purpose" TEXT NOT NULL,
  "amount_inr" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "razorpay_order_id" TEXT NOT NULL,
  "razorpay_payment_id" TEXT,
  "razorpay_signature" TEXT,
  "payment_link_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'created',
  "reference_id" TEXT,
  "metadata" JSONB,
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gateway_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gateway_payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "gateway_payments_razorpay_order_id_key"
ON "gateway_payments"("razorpay_order_id");

CREATE UNIQUE INDEX IF NOT EXISTS "gateway_payments_razorpay_payment_id_key"
ON "gateway_payments"("razorpay_payment_id");

CREATE INDEX IF NOT EXISTS "gateway_payments_user_id_status_idx"
ON "gateway_payments"("user_id", "status");
