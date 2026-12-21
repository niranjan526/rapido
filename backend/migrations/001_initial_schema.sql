-- Ultra Rapido Normalized PostgreSQL Schema (001_initial_schema.sql)

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Core Identity & Auth
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'local' CHECK (auth_provider IN ('local', 'google', 'apple', 'firebase')),
  google_id TEXT UNIQUE,
  apple_id TEXT UNIQUE,
  firebase_uid TEXT UNIQUE,
  role_default TEXT NOT NULL DEFAULT 'customer' CHECK (role_default IN ('customer', 'captain')),
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  avatar_url TEXT,
  emergency_contact_phone TEXT,
  customer_rating NUMERIC(3, 2) NOT NULL DEFAULT 4.85,
  total_rides INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  target TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'email')),
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'login', 'reset')),
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  app_language_code TEXT NOT NULL DEFAULT 'en',
  rider_app_language TEXT NOT NULL DEFAULT 'en',
  rider_voice_language TEXT NOT NULL DEFAULT 'en',
  notification_prefs JSONB NOT NULL DEFAULT '{"rideUpdates":true,"captainArrival":true,"passRenewal":true,"walletAlerts":true,"promoOffers":true,"safetyAlerts":true,"paymentReceipts":true,"routePassReminders":true,"distancePassAlerts":true,"scheduledRideAlerts":true,"supportUpdates":true,"appUpdates":false}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Captain Profiles, KYC Documents & Vehicles
CREATE TABLE IF NOT EXISTS rider_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  captain_code TEXT NOT NULL UNIQUE,
  dob TEXT,
  city TEXT NOT NULL DEFAULT 'Srikakulam, AP',
  kyc_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (kyc_status IN ('pending_verification', 'approved', 'rejected')),
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  current_hub_id TEXT NOT NULL DEFAULT 'hub-1',
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.88,
  total_trips INTEGER NOT NULL DEFAULT 0,
  acceptance_rate NUMERIC(5, 2) NOT NULL DEFAULT 94.00,
  completion_rate NUMERIC(5, 2) NOT NULL DEFAULT 97.50,
  referral_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rider_applications (
  id TEXT PRIMARY KEY,
  application_code TEXT NOT NULL UNIQUE,
  rider_user_id TEXT NOT NULL REFERENCES rider_profiles(user_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'approved', 'rejected')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewer_notes TEXT
);

CREATE TABLE IF NOT EXISTS rider_documents (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES rider_profiles(user_id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('drivingLicence', 'vehicleRc', 'aadhaarCard', 'panCard', 'profilePhoto')),
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (rider_user_id, doc_type)
);

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES rider_profiles(user_id) ON DELETE CASCADE,
  vehicle_category TEXT NOT NULL CHECK (vehicle_category IN ('bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van')),
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  plate_number TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL,
  manufacture_year INTEGER NOT NULL CHECK (manufacture_year >= 2008 AND manufacture_year <= 2035),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  images_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rider_services (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES rider_profiles(user_id) ON DELETE CASCADE,
  service_key TEXT NOT NULL CHECK (service_key IN ('bike_taxi', 'ultra_pass_commutes', 'parcel_delivery', 'auto_cab_upgrades')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (rider_user_id, service_key)
);

-- 3. Places, Safe Places & Promo Codes
CREATE TABLE IF NOT EXISTS saved_places (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  address TEXT NOT NULL,
  place_type TEXT NOT NULL CHECK (place_type IN ('Home', 'Work', 'Other')),
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS safe_places (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('mall', 'coffee', 'petrol', 'police')),
  name TEXT NOT NULL,
  distance_label TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6)
);

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  discount_inr NUMERIC(10, 2) NOT NULL CHECK (discount_inr >= 0),
  vehicle_id TEXT CHECK (vehicle_id IS NULL OR vehicle_id IN ('bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van')),
  description TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ
);

-- 4. Dual Pass Catalog & Subscriptions
CREATE TABLE IF NOT EXISTS pass_plans (
  id TEXT PRIMARY KEY,
  pass_type TEXT NOT NULL CHECK (pass_type IN ('route', 'distance')),
  tier TEXT NOT NULL CHECK (tier IN ('daily', 'weekly', 'monthly')),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  badge_label TEXT NOT NULL,
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  vehicle_id TEXT NOT NULL CHECK (vehicle_id IN ('bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van')),
  price_inr NUMERIC(10, 2) NOT NULL CHECK (price_inr >= 0),
  max_rides INTEGER NOT NULL CHECK (max_rides > 0),
  is_multi_ride BOOLEAN NOT NULL DEFAULT TRUE,
  is_shared BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS route_passes (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES pass_plans(id),
  tier TEXT NOT NULL CHECK (tier IN ('daily', 'weekly', 'monthly')),
  vehicle_id TEXT NOT NULL CHECK (vehicle_id IN ('bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expiring_soon', 'expired', 'exhausted', 'cancelled')),
  source_label TEXT NOT NULL,
  destination_label TEXT NOT NULL,
  scheduled_time_label TEXT,
  commute_preference TEXT NOT NULL DEFAULT 'self' CHECK (commute_preference IN ('self', 'shared')),
  daily_ride_limit INTEGER NOT NULL DEFAULT 1 CHECK (daily_ride_limit IN (1, 2)),
  rides_remaining INTEGER NOT NULL CHECK (rides_remaining >= 0),
  total_rides INTEGER NOT NULL CHECK (total_rides > 0),
  assigned_rider_id TEXT REFERENCES rider_profiles(user_id),
  valid_until_iso TEXT NOT NULL,
  savings_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  price_paid_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS distance_passes (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('daily', 'weekly', 'monthly')),
  vehicle_id TEXT NOT NULL CHECK (vehicle_id IN ('bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van')),
  total_km NUMERIC(10, 2) NOT NULL CHECK (total_km >= 1 AND total_km <= 200),
  used_km NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (used_km >= 0),
  remaining_km NUMERIC(10, 2) NOT NULL CHECK (remaining_km >= 0),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXHAUSTED', 'EXPIRED', 'INACTIVE')),
  purchased_at_iso TEXT NOT NULL,
  expires_at_iso TEXT NOT NULL,
  price_paid_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (used_km + remaining_km = total_km)
);

-- 5. Rides / Trips & Daily Route Pass Instances
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rider_id TEXT REFERENCES rider_profiles(user_id),
  vehicle_id TEXT NOT NULL CHECK (vehicle_id IN ('bike', 'bike_lite', 'auto', 'car', 'maxi_cab', 'travels_van')),
  booking_type TEXT NOT NULL DEFAULT 'standard' CHECK (booking_type IN ('standard', 'route_pass', 'distance_pass')),
  booking_for TEXT NOT NULL DEFAULT 'self' CHECK (booking_for IN ('self', 'someone_else')),
  pickup_address TEXT NOT NULL,
  pickup_lat NUMERIC(9, 6),
  pickup_lng NUMERIC(9, 6),
  drop_address TEXT NOT NULL,
  drop_lat NUMERIC(9, 6),
  drop_lng NUMERIC(9, 6),
  status TEXT NOT NULL DEFAULT 'searching' CHECK (status IN ('searching', 'upcoming', 'accepted', 'in_progress', 'completed', 'cancelled')),
  payment_method_type TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method_type IN ('cash', 'wallet', 'card', 'upi')),
  quoted_fare_inr NUMERIC(10, 2) NOT NULL CHECK (quoted_fare_inr >= 0),
  final_fare_inr NUMERIC(10, 2) NOT NULL CHECK (final_fare_inr >= 0),
  promo_code TEXT REFERENCES promo_codes(code),
  discount_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  route_distance_km NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
  actual_distance_km NUMERIC(10, 2),
  pass_id TEXT,
  pass_coverage_status TEXT NOT NULL DEFAULT 'none' CHECK (pass_coverage_status IN ('none', 'covered_by_pass', 'partially_covered')),
  covered_distance_km NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deducted_distance_km NUMERIC(10, 2) NOT NULL DEFAULT 0,
  uncovered_fare_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  scheduled_date_iso TEXT,
  scheduled_time_label TEXT,
  journey_slot TEXT CHECK (journey_slot IS NULL OR journey_slot IN ('morning', 'evening', 'single')),
  cancel_reason TEXT,
  customer_rating INTEGER CHECK (customer_rating IS NULL OR (customer_rating >= 1 AND customer_rating <= 5)),
  customer_feedback TEXT,
  captain_name_snapshot TEXT,
  captain_phone_snapshot TEXT,
  captain_rating_snapshot NUMERIC(3, 2),
  vehicle_plate_snapshot TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_stops (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  stop_order INTEGER NOT NULL CHECK (stop_order IN (1, 2)),
  address TEXT NOT NULL,
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  UNIQUE (trip_id, stop_order)
);

CREATE TABLE IF NOT EXISTS route_pass_daily_rides (
  id TEXT PRIMARY KEY,
  pass_id TEXT NOT NULL REFERENCES route_passes(id) ON DELETE CASCADE,
  scheduled_date_iso TEXT NOT NULL,
  scheduled_time_label TEXT NOT NULL,
  journey_slot TEXT NOT NULL CHECK (journey_slot IN ('morning', 'evening', 'single')),
  assigned_rider_id TEXT REFERENCES rider_profiles(user_id),
  trip_id TEXT REFERENCES trips(id),
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'in_progress', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pass_id, scheduled_date_iso, journey_slot)
);

-- 6. Ride OTP Security & Reassignment Audits
CREATE TABLE IF NOT EXISTS ride_otps (
  id TEXT PRIMARY KEY,
  ride_id TEXT NOT NULL,
  booking_type TEXT NOT NULL CHECK (booking_type IN ('standard', 'route_pass', 'distance_pass')),
  pass_id TEXT,
  scheduled_date_iso TEXT NOT NULL DEFAULT '',
  journey_slot TEXT NOT NULL DEFAULT '',
  assigned_rider_id TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'verified', 'expired', 'locked', 'invalidated')),
  attempts_used INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_assignment_history (
  id TEXT PRIMARY KEY,
  ride_id TEXT NOT NULL,
  pass_id TEXT,
  from_rider_id TEXT NOT NULL,
  to_rider_id TEXT,
  mode TEXT NOT NULL CHECK (mode IN ('colleague', 'dispatcher')),
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('assigned', 'reassignment_requested', 'reassignment_in_progress', 'reassigned', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_schedule_changes (
  id TEXT PRIMARY KEY,
  pass_id TEXT NOT NULL REFERENCES route_passes(id) ON DELETE CASCADE,
  ride_id TEXT NOT NULL,
  change_type TEXT NOT NULL CHECK (change_type IN ('rescheduled', 'cancelled')),
  previous_schedule_label TEXT NOT NULL,
  updated_schedule_label TEXT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Distance Pass Idempotent Deduction Ledger
CREATE TABLE IF NOT EXISTS distance_pass_deductions (
  id TEXT PRIMARY KEY,
  distance_pass_id TEXT NOT NULL REFERENCES distance_passes(id) ON DELETE CASCADE,
  trip_id TEXT NOT NULL UNIQUE REFERENCES trips(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  deducted_km NUMERIC(10, 2) NOT NULL CHECK (deducted_km >= 0),
  remaining_before_km NUMERIC(10, 2) NOT NULL,
  remaining_after_km NUMERIC(10, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Wallets, Payment Methods, Captain Earnings & Payouts
CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method_type TEXT NOT NULL CHECK (method_type IN ('cash', 'wallet', 'card', 'upi')),
  label TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_scope TEXT NOT NULL CHECK (account_scope IN ('customer', 'captain')),
  balance_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (balance_inr >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, account_scope)
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  wallet_id TEXT NOT NULL REFERENCES wallet_accounts(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('credit', 'debit')),
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('topup', 'ride', 'pass', 'earning', 'payout', 'access_fee', 'refund', 'general')),
  title TEXT NOT NULL,
  amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr >= 0),
  reference_id TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rider_orders_ledger (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES rider_profiles(user_id) ON DELETE CASCADE,
  trip_id TEXT NOT NULL UNIQUE REFERENCES trips(id) ON DELETE CASCADE,
  base_fare_inr NUMERIC(10, 2) NOT NULL,
  bonus_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  platform_fee_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  net_earning_inr NUMERIC(10, 2) NOT NULL,
  access_pass_applied BOOLEAN NOT NULL DEFAULT FALSE,
  settled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rider_access_passes (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES rider_profiles(user_id) ON DELETE CASCADE,
  fee_paid_inr NUMERIC(10, 2) NOT NULL DEFAULT 29,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS rider_withdrawals (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES rider_profiles(user_id) ON DELETE CASCADE,
  wallet_id TEXT NOT NULL REFERENCES wallet_accounts(id) ON DELETE CASCADE,
  amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr >= 100),
  payout_method TEXT NOT NULL CHECK (payout_method IN ('upi', 'bank')),
  destination_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('pending', 'processed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Safety, Notifications & Support
CREATE TABLE IF NOT EXISTS trusted_contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  relationship TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emergency_sos_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trip_id TEXT REFERENCES trips(id),
  location_label TEXT NOT NULL,
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  status TEXT NOT NULL DEFAULT 'dispatched' CHECK (status IN ('dispatched', 'acknowledged', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_share_links (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  share_token TEXT NOT NULL UNIQUE,
  shared_with_contact_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_scope TEXT NOT NULL DEFAULT 'customer' CHECK (role_scope IN ('customer', 'captain')),
  category TEXT NOT NULL CHECK (category IN ('ride', 'promo', 'safety', 'wallet', 'pass', 'system')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_scope TEXT NOT NULL DEFAULT 'customer' CHECK (role_scope IN ('customer', 'captain')),
  trip_id TEXT REFERENCES trips(id),
  topic TEXT NOT NULL,
  description TEXT NOT NULL,
  attachment_url TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_chat_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'bot', 'agent')),
  text TEXT NOT NULL,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trips_customer ON trips(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trips_rider ON trips(rider_id, status);
CREATE INDEX IF NOT EXISTS idx_route_passes_customer ON route_passes(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_distance_passes_customer ON distance_passes(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_ride_otps_lookup ON ride_otps(ride_id, booking_type, scheduled_date_iso, journey_slot, assigned_rider_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet ON wallet_transactions(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, role_scope, created_at DESC);
