-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "email" TEXT,
    "country_code" TEXT NOT NULL DEFAULT '+91',
    "phone" TEXT,
    "password_hash" TEXT,
    "signup_token_hash" TEXT,
    "signup_token_expires_at" TIMESTAMP(3),
    "auth_provider" TEXT NOT NULL DEFAULT 'password',
    "google_id" TEXT,
    "apple_id" TEXT,
    "firebase_uid" TEXT,
    "role" TEXT NOT NULL DEFAULT 'customer',
    "is_phone_verified" BOOLEAN NOT NULL DEFAULT false,
    "is_email_verified" BOOLEAN NOT NULL DEFAULT false,
    "avatar_url" TEXT,
    "emergency_contact_phone" TEXT,
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 5.00,
    "total_rides" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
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

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_settings" (
    "user_id" TEXT NOT NULL,
    "app_language_code" TEXT NOT NULL DEFAULT 'en',
    "rider_app_language" TEXT NOT NULL DEFAULT 'English',
    "rider_voice_language" TEXT NOT NULL DEFAULT 'English',
    "notification_prefs" JSONB NOT NULL DEFAULT '{"rideUpdates":true,"promoOffers":true,"walletAlerts":true,"safetyAlerts":true}',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("user_id")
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
    "booking_type" TEXT,
    "pass_id" TEXT,
    "scheduled_date_iso" TEXT NOT NULL DEFAULT '',
    "journey_slot" TEXT NOT NULL DEFAULT 'single',
    "code_hash" TEXT NOT NULL,
    "code_encrypted" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "resend_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "otp_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drivers" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "captain_code" TEXT NOT NULL,
    "dob" TEXT,
    "gender" TEXT,
    "languages_spoken" TEXT NOT NULL DEFAULT 'English, Hindi',
    "emergency_contact" TEXT,
    "blood_group" TEXT,
    "address_line" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postal_code" TEXT,
    "account_status" TEXT NOT NULL DEFAULT 'pending_verification',
    "rejection_reason" TEXT,
    "availability_status" TEXT NOT NULL DEFAULT 'offline',
    "is_online" BOOLEAN NOT NULL DEFAULT false,
    "active_zone_id" TEXT NOT NULL DEFAULT 'zone-1',
    "active_zone_name" TEXT NOT NULL DEFAULT 'Madhapur Hub',
    "auto_accept_rides" BOOLEAN NOT NULL DEFAULT false,
    "app_language" TEXT NOT NULL DEFAULT 'English',
    "notification_language" TEXT NOT NULL DEFAULT 'English',
    "current_lat" DOUBLE PRECISION,
    "current_lng" DOUBLE PRECISION,
    "last_location_at" TIMESTAMP(3),
    "online_started_at" TIMESTAMP(3),
    "online_seconds_today" INTEGER NOT NULL DEFAULT 0,
    "last_active_at" TIMESTAMP(3),
    "profile_completion_pct" INTEGER NOT NULL DEFAULT 35,
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 4.90,
    "total_trips" INTEGER NOT NULL DEFAULT 0,
    "acceptance_rate" DECIMAL(5,2) NOT NULL DEFAULT 98.00,
    "completion_rate" DECIMAL(5,2) NOT NULL DEFAULT 97.00,
    "cancellation_rate" DECIMAL(5,2) NOT NULL DEFAULT 1.00,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "drivers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_documents" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "document_number" TEXT,
    "front_file_key" TEXT,
    "front_file_url" TEXT NOT NULL,
    "back_file_key" TEXT,
    "back_file_url" TEXT,
    "mime_type" TEXT NOT NULL DEFAULT 'image/jpeg',
    "file_size_bytes" INTEGER NOT NULL DEFAULT 0,
    "expiry_date" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "rejection_reason" TEXT,
    "reviewed_by_user_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" TEXT NOT NULL,
    "registration_number" TEXT NOT NULL,
    "vehicle_category" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "color" TEXT,
    "manufacture_year" INTEGER,
    "rc_document_url" TEXT,
    "insurance_policy_no" TEXT,
    "insurance_expiry" TIMESTAMP(3),
    "insurance_doc_url" TEXT,
    "permit_number" TEXT,
    "permit_expiry" TIMESTAMP(3),
    "permit_doc_url" TEXT,
    "approval_status" TEXT NOT NULL DEFAULT 'pending_review',
    "rejection_reason" TEXT,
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
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_services" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "service_code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_locations" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "heading" DOUBLE PRECISION,
    "speed_kmh" DOUBLE PRECISION,
    "accuracy_meters" DOUBLE PRECISION,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_places" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "place_type" TEXT NOT NULL DEFAULT 'favorite',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "safe_places" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT 'Hyderabad',
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Safe Zone',
    "open_status" TEXT NOT NULL DEFAULT 'Open 24 Hours',
    "is_24x7" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "safe_places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promo_codes" (
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "discount_percent" INTEGER NOT NULL,
    "max_discount_inr" DECIMAL(10,2) NOT NULL,
    "min_fare_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promo_codes_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "trusted_contacts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "relation" TEXT NOT NULL DEFAULT 'Emergency',
    "notify_on_sos" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trusted_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emergency_sos_alerts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "ride_id" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "location_label" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'active',
    "triggered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "emergency_sos_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_share_links" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "share_token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ride_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_configs" (
    "id" TEXT NOT NULL,
    "vehicle_category" TEXT NOT NULL,
    "city_code" TEXT NOT NULL DEFAULT 'HYD',
    "base_fare_inr" DECIMAL(10,2) NOT NULL,
    "base_distance_km" DECIMAL(6,2) NOT NULL,
    "per_km_rate_inr" DECIMAL(10,2) NOT NULL,
    "per_minute_rate_inr" DECIMAL(10,2) NOT NULL,
    "waiting_charge_per_min_inr" DECIMAL(10,2) NOT NULL,
    "free_waiting_minutes" INTEGER NOT NULL DEFAULT 3,
    "minimum_fare_inr" DECIMAL(10,2) NOT NULL,
    "surge_multiplier_min" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "surge_multiplier_max" DECIMAL(4,2) NOT NULL DEFAULT 2.50,
    "night_charge_percent" DECIMAL(5,2) NOT NULL DEFAULT 20.00,
    "night_window_start" TEXT NOT NULL DEFAULT '23:00',
    "night_window_end" TEXT NOT NULL DEFAULT '05:00',
    "gst_percent" DECIMAL(5,2) NOT NULL DEFAULT 5.00,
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
    "customer_id" TEXT,
    "driver_id" TEXT,
    "vehicle_id" TEXT,
    "booking_type" TEXT NOT NULL DEFAULT 'standard',
    "booking_for" TEXT NOT NULL DEFAULT 'self',
    "pass_id" TEXT,
    "journey_slot" TEXT,
    "vehicle_category" TEXT NOT NULL,
    "vehicle_label" TEXT NOT NULL DEFAULT '',
    "pickup_address" TEXT NOT NULL,
    "pickup_lat" DOUBLE PRECISION NOT NULL DEFAULT 17.4486,
    "pickup_lng" DOUBLE PRECISION NOT NULL DEFAULT 78.3908,
    "drop_address" TEXT NOT NULL,
    "drop_lat" DOUBLE PRECISION NOT NULL DEFAULT 17.4326,
    "drop_lng" DOUBLE PRECISION NOT NULL DEFAULT 78.4071,
    "pickup_zone" TEXT,
    "drop_zone" TEXT,
    "payment_method_id" TEXT,
    "payment_method_type" TEXT NOT NULL DEFAULT 'cash',
    "promo_code" TEXT,
    "quoted_fare_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "estimated_distance_km" DECIMAL(8,2) NOT NULL,
    "actual_distance_km" DECIMAL(8,2),
    "estimated_duration_mins" INTEGER NOT NULL DEFAULT 15,
    "actual_duration_mins" INTEGER,
    "waiting_minutes" INTEGER NOT NULL DEFAULT 0,
    "estimated_fare_inr" DECIMAL(10,2) NOT NULL,
    "final_fare_inr" DECIMAL(10,2),
    "pass_coverage_status" TEXT NOT NULL DEFAULT 'not_applicable',
    "covered_distance_km" DECIMAL(8,2) NOT NULL DEFAULT 0.00,
    "deducted_distance_km" DECIMAL(8,2) NOT NULL DEFAULT 0.00,
    "uncovered_fare_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "surge_multiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "tolls_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "discount_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "captain_name" TEXT,
    "captain_rating" DECIMAL(3,2),
    "vehicle_model_label" TEXT,
    "vehicle_plate_number" TEXT,
    "customer_rating" INTEGER,
    "customer_feedback" TEXT,
    "status" TEXT NOT NULL DEFAULT 'requested',
    "cancel_reason" TEXT,
    "cancelled_by" TEXT,
    "scheduled_date_iso" TEXT,
    "scheduled_time_label" TEXT,
    "schedule_changes_json" TEXT,
    "request_expires_at" TIMESTAMP(3),
    "accepted_at" TIMESTAMP(3),
    "arrived_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_stops" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "stop_order" INTEGER NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,

    CONSTRAINT "ride_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_assignments" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "offered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "ride_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_status_history" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "changed_by_id" TEXT,
    "actor_role" TEXT NOT NULL DEFAULT 'system',
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ride_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_locations" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "heading" DOUBLE PRECISION,
    "speed_kmh" DOUBLE PRECISION,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fare_breakdowns" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "vehicle_category" TEXT NOT NULL,
    "base_fare_inr" DECIMAL(10,2) NOT NULL,
    "distance_fare_inr" DECIMAL(10,2) NOT NULL,
    "time_fare_inr" DECIMAL(10,2) NOT NULL,
    "waiting_fare_inr" DECIMAL(10,2) NOT NULL,
    "surge_multiplier" DECIMAL(4,2) NOT NULL,
    "surge_extra_inr" DECIMAL(10,2) NOT NULL,
    "night_charge_inr" DECIMAL(10,2) NOT NULL,
    "tolls_inr" DECIMAL(10,2) NOT NULL,
    "discount_inr" DECIMAL(10,2) NOT NULL,
    "cancellation_fee_inr" DECIMAL(10,2) NOT NULL,
    "gst_tax_inr" DECIMAL(10,2) NOT NULL,
    "gross_fare_inr" DECIMAL(10,2) NOT NULL,
    "customer_payable_inr" DECIMAL(10,2) NOT NULL,
    "pass_covered_amount_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "formula_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fare_breakdowns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ratings" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "customer_id" TEXT,
    "score" INTEGER NOT NULL,
    "feedback" TEXT,
    "tags" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_plans" (
    "id" TEXT NOT NULL,
    "pass_kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "badge" TEXT NOT NULL DEFAULT '',
    "price_inr" DECIMAL(10,2) NOT NULL,
    "validity_days" INTEGER NOT NULL,
    "total_km" DECIMAL(8,2),
    "default_vehicle_category" TEXT NOT NULL DEFAULT 'auto',
    "features" JSONB NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "pass_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_types" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "default_validity_days" INTEGER NOT NULL DEFAULT 30,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "passes" (
    "id" TEXT NOT NULL,
    "pass_type_id" TEXT NOT NULL,
    "plan_id" TEXT,
    "pass_kind" TEXT NOT NULL,
    "customer_id" TEXT,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "title" TEXT NOT NULL,
    "vehicle_category" TEXT NOT NULL DEFAULT 'bike',
    "price_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "savings_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "status" TEXT NOT NULL DEFAULT 'active',
    "assigned_driver_id" TEXT,
    "driver_acceptance_status" TEXT NOT NULL DEFAULT 'pending',
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distance_pass_details" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "plan_title" TEXT NOT NULL DEFAULT '',
    "total_km" DECIMAL(8,2) NOT NULL,
    "used_km" DECIMAL(8,2) NOT NULL DEFAULT 0.00,
    "remaining_km" DECIMAL(8,2) NOT NULL,
    "total_days" INTEGER NOT NULL DEFAULT 30,
    "days_remaining" INTEGER NOT NULL DEFAULT 30,
    "max_distance_per_ride_km" DECIMAL(8,2),
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_until" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "distance_pass_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_pass_details" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "route_name" TEXT NOT NULL DEFAULT '',
    "pickup_stop" TEXT NOT NULL DEFAULT '',
    "drop_stop" TEXT NOT NULL DEFAULT '',
    "origin_address" TEXT NOT NULL,
    "destination_address" TEXT NOT NULL,
    "origin_lat" DOUBLE PRECISION NOT NULL,
    "origin_lng" DOUBLE PRECISION NOT NULL,
    "destination_lat" DOUBLE PRECISION NOT NULL,
    "destination_lng" DOUBLE PRECISION NOT NULL,
    "permitted_radius_km" DECIMAL(5,2) NOT NULL DEFAULT 2.00,
    "total_permitted_rides" INTEGER NOT NULL DEFAULT 60,
    "rides_used" INTEGER NOT NULL DEFAULT 0,
    "total_days" INTEGER NOT NULL DEFAULT 30,
    "days_remaining" INTEGER NOT NULL DEFAULT 30,
    "max_ride_distance_km" DECIMAL(8,2),
    "morning_slot_label" TEXT NOT NULL DEFAULT '09:00 AM',
    "evening_slot_label" TEXT NOT NULL DEFAULT '06:30 PM',

    CONSTRAINT "route_pass_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_pass_daily_rides" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "ride_date_iso" TEXT NOT NULL,
    "morning_status" TEXT NOT NULL DEFAULT 'scheduled',
    "evening_status" TEXT NOT NULL DEFAULT 'scheduled',
    "morning_ride_id" TEXT,
    "evening_ride_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "route_pass_daily_rides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_schedule_changes" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT,
    "pass_id" TEXT NOT NULL,
    "customer_id" TEXT,
    "slot" TEXT NOT NULL,
    "requested_time_label" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'applied',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ride_schedule_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_passes" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "pass_id" TEXT,
    "pass_category" TEXT NOT NULL,
    "assignment_status" TEXT NOT NULL DEFAULT 'pending',
    "price_paid_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "accepted_at" TIMESTAMP(3),
    "activated_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_usage" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "driver_id" TEXT,
    "km_consumed" DECIMAL(8,2) NOT NULL DEFAULT 0.00,
    "remaining_km_snapshot" DECIMAL(8,2),
    "fare_covered_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "driver_incentive_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distance_pass_deductions" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "distance_km" DECIMAL(8,2) NOT NULL,
    "before_remaining_km" DECIMAL(8,2) NOT NULL,
    "after_remaining_km" DECIMAL(8,2) NOT NULL,
    "uncovered_fare_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "distance_pass_deductions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_status_history" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "changed_by_id" TEXT,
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
    "status" TEXT NOT NULL DEFAULT 'completed',
    "reference_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_refunds" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "refund_amount_inr" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "method_type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL DEFAULT '',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "account_scope" TEXT NOT NULL DEFAULT 'captain',
    "balance_inr" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "pending_inr" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "lifetime_earned_inr" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "lifetime_withdrawn_inr" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "daily_transfer_limit" INTEGER NOT NULL DEFAULT 3,
    "transfers_used_today" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_accounts" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "account_type" TEXT NOT NULL,
    "account_label" TEXT NOT NULL,
    "holder_name" TEXT NOT NULL,
    "account_number" TEXT,
    "ifsc_code" TEXT,
    "upi_id" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "is_verified" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_requests" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "destination" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "idempotency_key" TEXT NOT NULL,
    "failure_reason" TEXT,
    "reviewed_by_id" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settled_at" TIMESTAMP(3),

    CONSTRAINT "payout_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_transactions" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_scope" TEXT NOT NULL DEFAULT 'captain',
    "tx_type" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'ride',
    "title" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL DEFAULT '',
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "balance_before_inr" DECIMAL(12,2) NOT NULL,
    "balance_after_inr" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "reference_id" TEXT,
    "idempotency_key" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_earnings" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "ride_id" TEXT,
    "earning_kind" TEXT NOT NULL DEFAULT 'ride',
    "gross_fare_inr" DECIMAL(10,2) NOT NULL,
    "platform_commission_inr" DECIMAL(10,2) NOT NULL,
    "commission_percent" DECIMAL(5,2) NOT NULL,
    "incentive_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "bonus_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "adjustment_inr" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "net_earning_inr" DECIMAL(10,2) NOT NULL,
    "waived_by_access_pass" BOOLEAN NOT NULL DEFAULT false,
    "earned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_earnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_commissions" (
    "id" TEXT NOT NULL,
    "ride_id" TEXT NOT NULL,
    "gross_fare_inr" DECIMAL(10,2) NOT NULL,
    "commission_rate" DECIMAL(5,2) NOT NULL,
    "commission_inr" DECIMAL(10,2) NOT NULL,
    "gst_on_commission" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "waived_by_access_pass" BOOLEAN NOT NULL DEFAULT false,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_adjustments" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "amount_inr" DECIMAL(10,2) NOT NULL,
    "direction" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by_admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_ledger" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT,
    "ride_id" TEXT,
    "entry_type" TEXT NOT NULL,
    "account_bucket" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "reference_id" TEXT,
    "idempotency_key" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_scope" TEXT NOT NULL DEFAULT 'captain',
    "kind" TEXT NOT NULL,
    "ride_id" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "push_sent" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" TEXT NOT NULL,
    "ticket_code" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_scope" TEXT NOT NULL DEFAULT 'captain',
    "category" TEXT NOT NULL DEFAULT 'general',
    "topic" TEXT NOT NULL DEFAULT '',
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
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_chat_messages" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_chat_messages_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users"("firebase_uid");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_refresh_token_hash_key" ON "user_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "user_sessions_user_id_revoked_at_idx" ON "user_sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "otp_verifications_target_channel_purpose_idx" ON "otp_verifications"("target", "channel", "purpose");

-- CreateIndex
CREATE INDEX "otp_verifications_ride_id_scheduled_date_iso_journey_slot_s_idx" ON "otp_verifications"("ride_id", "scheduled_date_iso", "journey_slot", "status");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_user_id_key" ON "drivers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_captain_code_key" ON "drivers"("captain_code");

-- CreateIndex
CREATE INDEX "drivers_account_status_availability_status_idx" ON "drivers"("account_status", "availability_status");

-- CreateIndex
CREATE INDEX "driver_documents_driver_id_document_type_idx" ON "driver_documents"("driver_id", "document_type");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_registration_number_key" ON "vehicles"("registration_number");

-- CreateIndex
CREATE UNIQUE INDEX "driver_vehicles_driver_id_vehicle_id_key" ON "driver_vehicles"("driver_id", "vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "driver_services_driver_id_service_code_key" ON "driver_services"("driver_id", "service_code");

-- CreateIndex
CREATE INDEX "driver_locations_driver_id_recorded_at_idx" ON "driver_locations"("driver_id", "recorded_at");

-- CreateIndex
CREATE INDEX "saved_places_user_id_idx" ON "saved_places"("user_id");

-- CreateIndex
CREATE INDEX "trusted_contacts_user_id_idx" ON "trusted_contacts"("user_id");

-- CreateIndex
CREATE INDEX "emergency_sos_alerts_user_id_status_idx" ON "emergency_sos_alerts"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ride_share_links_share_token_key" ON "ride_share_links"("share_token");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_configs_vehicle_category_key" ON "pricing_configs"("vehicle_category");

-- CreateIndex
CREATE UNIQUE INDEX "rides_order_code_key" ON "rides"("order_code");

-- CreateIndex
CREATE INDEX "rides_status_created_at_idx" ON "rides"("status", "created_at");

-- CreateIndex
CREATE INDEX "rides_driver_id_status_idx" ON "rides"("driver_id", "status");

-- CreateIndex
CREATE INDEX "rides_customer_id_status_created_at_idx" ON "rides"("customer_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ride_stops_ride_id_stop_order_key" ON "ride_stops"("ride_id", "stop_order");

-- CreateIndex
CREATE INDEX "ride_assignments_ride_id_driver_id_idx" ON "ride_assignments"("ride_id", "driver_id");

-- CreateIndex
CREATE INDEX "ride_status_history_ride_id_created_at_idx" ON "ride_status_history"("ride_id", "created_at");

-- CreateIndex
CREATE INDEX "trip_locations_ride_id_recorded_at_idx" ON "trip_locations"("ride_id", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "fare_breakdowns_ride_id_key" ON "fare_breakdowns"("ride_id");

-- CreateIndex
CREATE INDEX "ratings_driver_id_created_at_idx" ON "ratings"("driver_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "pass_types_code_key" ON "pass_types"("code");

-- CreateIndex
CREATE INDEX "passes_pass_kind_status_idx" ON "passes"("pass_kind", "status");

-- CreateIndex
CREATE INDEX "passes_customer_id_status_idx" ON "passes"("customer_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "distance_pass_details_pass_id_key" ON "distance_pass_details"("pass_id");

-- CreateIndex
CREATE UNIQUE INDEX "route_pass_details_pass_id_key" ON "route_pass_details"("pass_id");

-- CreateIndex
CREATE UNIQUE INDEX "route_pass_daily_rides_pass_id_ride_date_iso_key" ON "route_pass_daily_rides"("pass_id", "ride_date_iso");

-- CreateIndex
CREATE INDEX "ride_schedule_changes_pass_id_created_at_idx" ON "ride_schedule_changes"("pass_id", "created_at");

-- CreateIndex
CREATE INDEX "driver_passes_driver_id_assignment_status_idx" ON "driver_passes"("driver_id", "assignment_status");

-- CreateIndex
CREATE UNIQUE INDEX "driver_passes_driver_id_pass_id_key" ON "driver_passes"("driver_id", "pass_id");

-- CreateIndex
CREATE INDEX "pass_usage_pass_id_used_at_idx" ON "pass_usage"("pass_id", "used_at");

-- CreateIndex
CREATE UNIQUE INDEX "distance_pass_deductions_ride_id_key" ON "distance_pass_deductions"("ride_id");

-- CreateIndex
CREATE INDEX "distance_pass_deductions_pass_id_created_at_idx" ON "distance_pass_deductions"("pass_id", "created_at");

-- CreateIndex
CREATE INDEX "pass_status_history_pass_id_created_at_idx" ON "pass_status_history"("pass_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_methods_user_id_idx" ON "payment_methods"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_account_scope_key" ON "wallets"("user_id", "account_scope");

-- CreateIndex
CREATE UNIQUE INDEX "payout_requests_idempotency_key_key" ON "payout_requests"("idempotency_key");

-- CreateIndex
CREATE INDEX "payout_requests_driver_id_status_idx" ON "payout_requests"("driver_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_transactions_idempotency_key_key" ON "wallet_transactions"("idempotency_key");

-- CreateIndex
CREATE INDEX "wallet_transactions_wallet_id_created_at_idx" ON "wallet_transactions"("wallet_id", "created_at");

-- CreateIndex
CREATE INDEX "wallet_transactions_user_id_role_scope_created_at_idx" ON "wallet_transactions"("user_id", "role_scope", "created_at");

-- CreateIndex
CREATE INDEX "driver_earnings_driver_id_earned_at_idx" ON "driver_earnings"("driver_id", "earned_at");

-- CreateIndex
CREATE UNIQUE INDEX "platform_commissions_ride_id_key" ON "platform_commissions"("ride_id");

-- CreateIndex
CREATE INDEX "financial_ledger_driver_id_created_at_idx" ON "financial_ledger"("driver_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_role_scope_is_read_created_at_idx" ON "notifications"("user_id", "role_scope", "is_read", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_code_key" ON "support_tickets"("ticket_code");

-- CreateIndex
CREATE INDEX "support_tickets_user_id_role_scope_created_at_idx" ON "support_tickets"("user_id", "role_scope", "created_at");

-- CreateIndex
CREATE INDEX "support_chat_messages_user_id_created_at_idx" ON "support_chat_messages"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_verifications" ADD CONSTRAINT "otp_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_verifications" ADD CONSTRAINT "otp_verifications_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_documents" ADD CONSTRAINT "driver_documents_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_vehicles" ADD CONSTRAINT "driver_vehicles_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_vehicles" ADD CONSTRAINT "driver_vehicles_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_services" ADD CONSTRAINT "driver_services_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_places" ADD CONSTRAINT "saved_places_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trusted_contacts" ADD CONSTRAINT "trusted_contacts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_sos_alerts" ADD CONSTRAINT "emergency_sos_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_share_links" ADD CONSTRAINT "ride_share_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_stops" ADD CONSTRAINT "ride_stops_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_status_history" ADD CONSTRAINT "ride_status_history_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_locations" ADD CONSTRAINT "trip_locations_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_locations" ADD CONSTRAINT "trip_locations_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fare_breakdowns" ADD CONSTRAINT "fare_breakdowns_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passes" ADD CONSTRAINT "passes_pass_type_id_fkey" FOREIGN KEY ("pass_type_id") REFERENCES "pass_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passes" ADD CONSTRAINT "passes_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distance_pass_details" ADD CONSTRAINT "distance_pass_details_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_pass_details" ADD CONSTRAINT "route_pass_details_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_pass_daily_rides" ADD CONSTRAINT "route_pass_daily_rides_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_schedule_changes" ADD CONSTRAINT "ride_schedule_changes_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_schedule_changes" ADD CONSTRAINT "ride_schedule_changes_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ride_schedule_changes" ADD CONSTRAINT "ride_schedule_changes_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_passes" ADD CONSTRAINT "driver_passes_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_passes" ADD CONSTRAINT "driver_passes_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_usage" ADD CONSTRAINT "pass_usage_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_usage" ADD CONSTRAINT "pass_usage_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_usage" ADD CONSTRAINT "pass_usage_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distance_pass_deductions" ADD CONSTRAINT "distance_pass_deductions_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distance_pass_deductions" ADD CONSTRAINT "distance_pass_deductions_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_status_history" ADD CONSTRAINT "pass_status_history_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_payments" ADD CONSTRAINT "pass_payments_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_payments" ADD CONSTRAINT "pass_payments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_refunds" ADD CONSTRAINT "pass_refunds_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_earnings" ADD CONSTRAINT "driver_earnings_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_earnings" ADD CONSTRAINT "driver_earnings_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_commissions" ADD CONSTRAINT "platform_commissions_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_adjustments" ADD CONSTRAINT "financial_adjustments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_ledger" ADD CONSTRAINT "financial_ledger_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_responses" ADD CONSTRAINT "support_ticket_responses_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_chat_messages" ADD CONSTRAINT "support_chat_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE UNIQUE INDEX IF NOT EXISTS "users_email_lower_unique" ON "users" (LOWER("email")) WHERE "email" IS NOT NULL;

