# Ultra Rapido — Driver Backend Complete API Inventory (`v2.0.0`)

- **Interactive Swagger UI**: `http://localhost:4000/api-docs`
- **OpenAPI 3.0 Spec JSON**: `http://localhost:4000/api-docs.json`
- **Postman Collection**: [Postman_Collection.json](./docs/Postman_Collection.json)
- **Financial Formulas & Examples**: [FINANCIAL_FORMULAS.md](./docs/FINANCIAL_FORMULAS.md)
- **Frontend Integration Guide**: [FRONTEND_INTEGRATION.md](./docs/FRONTEND_INTEGRATION.md)

## Complete Endpoint Inventory

### Health & Docs
- `GET /health` — Server + PostgreSQL connectivity
- `GET /api-docs` / `GET /api-docs.json` — Swagger UI & OpenAPI spec

### Auth & Sessions (`/api/driver/auth`)
- `POST /register` — Register driver (password optional per 3-step UI) + issue dual SMS & Email signup OTPs
- `POST /send-otp` / `POST /resend-otp` / `POST /verify-otp` / `POST /signup/verify-otp` — Hashed SMS & Email OTP challenges w/ expiry & resend limits
- `POST /google` / `POST /apple` / `POST /oauth` — Google & Apple ID-token verification, OAuth Captain sign-up & sign-in
- `POST /login` — Identifier + password login returning JWT + refresh token (enforces signup SMS + Email OTP verification)
- `POST /refresh` — Refresh token rotation
- `POST /logout` / `POST /logout-all` — Revoke current or all device sessions
- `GET /sessions` / `DELETE /sessions/:sessionId` — Device session tracking
- `POST /forgot-password` / `POST /reset-password` / `POST /change-password`

### Profile, KYC Documents, Vehicles & Availability
- `GET/PUT/PATCH /api/driver/profile`, `POST /api/driver/profile/photo`
- `GET /api/driver/id-card`, `GET/PATCH /api/driver/settings`
- `GET /api/driver/onboarding/status`, `POST /api/driver/onboarding/submit`
- `GET/POST /api/driver/documents`, `PUT /api/driver/documents/:documentId` (≤10 MB)
- `GET/POST /api/driver/vehicles`, `PUT /api/driver/vehicles/:vehicleId`, `POST /api/driver/vehicles/:vehicleId/images`
- `PATCH /api/driver/services` — Toggle service categories (`locked` protected)
- `GET/PATCH /api/driver/availability` — `online`/`offline`/`busy`, hub cycling, GPS validation, online duration

### Rides, Live GPS & Pass Fulfillment
- `GET /api/driver/dashboard` — Stats, active ride, pass counts, eligible requests
- `GET /api/driver/rides/requests`, `GET /api/driver/rides`, `GET /api/driver/rides/:rideId`, `GET /api/driver/rides/:rideId/receipt`
- `POST /api/driver/rides/:rideId/accept` (blocks multiple active assignments), `/reject`, `/arrived`, `/verify-otp`, `/start`, `/complete`, `/cancel`
- `POST /api/driver/location`, `GET /api/driver/location/history`, `POST /api/driver/rides/:rideId/location`, `GET /api/driver/rides/:rideId/locations`
- **Socket.IO Events**: `driver:location_update` → `trip:driver_location`, `ride:arrived`, `ride:started`, `ride:completed`, `ride:cancelled`, `pass:reassigned`, `otp:invalidated`, `earning:credited`, `wallet:payout_requested`, `wallet:payout_updated`
- `GET /api/driver/passes`, `/available`, `/accepted`, `/history`, `/:passId`, `/:passId/usage`, `/eligible-colleagues`
- `POST /api/driver/passes/:passId/accept`, `/:passId/reject`, `/:passId/reassignment`

### Financial Calculation Engine, Wallet & Payouts
- `GET /api/driver/earnings`, `/earnings/daily`, `/earnings/weekly`, `/earnings/monthly`
- `GET /api/driver/orders` (searchable & paginated), `GET /api/driver/financial-summary`
- `GET /api/driver/wallet`, `GET /api/driver/wallet/transactions`, `POST /api/driver/wallet/payout-accounts`
- `POST /api/driver/payouts` (idempotent, min ₹100, pending until settlement), `GET /api/driver/payouts`, `GET /api/driver/passes/payments`
- `GET /api/driver/rate-card`, `POST /api/driver/rate-card/estimate`
- `GET /api/driver/incentives`, `POST /api/driver/incentives/access-pass/activate`

### Notifications, Ratings, Support & Admin Ops
- `GET /api/driver/notifications`, `PATCH /api/driver/notifications/:id/read`, `POST /api/driver/notifications/read-all`
- `GET /api/driver/ratings`
- `GET /api/driver/support/categories`, `GET/POST /api/driver/support/tickets`, `GET /api/driver/support/tickets/:ticketId`, `POST /api/driver/support/tickets/:ticketId/responses`
- `PATCH /api/admin/drivers/:driverId/verify`, `PATCH /api/admin/documents/:documentId/verify`, `PATCH /api/admin/vehicles/:vehicleId/verify`, `PUT /api/admin/pricing-configs/:vehicleCategory`, `POST /api/admin/payouts/:payoutId/process`, `POST /api/admin/drivers/:driverId/adjustments`
