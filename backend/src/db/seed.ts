import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PASS_PLANS_SEED } from '../config/catalog.js';
import { closeDatabasePool, getPool, type Queryable } from '../config/db.js';
import { hashPassword } from '../utils/crypto.js';
import { runMigrations } from './migrate.js';

const __filename = fileURLToPath(import.meta.url);

export async function seedDatabase(db: Queryable = getPool()): Promise<void> {
  // 1. Pass plans catalog
  for (const plan of PASS_PLANS_SEED) {
    await db.query(
      `INSERT INTO pass_plans (
        id, pass_type, tier, title, subtitle, badge_label, duration_days, vehicle_id, price_inr, max_rides, is_multi_ride, is_shared
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO NOTHING`,
      [
        plan.id,
        plan.passType,
        plan.tier,
        plan.title,
        plan.subtitle,
        plan.badgeLabel,
        plan.durationDays,
        plan.vehicleId,
        plan.priceInr,
        plan.maxRides,
        plan.isMultiRide,
        plan.isShared,
      ]
    );
  }

  // 2. Promo codes
  const promos = [
    { code: 'FREERIDE', discountInr: 20, vehicleId: null, description: 'Flat ₹20 off on your next ride' },
    { code: 'BIKE50', discountInr: 50, vehicleId: 'bike', description: 'Up to ₹50 off on Bike rides' },
    { code: 'AUTO50', discountInr: 50, vehicleId: 'auto', description: 'Flat ₹50 off on Auto rides' },
    { code: 'CAR50', discountInr: 50, vehicleId: 'car', description: 'Flat ₹50 off on Car rides' },
  ];
  for (const promo of promos) {
    await db.query(
      `INSERT INTO promo_codes (code, discount_inr, vehicle_id, description, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (code) DO NOTHING`,
      [promo.code, promo.discountInr, promo.vehicleId, promo.description]
    );
  }

  // 3. Safe places
  const safePlaces = [
    {
      id: 'sp-1',
      category: 'police',
      name: 'Srikakulam I Town Police Station',
      distanceLabel: '450 m away',
      address: 'GT Road, Near Seven Road Junction, Srikakulam',
    },
    {
      id: 'sp-2',
      category: 'petrol',
      name: 'IndianOil 24x7 Fuel Station',
      distanceLabel: '620 m away',
      address: 'Day & Night Junction, Collectorate Rd, Srikakulam',
    },
    {
      id: 'sp-3',
      category: 'coffee',
      name: 'Coffee Corner & 24h Plaza',
      distanceLabel: '800 m away',
      address: 'Main Road, RTC Complex Opposite, Srikakulam',
    },
    {
      id: 'sp-4',
      category: 'mall',
      name: 'Central City Plaza',
      distanceLabel: '1.1 km away',
      address: 'Station Road, Srikakulam',
    },
  ];
  for (const sp of safePlaces) {
    await db.query(
      `INSERT INTO safe_places (id, category, name, distance_label, address)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [sp.id, sp.category, sp.name, sp.distanceLabel, sp.address]
    );
  }

  // 4. Demo Customer + Demo Captains (matching frontend INITIAL_CUSTOMER_USER & RIDER_CAPTAINS)
  const demoPasswordHash = await hashPassword('rapido123');

  const demoUsers = [
    {
      id: 'usr-101',
      fullName: 'Raju',
      email: 'raju@ultrarapido.in',
      phone: '1234567890',
      roleDefault: 'customer',
    },
    {
      id: 'cap-1',
      fullName: 'Vikram Singh',
      email: 'vikram@ultrarapido.in',
      phone: '9876500001',
      roleDefault: 'captain',
    },
    {
      id: 'col-1',
      fullName: 'Ramesh Yadav',
      email: 'ramesh@ultrarapido.in',
      phone: '9876500002',
      roleDefault: 'captain',
    },
    {
      id: 'col-2',
      fullName: 'Suresh Babu',
      email: 'suresh@ultrarapido.in',
      phone: '9876500003',
      roleDefault: 'captain',
    },
  ];

  for (const u of demoUsers) {
    await db.query(
      `INSERT INTO users (id, full_name, email, phone, password_hash, role_default, is_phone_verified, is_email_verified)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [u.id, u.fullName, u.email, u.phone, demoPasswordHash, u.roleDefault]
    );

    await db.query(
      `INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [u.id]
    );
  }

  // Customer wallet, payment methods, saved places, trusted contacts
  await db.query(
    `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
     VALUES ('wal-cust-101', 'usr-101', 'customer', 1250.00)
     ON CONFLICT (user_id, account_scope) DO NOTHING`
  );

  const paymentMethods = [
    { id: 'pm-cash', type: 'cash', label: 'Cash', subtitle: 'Pay directly to captain after ride', isDefault: true },
    { id: 'pm-wallet', type: 'wallet', label: 'Ultra Wallet', subtitle: 'Balance: ₹1,250.00', isDefault: false },
    { id: 'pm-card', type: 'card', label: 'HDFC Bank Debit', subtitle: '**** 4242', isDefault: false },
    { id: 'pm-upi', type: 'upi', label: 'Google Pay UPI', subtitle: 'user@okicici', isDefault: false },
  ];
  for (const pm of paymentMethods) {
    await db.query(
      `INSERT INTO payment_methods (id, user_id, method_type, label, subtitle, is_default)
       VALUES ($1, 'usr-101', $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [pm.id, pm.type, pm.label, pm.subtitle, pm.isDefault]
    );
  }

  const savedPlaces = [
    {
      id: 'sav-home',
      title: 'Home',
      address: '13-16-22/1, Desella St, Radhakrishna Nagar, Aphb Colony, Srikakulam',
      placeType: 'Home',
      isFavorite: true,
    },
    {
      id: 'sav-work',
      title: 'Office',
      address: 'Tech Park Rd, Collectorate Junction, Srikakulam, AP',
      placeType: 'Work',
      isFavorite: true,
    },
  ];
  for (const place of savedPlaces) {
    await db.query(
      `INSERT INTO saved_places (id, user_id, title, address, place_type, is_favorite)
       VALUES ($1, 'usr-101', $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [place.id, place.title, place.address, place.placeType, place.isFavorite]
    );
  }

  const contacts = [
    { id: 'tc-1', name: 'Mom', phone: '+91 98765 43210', relationship: 'Family' },
    { id: 'tc-2', name: 'Rahul', phone: '+91 91234 56789', relationship: 'Friend' },
  ];
  for (const tc of contacts) {
    await db.query(
      `INSERT INTO trusted_contacts (id, user_id, name, phone, relationship)
       VALUES ($1, 'usr-101', $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [tc.id, tc.name, tc.phone, tc.relationship]
    );
  }

  // Captain profiles + vehicles + wallets
  const captains = [
    {
      userId: 'cap-1',
      captainCode: 'RP-CAP-8942',
      referralCode: 'VIKRAM8942',
      vehicleId: 'veh-cap-1',
      category: 'bike',
      make: 'Honda',
      model: 'Shine 125',
      plate: 'AP 30 AB 4821',
      color: 'Matte Black',
      year: 2023,
    },
    {
      userId: 'col-1',
      captainCode: 'RP-CAP-3319',
      referralCode: 'RAMESH3319',
      vehicleId: 'veh-col-1',
      category: 'bike',
      make: 'Honda',
      model: 'Activa 6G',
      plate: 'TS 09 CD 3319',
      color: 'Pearl White',
      year: 2022,
    },
    {
      userId: 'col-2',
      captainCode: 'RP-CAP-7742',
      referralCode: 'SURESH7742',
      vehicleId: 'veh-col-2',
      category: 'bike',
      make: 'TVS',
      model: 'Jupiter',
      plate: 'TS 09 EF 7742',
      color: 'Titanium Grey',
      year: 2024,
    },
  ];

  for (const cap of captains) {
    await db.query(
      `INSERT INTO rider_profiles (user_id, captain_code, kyc_status, is_online, current_hub_id, referral_code)
       VALUES ($1, $2, 'approved', TRUE, 'hub-2', $3)
       ON CONFLICT (user_id) DO NOTHING`,
      [cap.userId, cap.captainCode, cap.referralCode]
    );
    await db.query(
      `INSERT INTO vehicles (id, rider_user_id, vehicle_category, make, model, plate_number, color, manufacture_year, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [cap.vehicleId, cap.userId, cap.category, cap.make, cap.model, cap.plate, cap.color, cap.year]
    );
    await db.query(
      `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
       VALUES ($1, $2, 'captain', 2450.00)
       ON CONFLICT (user_id, account_scope) DO NOTHING`,
      [`wal-${cap.userId}`, cap.userId]
    );
    for (const serviceKey of ['bike_taxi', 'ultra_pass_commutes', 'parcel_delivery', 'auto_cab_upgrades']) {
      await db.query(
        `INSERT INTO rider_services (id, rider_user_id, service_key, enabled)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (rider_user_id, service_key) DO NOTHING`,
        [`svc-${cap.userId}-${serviceKey}`, cap.userId, serviceKey]
      );
    }
  }

  // Initial active Route Pass matching frontend INITIAL_ACTIVE_PASSES ('act-pass-1')
  await db.query(
    `INSERT INTO route_passes (
      id, customer_id, plan_id, tier, vehicle_id, status, source_label, destination_label,
      scheduled_time_label, commute_preference, daily_ride_limit, rides_remaining, total_rides,
      assigned_rider_id, valid_until_iso, savings_inr, price_paid_inr
    ) VALUES (
      'act-pass-1', 'usr-101', 'pass-monthly-bike', 'monthly', 'bike', 'active',
      'A.P.H.B. Colony', 'RTC Complex / Collectorate', '09:00 AM', 'self', 2,
      32, 50, 'cap-1', '2026-12-30', 640, 899
    ) ON CONFLICT (id) DO NOTHING`
  );

  // Initial Distance Pass for usr-101
  await db.query(
    `INSERT INTO distance_passes (
      id, customer_id, plan_id, tier, vehicle_id, total_km, used_km, remaining_km,
      status, purchased_at_iso, expires_at_iso, price_paid_inr
    ) VALUES (
      'dp-seed-1', 'usr-101', 'dist-weekly-bike-25', 'weekly', 'bike',
      25, 5, 20, 'ACTIVE', '2026-12-10T09:00:00.000Z', '2026-12-30T23:59:59.999Z', 199
    ) ON CONFLICT (id) DO NOTHING`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runMigrations()
    .then(() => seedDatabase())
    .then(() => {
      console.log('Database seeded successfully.');
      return closeDatabasePool();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
