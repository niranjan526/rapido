# Ultra Rapido Customer Backend — API Documentation

Base URL (default): `http://localhost:4000/api/v1`  
Compatibility aliases for [`src/services/backendContract.ts`](../src/services/backendContract.ts): `/rides/*` and `/passes/*` are also mounted at root `/`.

Authentication: Pass `Authorization: Bearer <accessToken>`.

### Customer authentication
- `POST /api/v1/auth/register` accepts `fullName`, `phone`, `password`, and an optional `email`. Passwords must be at least 8 characters and contain a letter and a number. Empty email is stored as `NULL`.
- When signup includes an email, the API immediately creates a short-lived signup session and sends an email OTP. Only successful email verification completes signup and returns access/refresh tokens. OTPs are hashed, expire, are bound to the signup user, and enforce resend cooldown/attempt limits.
- When signup omits email, no OTP is sent; signup completes immediately and returns access/refresh tokens. Phone-only customers authenticate with phone and password.
- `POST /api/v1/auth/otp/verify` with `purpose: "signup"` verifies the email challenge. No SMS challenge is sent during customer signup.
- `POST /api/v1/auth/login` requires `{ "identifier": "<registered phone or email>", "password": "<password>", "role": "customer" }`. It accepts a customer phone or verified email and returns an access/refresh token pair. Login never requests or sends an OTP; email-based login is rejected until the email is verified.
- OTP endpoints remain available for signup verification and password reset. The customer password-login route rejects requests without a password.

Production email OTP delivery requires SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `EMAIL_FROM`, and optionally both `SMTP_USER` and `SMTP_PASSWORD`). Development/test environments can use the returned development OTP; it is never returned in production.

## Endpoints
- `GET /health` — Server and PostgreSQL health check
- **Auth (`/api/v1/auth`)**: `POST /register`, `POST /login` (customer phone/email + password; captain password login), `POST /google`, `POST /apple`, `POST /oauth`, `POST /otp/send`, `POST /otp/resend`, `POST /otp/verify`, `POST /signup/email`, `POST /signup/verify-otp`, `POST /password-reset/request`, `POST /password-reset/confirm`, `POST /refresh`, `POST /logout`
- **Customer Profile & Preferences (`/api/v1/users`)**: `GET/PATCH /me`, `GET/PATCH /me/settings` (`safetyAlerts` locked `true`), `GET /me/notifications`, `PATCH /me/notifications/:id/read`, `POST /me/notifications/read-all`
- **Places (`/api/v1/places`)**: `GET /catalog`, `GET /safe-places`, `GET/POST/PATCH/DELETE /saved`
- **Customer Rides & OTP (`/api/v1/rides`)**: `POST /quotes`, `POST /book`, `GET /`, `GET /:rideId`, `GET /:rideId/otp`, `POST /:rideId/complete`, `POST /:rideId/cancel`, `PATCH /:rideId/drop`, `POST /:rideId/rate`
- **Route & Distance Passes (`/api/v1/passes`)**: `GET /catalog`, `GET /route/active`, `POST /route/purchase`, `GET /route/:passId/daily-rides`, `PATCH /route/:passId/schedule`, `GET /route/:passId/usage`, `GET /distance`, `POST /distance/purchase`, `POST /distance/evaluate-coverage`
- **Wallet & Payments (`/api/v1/wallet`)**: `GET /`, `POST /top-up`, `GET/POST /payment-methods`, `PATCH /payment-methods/:id/default`, `DELETE /payment-methods/:id`
- **Safety (`/api/v1/safety`)**: `GET/POST/DELETE /trusted-contacts`, `POST /sos`, `POST /share-ride`, `POST /confirm-safe-place`
- **Support (`/api/v1/support`)**: `GET /topics`, `GET/POST /tickets`, `GET /tickets/:id`, `GET/POST /chat/messages`
