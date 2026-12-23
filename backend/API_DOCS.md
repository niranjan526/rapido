# Ultra Rapido — Unified Backend API Documentation

Single Base Server: `http://localhost:4000`
Database: Single unified PostgreSQL database (`ultra_rapido`) managed via Prisma (`prisma/schema.prisma`)
Swagger Interactive Docs: `http://localhost:4000/api-docs` (`GET /api-docs.json`)
Health Probe: `GET /health` -> `{ status: "ok", db: "connected", database: "connected", databaseName: "ultra_rapido" }`

---

## 1. Customer APIs (`/api/v1/*`)

Compatibility root aliases (`/rides/*`, `/passes/*`, `/places/*`) are also mounted at root `/`.

- **Authentication (`/api/v1/auth`)**:
  - `POST /register` — Phone-only or Email + Phone signup with SMS/Email OTP
  - `POST /login` — Password login or passwordless Phone OTP login (`otpRequired: true`)
  - `POST /otp/send`, `POST /otp/resend`, `GET /otp/status`, `POST /otp/verify` — Supports dev-local OTPs, SMTP email, and Twilio Verify
  - `POST /signup/verify-otp`, `POST /signup/email`
  - `POST /google`, `POST /apple`, `POST /oauth`, `POST /firebase/phone/verify`, `POST /firebase/oauth`
  - `POST /password-reset/request`, `POST /password-reset/confirm`, `POST /change-password`
  - `POST /refresh`, `POST /logout`, `POST /logout-all`, `GET /sessions`, `DELETE /sessions/:sessionId`
- **Customer Profile & Preferences (`/api/v1/users`)**:
  - `GET /languages`, `GET /me`, `PATCH /me` (re-triggers phone verification flag when phone changes)
  - `GET /me/settings`, `PATCH /me/settings` (`safetyAlerts` enforced `true`)
  - `GET /me/notifications`, `PATCH /me/notifications/:id/read`, `POST /me/notifications/read-all`
- **Places & Promos (`/api/v1/places`)**:
  - `GET /catalog`, `GET /safe`, `GET /safe-places`
  - `GET /saved`, `POST /saved`, `PATCH /saved/:placeId`, `DELETE /saved/:placeId`
  - `POST /promos/validate`
- **Rides & Boarding OTP (`/api/v1/rides`)**:
  - `POST /quotes` — Server-computed vehicle fares using `pricing_configs` + promos + Distance Pass eligibility
  - `POST /book` — Creates shared `rides` row, AES-256-GCM encrypted boarding OTP, and emits `ride:new_request` via Socket.IO
  - `GET /`, `GET /:rideId`, `GET /:rideId/otp`
  - `POST /:rideId/complete` — Idempotent completion with atomic Distance Pass deduction & Customer wallet debit
  - `POST /:rideId/cancel` — Cancels without Distance Pass deduction and invalidates pending boarding OTPs
  - `PATCH /:rideId/drop`, `POST /:rideId/rate`
- **Route & Distance Passes (`/api/v1/passes`)**:
  - `GET /plans`, `GET /catalog`, `GET /overview`
  - `GET /route`, `GET /route/active`, `POST /route/purchase`, `GET /route/:passId/schedule`, `GET /route/:passId/daily-rides`, `GET /route/:passId/usage`, `POST /route/:passId/book-daily`, `PATCH /route/:passId/schedule`, `POST /route/:passId/cancel-daily`, `POST /route/:passId/renew`
  - `GET /distance`, `POST /distance/purchase`, `POST /distance/quote-coverage`, `POST /distance/evaluate-coverage`
- **Customer Wallet (`/api/v1/wallet`)**:
  - `GET /`, `POST /top-up` (`/topup`), `GET /transactions`, `GET/POST/DELETE /payment-methods`, `PATCH /payment-methods/:id/default`
- **Safety (`/api/v1/safety`)**:
  - `GET/POST/DELETE /trusted-contacts` (`/contacts`), `POST /sos`, `POST /sos/:alertId/resolve`, `POST /share-ride`, `GET /share/:shareToken`, `POST /confirm-safe-place`
- **Customer Support (`/api/v1/support`)**:
  - `GET /topics`, `GET/POST /tickets`, `GET /tickets/:ticketId`, `GET/POST /chat/messages` (`/chat`)

---

## 2. Driver / Captain APIs (`/api/driver/*`)

- **Authentication (`/api/driver/auth`)**:
  - `POST /register` (18+ DOB check, optional password, dual SMS + Email OTPs)
  - `POST /send-otp`, `POST /resend-otp`, `POST /verify-otp`, `POST /signup/verify-otp`
  - `POST /firebase/phone/verify`, `POST /firebase/oauth`, `POST /google`, `POST /apple`, `POST /oauth`
  - `POST /login`, `POST /refresh`, `POST /forgot-password`, `POST /reset-password`
  - `POST /logout`, `POST /logout-all`, `GET /sessions`, `DELETE /sessions/:sessionId`, `POST /change-password`
- **Profile, ID Card & Settings (`/api/driver`)**:
  - `GET /profile`, `PUT /profile`, `PATCH /profile`, `POST /profile/photo`, `GET /id-card`, `GET/PATCH /settings`
- **KYC Documents (`/api/driver/documents`)**:
  - `GET /`, `POST /` (up to 10 MB JPG/PNG/WEBP/PDF), `POST /:documentId/reupload`, `DELETE /:documentId`
- **Vehicles & Services (`/api/driver`)**:
  - `GET/POST /vehicles`, `PUT/PATCH /vehicles/:vehicleId`, `POST /vehicles/:vehicleId/documents`, `GET/PATCH /services`
- **Availability (`/api/driver/availability`)**:
  - `GET /`, `PATCH /` (`isOnline`, `availabilityStatus`, `activeZoneId`, GPS coordinates)
- **Trips, Dispatch & Location (`/api/driver`)**:
  - `GET /dashboard`, `GET /rides/requests`, `GET /rides`, `GET /rides/:rideId`, `GET /rides/:rideId/receipt`
  - `POST /rides/:rideId/accept`, `/reject`, `/arrived`, `/verify-otp`, `/start`, `/complete`, `/cancel`
  - `POST /rides/:rideId/location`, `GET /rides/:rideId/locations`, `POST /location`, `GET /location/history`, `GET /ratings`
- **Driver Pass Fulfillment (`/api/driver/passes`)**:
  - `GET /`, `/available`, `/accepted`, `/history`, `/eligible-colleagues`, `/:passId`, `/:passId/usage`
  - `POST /:passId/accept`, `/:passId/reject`, `/:passId/reassignment`
- **Financial Engine, Earnings, Wallet & Payouts (`/api/driver`)**:
  - `GET /earnings`, `/earnings/daily`, `/earnings/weekly`, `/earnings/monthly`
  - `GET /wallet`, `/wallet/transactions`, `GET/POST/DELETE /wallet/payout-accounts` (`/payout-accounts`)
  - `GET/POST /payouts` (min ₹100, idempotent), `GET /passes/payments`, `GET /financial-summary`, `GET /rate-card`
  - `POST /incentives/access-pass/activate`
- **Notifications & Support (`/api/driver`)**:
  - `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`
  - `GET /support/topics`, `GET/POST /support/tickets`, `GET /support/tickets/:ticketId`, `POST /support/tickets/:ticketId/responses`

---

## 3. Admin Operations (`/api/admin/*`)

Requires `role: "admin"` Bearer JWT:
- `GET /drivers`, `PATCH /drivers/:driverId/verify`
- `PATCH /documents/:docId/verify`, `PATCH /vehicles/:vehicleId/verify`
- `GET /payouts`, `POST /payouts/:payoutId/process` (`complete` | `fail` | `reject`)
- `GET /pricing-configs`, `PUT /pricing-configs/:vehicleCategory`
