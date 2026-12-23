# Ultra Rapido — Unified Backend (Customer + Captain/Driver + Finance + Admin)

A single production-ready **Node.js + Express.js + TypeScript + Prisma + PostgreSQL + Socket.IO** backend serving both the Customer and Captain (Driver) flows on one server (`PORT=4000`) and one single PostgreSQL database (`ultra_rapido`).

## Architecture Highlights

- **Single PostgreSQL Database (`ultra_rapido`)** managed with Prisma schema (`prisma/schema.prisma`) and SQL migrations (`prisma/migrations/0001_unified_init/migration.sql`).
- **Customer Portal APIs** mounted at `/api/v1/*`:
  - Auth (SMS OTP, Email OTP, Google OAuth, Apple Sign-In, Firebase Phone & OAuth, password reset, refresh/logout/sessions)
  - Users & mandatory-safety notification settings
  - Saved Places, Safe Zones & Promo code validation
  - Dynamic Ride Quotes (`pricing_configs`), Booking + Socket.IO live dispatch, AES-256-GCM encrypted Boarding OTP, Cancellation, Drop updates, Ratings
  - Route Pass & Distance Pass purchases, schedules, coverage quotes & atomic km deductions
  - Customer Wallet top-ups & payment methods
  - Trusted contacts, SOS emergency alerts, and Share Ride links
  - Support ticketing & automated chat
- **Driver / Captain APIs** mounted at `/api/driver/*`:
  - 3-step KYC registration (18+ DOB validation, optional password, dual SMS/Email OTP), OAuth/Firebase, session/device tracking
  - Profile, Avatar Photo upload, Digital Captain ID Card + QR payload
  - KYC Document upload (up to 10 MB JPG/PNG/WEBP/PDF) & re-upload
  - Vehicle CRUD, documents & service activation toggles
  - Go Online/Offline, Hub zone selection & online duration tracking
  - Nearby ride discovery, single active assignment lock, arrival, OTP boarding verification, GPS streaming, Decimal-safe fare engine, cancellation protection (`₹25`), trip history & receipts
  - Route & Distance Pass offer acceptance, rejection, history & colleague/dispatcher reassignment (with old OTP invalidation)
  - Earnings (daily/weekly/monthly/lifetime), Wallet & immutable double-entry `financial_ledger`, Payout accounts & idempotent payouts (`min ₹100`), ₹29 Access Pass activation
  - Notifications & Captain support tickets
- **Admin Operations APIs** mounted at `/api/admin/*`:
  - Driver KYC, document & vehicle verification
  - Payout settlement / failure reversal
  - Commercial `pricing_configs` updates
- **Swagger UI** at `/api-docs` and `/api-docs.json`
- **Real-time Socket.IO** on the same HTTP server (`ride:*`, `driver:*`, `pass:*`, `wallet:*` events)

## Quick Setup (Single Database)

1. Copy env and set your PostgreSQL URL (`ultra_rapido`):
   ```bash
   cd backend
   cp .env.example .env
   ```
2. Install packages, generate Prisma Client, run migrations, and seed:
   ```bash
   npm install
   npm run db:setup
   ```
3. Run tests (uses in-process real PostgreSQL via `@electric-sql/pglite` — no external DB needed during CI):
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```
4. Start development or production server:
   ```bash
   npm run dev
   # or
   npm start
   ```
