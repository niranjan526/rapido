# Ultra Rapido Customer Backend — API Documentation

Base URL (default): `http://localhost:4000/api/v1`  
Compatibility aliases for [`src/services/backendContract.ts`](../src/services/backendContract.ts): `/rides/*` and `/passes/*` are also mounted at root `/`.

Authentication: Pass `Authorization: Bearer <accessToken>`.

## Endpoints
- `GET /health` — Server and PostgreSQL health check
- **Auth (`/api/v1/auth`)**: `POST /register`, `POST /login` (enforces SMS & Email signup OTP verification), `POST /google`, `POST /apple`, `POST /oauth`, `POST /otp/send`, `POST /otp/resend`, `POST /otp/verify`, `POST /signup/verify-otp`, `POST /password-reset/request`, `POST /password-reset/confirm`, `POST /refresh`, `POST /logout`
- **Customer Profile & Preferences (`/api/v1/users`)**: `GET/PATCH /me`, `GET/PATCH /me/settings` (`safetyAlerts` locked `true`), `GET /me/notifications`, `PATCH /me/notifications/:id/read`, `POST /me/notifications/read-all`
- **Places (`/api/v1/places`)**: `GET /catalog`, `GET /safe-places`, `GET/POST/PATCH/DELETE /saved`
- **Customer Rides & OTP (`/api/v1/rides`)**: `POST /quotes`, `POST /book`, `GET /`, `GET /:rideId`, `GET /:rideId/otp`, `POST /:rideId/complete`, `POST /:rideId/cancel`, `PATCH /:rideId/drop`, `POST /:rideId/rate`
- **Route & Distance Passes (`/api/v1/passes`)**: `GET /catalog`, `GET /route/active`, `POST /route/purchase`, `GET /route/:passId/daily-rides`, `PATCH /route/:passId/schedule`, `GET /route/:passId/usage`, `GET /distance`, `POST /distance/purchase`, `POST /distance/evaluate-coverage`
- **Wallet & Payments (`/api/v1/wallet`)**: `GET /`, `POST /top-up`, `GET/POST /payment-methods`, `PATCH /payment-methods/:id/default`, `DELETE /payment-methods/:id`
- **Safety (`/api/v1/safety`)**: `GET/POST/DELETE /trusted-contacts`, `POST /sos`, `POST /share-ride`, `POST /confirm-safe-place`
- **Support (`/api/v1/support`)**: `GET /topics`, `GET/POST /tickets`, `GET /tickets/:id`, `GET/POST /chat/messages`
