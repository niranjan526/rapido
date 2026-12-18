-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "email" TEXT NOT NULL,
    "country_code" TEXT NOT NULL DEFAULT '+91',
    "phone" TEXT,
    "password_hash" TEXT,
    "auth_provider" TEXT NOT NULL DEFAULT 'local',
    "google_id" TEXT,
    "apple_id" TEXT,
    "role" TEXT NOT NULL DEFAULT 'captain',
    "is_phone_verified" BOOLEAN NOT NULL DEFAULT false,
    "is_email_verified" BOOLEAN NOT NULL DEFAULT false,
    "avatar_url" TEXT,
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 4.85,
    "total_rides" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_verifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "target" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "ride_id" TEXT,
    "driver_id" TEXT,
    "scheduled_date_iso" TEXT NOT NULL DEFAULT '',
    "journey_slot" TEXT NOT NULL DEFAULT '',
    "code_hash" TEXT NOT NULL,
    "code_encrypted" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "resend_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'active',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "device_id" TEXT,
    "device_name" TEXT,
    "platform" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drivers" (
    "user_id" TEXT NOT NULL,
    "captain_code" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "dob" TEXT,
    "gender" TEXT,
    "languages_spoken" TEXT NOT NULL DEFAULT 'English',
    "emergency_contact" TEXT,
    "blood_group" TEXT,
    "valid_upto" TEXT,
    "address_line" TEXT,
    "city" TEXT NOT NULL DEFAULT 'Hyderabad',
    "state" TEXT,
    "postal_code" TEXT,
    "account_status" TEXT NOT NULL DEFAULT 'pending_verification',
    "availability_status" TEXT NOT NULL DEFAULT 'offline',
    "current_hub_id" TEXT NOT NULL DEFAULT 'hub-1',
    "operating_zone" TEXT NOT NULL DEFAULT 'Hitech City, Madhapur • Hyderabad',
    "last_latitude" DECIMAL(9,6),
    "last_longitude" DECIMAL(9,6),
    "last_location_at" TIMESTAMP(3),
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_online_at" TIMESTAMP(3),
    "online_duration_seconds" INTEGER NOT NULL DEFAULT 0,
    "auto_accept_rides" BOOLEAN NOT NULL DEFAULT true,
    "app_language" TEXT NOT NULL DEFAULT 'English',
    "notification_language" TEXT NOT NULL DEFAULT 'English',
    "referral_code" TEXT NOT NULL,
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 4.90,
    "total_trips" INTEGER NOT NULL DEFAULT 0,
    "total_distance_km" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "acceptance_rate" DECIMAL(5,2) NOT NULL DEFAULT 94.00,
    "completion_rate" DECIMAL(5,2) NOT NULL DEFAULT 97.50,
    "profile_completion_pct" INTEGER NOT NULL DEFAULT 40,
    "active_access_pass_expires_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "drivers_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "driver_documents" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "doc_type" TEXT NOT NULL,
    "document_number_masked" TEXT,
    "file_url" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "file_size_bytes" INTEGER NOT NULL,
    "storage_provider" TEXT NOT NULL DEFAULT 'local',
    "expiry_date" TIMESTAMP(3),
    "verification_status" TEXT NOT NULL DEFAULT 'pending_review',
    "rejection_reason" TEXT,
    "verified_by_admin_id" TEXT,
    "verified_at" TIMESTAMP(3),
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" TEXT NOT NULL,
    "vehicle_category" TEXT NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "plate_number" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "manufacture_year" INTEGER NOT NULL,
    "seating_capacity" TEXT NOT NULL DEFAULT '1 Pillion',
    "operating_zone" TEXT NOT NULL DEFAULT 'Hitech City Hub',
    "insurance_policy" TEXT,
    "insurance_valid_until" TIMESTAMP(3),
    "permit_number" TEXT,
    "permit_valid_until" TIMESTAMP(3),
    "images_json" JSONB NOT NULL DEFAULT '{}',
    "approval_status" TEXT NOT NULL DEFAULT 'pending_review',
    "rejection_reason" TEXT,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_vehicles" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassigned_at" TIMESTAMP(3),

    CONSTRAINT "driver_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_services" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "service_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "locked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "driver_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_locations" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "heading" DECIMAL(5,2),
    "speed_kmh" DECIMAL(6,2),
    "accuracy_meters" DECIMAL(6,2),
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_locations" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "speed_kmh" DECIMAL(6,2),
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_configs" (
    "id" TEXT NOT NULL,
    "vehicle_category" TEXT NOT NULL,
    "city_code" TEXT NOT NULL DEFAULT 'HYD',
    "base_fare_inr" DECIMAL(10,2) NOT NULL,
    "base_distance_km" DECIMAL(6,2) NOT NULL DEFAULT 1.50,
    "per_km_rate_inr" DECIMAL(10,2) NOT NULL,
    "per_minute_rate_inr" DECIMAL(10,2) NOT NULL,
    "waiting_charge_per_min_inr" DECIMAL(10,2) NOT NULL,
    "free_waiting_minutes" INTEGER NOT NULL DEFAULT 3,
    "minimum_fare_inr" DECIMAL(10,2) NOT NULL,
    "surge_multiplier_min" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "surge_multiplier_max" DECIMAL(4,2) NOT NULL DEFAULT 2.50,
    "night_charge_percent" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "night_window_start" TEXT NOT NULL DEFAULT '23:00',
    "night_window_end" TEXT NOT NULL DEFAULT '05:00',
    "gst_percent" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "commission_percent" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
    "cancellation_fee_inr" DECIMAL(10,2) NOT NULL DEFAULT 25.00,
    "cancellation_free_wait_mins" INTEGER NOT NULL DEFAULT 3,
    "access_pass_fee_inr" DECIMAL(10,2) NOT NULL DEFAULT 29.00,
    "access_pass_duration_mode" TEXT NOT NULL DEFAULT 'end_of_day',
    "access_pass_applies_to_pass_rides" BOOLEAN NOT NULL DEFAULT false,
    "pass_ride_incentive_default_inr" DECIMAL(10,2) NOT NULL DEFAULT 15.00,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_by_admin_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricing_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rides" (
    "id" TEXT NOT NULL,
    "order_code" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "assigned_driver_id" TEXT,
    "vehicle_category" TEXT NOT NULL,
    "booking_type" TEXT NOT NULL DEFAULT 'standard',
    "pickup_address" TEXT NOT NULL,
    "pickup_lat" DECIMAL(9,6),
    "pickup_lng" DECIMAL(9,6),
    "drop_address" TEXT NOT NULL,
    "drop_lat" DECIMAL(9,6),
    "drop_lng" DECIMAL(9,6),
    "estimated_distance_km" DECIMAL(10,2) NOT NULL,
    "estimated_duration_mins" INTEGER NOT NULL,
    "actual_distance_km" DECIMAL(10,2),
    "actual_duration_mins" INTEGER,
    "waiting_minutes" INTEGER NOT NULL DEFAULT 0,
    "surge_multiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "tolls_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "promo_code" TEXT,
    "discount_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "estimated_fare_inr" DECIMAL(10,2) NOT NULL,
    "final_fare_inr" DECIMAL(10,2),
    "payment_mode" TEXT NOT NULL DEFAULT 'Cash',
    "status" TEXT NOT NULL DEFAULT 'requested',
    "pass_id" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "scheduled_date_iso" TEXT,
    "journey_slot" TEXT,
    "schedule_changes_json" JSONB NOT NULL DEFAULT '[]',
    "cancel_reason" TEXT,
    "cancelled_by" TEXT,
    "request_expires_at" TIMESTAMP(3),
    "arrived_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_assignments" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "previous_driver_id" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'dispatch',
    "status" TEXT NOT NULL DEFAULT 'assigned',
    "reason" TEXT,
    "note" TEXT,
    "unavailable_window" TEXT,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "ride_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_status_history" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "changed_by_user_id" TEXT,
    "reason" TEXT,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ride_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fare_breakdowns" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "pricing_config_id" TEXT NOT NULL,
    "base_fare_inr" DECIMAL(10,2) NOT NULL,
    "distance_fare_inr" DECIMAL(10,2) NOT NULL,
    "time_fare_inr" DECIMAL(10,2) NOT NULL,
    "waiting_fare_inr" DECIMAL(10,2) NOT NULL,
    "surge_extra_inr" DECIMAL(10,2) NOT NULL,
    "night_charge_inr" DECIMAL(10,2) NOT NULL,
    "tolls_inr" DECIMAL(10,2) NOT NULL,
    "discount_inr" DECIMAL(10,2) NOT NULL,
    "gst_tax_inr" DECIMAL(10,2) NOT NULL,
    "cancellation_fee_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "gross_fare_inr" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fare_breakdowns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ratings" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "feedback" TEXT,
    "tags_json" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_types" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "pass_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "passes" (
    "id" TEXT NOT NULL,
    "pass_type_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "vehicle_category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "activated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_until" TIMESTAMP(3) NOT NULL,
    "price_paid_inr" DECIMAL(10,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distance_pass_details" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "entitled_km" DECIMAL(10,2) NOT NULL,
    "consumed_km" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "remaining_km" DECIMAL(10,2) NOT NULL,
    "renewal_charge_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "refund_eligible" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "distance_pass_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_pass_details" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "origin_label" TEXT NOT NULL,
    "origin_lat" DECIMAL(9,6),
    "origin_lng" DECIMAL(9,6),
    "destination_label" TEXT NOT NULL,
    "destination_lat" DECIMAL(9,6),
    "destination_lng" DECIMAL(9,6),
    "total_rides" INTEGER NOT NULL,
    "remaining_rides" INTEGER NOT NULL,
    "daily_ride_limit" INTEGER NOT NULL DEFAULT 2,
    "scheduled_time_label" TEXT,
    "commute_preference" TEXT NOT NULL DEFAULT 'self',

    CONSTRAINT "route_pass_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_passes" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "assignment_status" TEXT NOT NULL DEFAULT 'pending',
    "accepted_at" TIMESTAMP(3),
    "rejected_at" TIMESTAMP(3),
    "activated_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_usage" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "driver_pass_id" TEXT,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "distance_consumed_km" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "rides_consumed" INTEGER NOT NULL DEFAULT 1,
    "fare_covered_inr" DECIMAL(10,2) NOT NULL,
    "driver_payout_inr" DECIMAL(10,2) NOT NULL,
    "driver_bonus_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_status_history" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "driver_pass_id" TEXT,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "changed_by_user_id" TEXT,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_payments" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT,
    "driver_id" TEXT,
    "customer_id" TEXT,
    "payment_kind" TEXT NOT NULL,
    "amount_inr" DECIMAL(10,2) NOT NULL,
    "payment_method" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_refunds" (
    "id" TEXT NOT NULL,
    "pass_payment_id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "amount_inr" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processed',
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "balance_inr" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "pending_balance_inr" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_accounts" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "account_type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "account_holder_name" TEXT,
    "bank_name" TEXT,
    "account_number_masked" TEXT,
    "account_number_hash" TEXT,
    "ifsc_code" TEXT,
    "upi_id" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "verification_status" TEXT NOT NULL DEFAULT 'verified',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_earnings" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "ride_id" TEXT,
    "pass_usage_id" TEXT,
    "earning_type" TEXT NOT NULL,
    "gross_fare_inr" DECIMAL(10,2) NOT NULL,
    "platform_commission_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "bonus_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "incentive_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "adjustment_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "net_earning_inr" DECIMAL(10,2) NOT NULL,
    "access_pass_applied" BOOLEAN NOT NULL DEFAULT false,
    "earned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_earnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_commissions" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "commission_percent" DECIMAL(5,2) NOT NULL,
    "gross_fare_inr" DECIMAL(10,2) NOT NULL,
    "commission_inr" DECIMAL(10,2) NOT NULL,
    "waived_by_access_pass" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_requests" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "payout_account_id" TEXT,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "destination_label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "idempotency_key" TEXT NOT NULL,
    "failure_reason" TEXT,
    "processed_by_admin_id" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "payout_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_transactions" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "tx_type" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "balance_before_inr" DECIMAL(12,2) NOT NULL,
    "balance_after_inr" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "reference_id" TEXT,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_adjustments" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "ride_id" TEXT,
    "adjustment_type" TEXT NOT NULL,
    "amount_inr" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by_admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_ledger" (
    "id" TEXT NOT NULL,
    "entry_group_id" TEXT NOT NULL,
    "account_side" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "reference_type" TEXT NOT NULL,
    "reference_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ride_id" TEXT,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "push_sent" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" TEXT NOT NULL,
    "ticket_code" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "issue_category" TEXT NOT NULL,
    "ride_id" TEXT,
    "txn_reference" TEXT,
    "disputed_amount_inr" DECIMAL(10,2),
    "description" TEXT NOT NULL,
    "attachment_url" TEXT,
    "attachment_name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_responses" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "sender_role" TEXT NOT NULL,
    "sender_id" TEXT,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_responses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_apple_id_key" ON "users"("apple_id");

-- CreateIndex
CREATE INDEX "otp_verifications_target_channel_purpose_created_at_idx" ON "otp_verifications"("target", "channel", "purpose", "created_at");

-- CreateIndex
CREATE INDEX "otp_verifications_ride_id_driver_id_status_idx" ON "otp_verifications"("ride_id", "driver_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "driver_sessions_refresh_token_hash_key" ON "driver_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "driver_sessions_user_id_revoked_at_idx" ON "driver_sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_captain_code_key" ON "drivers"("captain_code");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_application_id_key" ON "drivers"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_referral_code_key" ON "drivers"("referral_code");

-- CreateIndex
CREATE INDEX "drivers_availability_status_account_status_idx" ON "drivers"("availability_status", "account_status");

-- CreateIndex
CREATE INDEX "driver_documents_verification_status_expiry_date_idx" ON "driver_documents"("verification_status", "expiry_date");

-- CreateIndex
CREATE UNIQUE INDEX "driver_documents_driver_id_doc_type_key" ON "driver_documents"("driver_id", "doc_type");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_plate_number_key" ON "vehicles"("plate_number");

-- CreateIndex
CREATE INDEX "driver_vehicles_driver_id_is_active_idx" ON "driver_vehicles"("driver_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "driver_vehicles_driver_id_vehicle_id_key" ON "driver_vehicles"("driver_id", "vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "driver_services_driver_id_service_key_key" ON "driver_services"("driver_id", "service_key");

-- CreateIndex
CREATE INDEX "driver_locations_driver_id_recorded_at_idx" ON "driver_locations"("driver_id", "recorded_at");

-- CreateIndex
CREATE INDEX "trip_locations_ride_id_recorded_at_idx" ON "trip_locations"("ride_id", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_configs_vehicle_category_key" ON "pricing_configs"("vehicle_category");

-- CreateIndex
CREATE UNIQUE INDEX "rides_order_code_key" ON "rides"("order_code");

-- CreateIndex
CREATE INDEX "rides_status_created_at_idx" ON "rides"("status", "created_at");

-- CreateIndex
CREATE INDEX "rides_assigned_driver_id_status_idx" ON "rides"("assigned_driver_id", "status");

-- CreateIndex
CREATE INDEX "ride_assignments_ride_id_assigned_at_idx" ON "ride_assignments"("ride_id", "assigned_at");

-- CreateIndex
CREATE INDEX "ride_assignments_driver_id_status_idx" ON "ride_assignments"("driver_id", "status");

-- CreateIndex
CREATE INDEX "ride_status_history_ride_id_created_at_idx" ON "ride_status_history"("ride_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "fare_breakdowns_ride_id_key" ON "fare_breakdowns"("ride_id");

-- CreateIndex
CREATE UNIQUE INDEX "ratings_ride_id_key" ON "ratings"("ride_id");

-- CreateIndex
CREATE INDEX "ratings_driver_id_created_at_idx" ON "ratings"("driver_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "pass_types_code_key" ON "pass_types"("code");

-- CreateIndex
CREATE INDEX "passes_customer_id_status_idx" ON "passes"("customer_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "distance_pass_details_pass_id_key" ON "distance_pass_details"("pass_id");

-- CreateIndex
CREATE UNIQUE INDEX "route_pass_details_pass_id_key" ON "route_pass_details"("pass_id");

-- CreateIndex
CREATE INDEX "driver_passes_driver_id_assignment_status_idx" ON "driver_passes"("driver_id", "assignment_status");

-- CreateIndex
CREATE UNIQUE INDEX "driver_passes_pass_id_driver_id_key" ON "driver_passes"("pass_id", "driver_id");

-- CreateIndex
CREATE UNIQUE INDEX "pass_usage_ride_id_key" ON "pass_usage"("ride_id");

-- CreateIndex
CREATE INDEX "pass_usage_pass_id_used_at_idx" ON "pass_usage"("pass_id", "used_at");

-- CreateIndex
CREATE INDEX "pass_status_history_pass_id_created_at_idx" ON "pass_status_history"("pass_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "pass_payments_idempotency_key_key" ON "pass_payments"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_driver_id_key" ON "wallets"("driver_id");

-- CreateIndex
CREATE INDEX "payout_accounts_driver_id_is_default_idx" ON "payout_accounts"("driver_id", "is_default");

-- CreateIndex
CREATE INDEX "driver_earnings_driver_id_earned_at_idx" ON "driver_earnings"("driver_id", "earned_at");

-- CreateIndex
CREATE UNIQUE INDEX "platform_commissions_ride_id_key" ON "platform_commissions"("ride_id");

-- CreateIndex
CREATE UNIQUE INDEX "payout_requests_idempotency_key_key" ON "payout_requests"("idempotency_key");

-- CreateIndex
CREATE INDEX "payout_requests_driver_id_status_requested_at_idx" ON "payout_requests"("driver_id", "status", "requested_at");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_transactions_idempotency_key_key" ON "wallet_transactions"("idempotency_key");

-- CreateIndex
CREATE INDEX "wallet_transactions_wallet_id_created_at_idx" ON "wallet_transactions"("wallet_id", "created_at");

-- CreateIndex
CREATE INDEX "financial_ledger_entry_group_id_idx" ON "financial_ledger"("entry_group_id");

-- CreateIndex
CREATE INDEX "financial_ledger_reference_type_reference_id_idx" ON "financial_ledger"("reference_type", "reference_id");

-- CreateIndex
CREATE INDEX "notifications_driver_id_is_read_created_at_idx" ON "notifications"("driver_id", "is_read", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_code_key" ON "support_tickets"("ticket_code");

-- CreateIndex
CREATE INDEX "support_tickets_driver_id_status_created_at_idx" ON "support_tickets"("driver_id", "status", "created_at");

-- AddForeignKey
ALTER TABLE "otp_verifications" ADD CONSTRAINT "otp_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_sessions" ADD CONSTRAINT "driver_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_documents" ADD CONSTRAINT "driver_documents_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_vehicles" ADD CONSTRAINT "driver_vehicles_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_vehicles" ADD CONSTRAINT "driver_vehicles_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_services" ADD CONSTRAINT "driver_services_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_locations" ADD CONSTRAINT "trip_locations_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_assigned_driver_id_fkey" FOREIGN KEY ("assigned_driver_id") REFERENCES "drivers"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_status_history" ADD CONSTRAINT "ride_status_history_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fare_breakdowns" ADD CONSTRAINT "fare_breakdowns_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fare_breakdowns" ADD CONSTRAINT "fare_breakdowns_pricing_config_id_fkey" FOREIGN KEY ("pricing_config_id") REFERENCES "pricing_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passes" ADD CONSTRAINT "passes_pass_type_id_fkey" FOREIGN KEY ("pass_type_id") REFERENCES "pass_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passes" ADD CONSTRAINT "passes_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distance_pass_details" ADD CONSTRAINT "distance_pass_details_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_pass_details" ADD CONSTRAINT "route_pass_details_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_passes" ADD CONSTRAINT "driver_passes_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_passes" ADD CONSTRAINT "driver_passes_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_usage" ADD CONSTRAINT "pass_usage_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_usage" ADD CONSTRAINT "pass_usage_driver_pass_id_fkey" FOREIGN KEY ("driver_pass_id") REFERENCES "driver_passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_usage" ADD CONSTRAINT "pass_usage_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_usage" ADD CONSTRAINT "pass_usage_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_status_history" ADD CONSTRAINT "pass_status_history_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_refunds" ADD CONSTRAINT "pass_refunds_pass_payment_id_fkey" FOREIGN KEY ("pass_payment_id") REFERENCES "pass_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_earnings" ADD CONSTRAINT "driver_earnings_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_earnings" ADD CONSTRAINT "driver_earnings_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_commissions" ADD CONSTRAINT "platform_commissions_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_payout_account_id_fkey" FOREIGN KEY ("payout_account_id") REFERENCES "payout_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_adjustments" ADD CONSTRAINT "financial_adjustments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_responses" ADD CONSTRAINT "support_ticket_responses_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

