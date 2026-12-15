# Ultra Rapido Driver / Captain Backend — API Documentation

Base URL (default): `http://localhost:4000/api/v1`  
Compatibility alias for `RiderContext` (`src/services/backendContract.ts`): `/rides/*` is also mounted at root `/`.

Authentication: Pass `Authorization: Bearer <accessToken>` with role `'captain'`.

## Endpoints
- `GET /health` — Server and PostgreSQL health check
- **Captain Auth (`/api/v1/auth`)**: `POST /login` (`role: "captain"`), `POST /oauth`, `POST /otp/send`, `POST /otp/verify`, `POST /password-reset/request`, `POST /password-reset/confirm`, `POST /refresh`, `POST /logout`
- **KYC Onboarding (`/api/v1/rider/onboarding`)**:
  - `POST /applications` (age ≥ 18 check, generates `APP-...` & `RP-CAP-...`)
  - `POST /documents` (`multipart/form-data`, ≤ 10 MB, 5 KYC doc types)
  - `POST /vehicle` (`multipart/form-data` photos `frontView`/`sideView`/`rearView`, year ≥ 2008)
  - `GET /status/:applicationId`
- **Dispatch & Availability (`/api/v1/rider`)**:
  - `GET /dashboard` / `PATCH /availability` (`isOnline`, `currentHubId`)
  - `POST /requests/:rideId/accept` (atomic lock prevents double-accept) / `POST /requests/:rideId/decline`
  - `POST /rides/:rideId/complete` / `POST /rides/:rideId/cancel`
- **Ride OTP & Completion (`/api/v1/rides`)**:
  - `POST /rides/:rideId/verify-otp` (`200` started | `403` wrong rider | `409` cancelled/started | `410` expired | `422` incorrect | `429` locked)
  - `POST /rides/:rideId/complete` / `POST /rides/:rideId/cancel`
- **Route Pass Handover (`/api/v1/rider/passes`)**:
  - `GET /` (assigned passes, daily pass rides, eligible colleague captains)
  - `POST /reassignment` (`colleague` | `dispatcher` handover; invalidates old rider OTP & issues new rider OTP)
- **Earnings, Wallet, Profile & Support (`/api/v1/rider`)**:
  - `GET /earnings?period=` / `GET /orders` / `GET /rate-card`
  - `POST /access-pass/activate` (₹29 daily ₹0-commission Access Pass)
  - `POST /wallet/withdraw` (min ₹100)
  - `GET /profile` / `PATCH /profile` / `GET /id-card` / `PATCH /services` / `PATCH /settings`
  - `GET /notifications` / `PATCH /notifications/:id/read`
  - `GET /tickets` / `POST /tickets` (`multipart/form-data` optional `attachment`)
