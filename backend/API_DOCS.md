# Ultra Rapido Customer Backend — API Documentation

Base URL (default): `http://localhost:4000/api/v1`  
Compatibility aliases for [`src/services/backendContract.ts`](../src/services/backendContract.ts): `/rides/*` and `/passes/*` are also mounted at root `/`.

Authentication: Pass `Authorization: Bearer <accessToken>`.

### Customer & Captain Authentication
- `POST /api/v1/auth/register` accepts `fullName`, `phone`, `password` (at least 8 characters with a letter and a number for customers), and an optional `email`. Empty email is stored as `NULL`.
- When customer signup includes an email, the API creates a short-lived signup session and dispatches an email OTP. When signup omits email, customer signup completes immediately and issues JWT tokens.
- `POST /api/v1/auth/login` supports both Email/Phone + Password (`{ "identifier", "password", "role" }`) and passwordless Phone OTP login (`{ "phone", "role" }` without `password`, paired with `POST /api/v1/auth/otp/verify` `purpose: "login"`).
- `POST /api/v1/auth/otp/send`, `/otp/resend`, `/otp/verify`, and `/otp/status` support both `channel: "sms" | "email"` across `purpose: "signup" | "login" | "reset"`.
- `POST /api/v1/auth/google`, `POST /api/v1/auth/apple`, `POST /api/v1/auth/oauth`, `POST /api/v1/auth/firebase/phone/verify`, and `POST /api/v1/auth/firebase/oauth` provide Google Sign-In, native iOS Sign in with Apple (`APPLE_CLIENT_IDS`), and Firebase Phone/OAuth authentication.
- `POST /api/v1/auth/password-reset/request` and `POST /api/v1/auth/password-reset/confirm` support both registered phone numbers and email addresses.

Production email OTP delivery requires SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `EMAIL_FROM`, and optionally both `SMTP_USER` and `SMTP_PASSWORD`). Development/test environments return `devOtpCode`; it is never returned in production.

## Endpoints
- `GET /health` — Server and PostgreSQL health check
- **Auth (`/api/v1/auth`)**: `POST /register`, `POST /login`, `POST /google`, `POST /apple`, `POST /oauth`, `POST /firebase/phone/verify`, `POST /firebase/oauth`, `POST /otp/send`, `POST /otp/resend`, `GET /otp/status`, `POST /otp/verify`, `POST /signup/email`, `POST /signup/verify-otp`, `POST /password-reset/request`, `POST /password-reset/confirm`, `POST /refresh`, `POST /logout`
- **Customer Profile & Preferences (`/api/v1/users`)**: `GET/PATCH /me`, `GET/PATCH /me/settings` (`safetyAlerts` locked `true`), `GET /me/notifications`, `PATCH /me/notifications/:id/read`, `POST /me/notifications/read-all`
- **Places (`/api/v1/places`)**: `GET /catalog`, `GET /safe-places`, `GET/POST/PATCH/DELETE /saved`
- **Customer Rides & OTP (`/api/v1/rides`)**: `POST /quotes`, `POST /book`, `GET /`, `GET /:rideId`, `GET /:rideId/otp`, `POST /:rideId/complete`, `POST /:rideId/cancel`, `PATCH /:rideId/drop`, `POST /:rideId/rate`
- **Route & Distance Passes (`/api/v1/passes`)**: `GET /catalog`, `GET /route/active`, `POST /route/purchase`, `GET /route/:passId/daily-rides`, `PATCH /route/:passId/schedule`, `GET /route/:passId/usage`, `GET /distance`, `POST /distance/purchase`, `POST /distance/evaluate-coverage`
- **Wallet & Payments (`/api/v1/wallet`)**: `GET /`, `POST /top-up`, `GET/POST /payment-methods`, `PATCH /payment-methods/:id/default`, `DELETE /payment-methods/:id`
- **Safety (`/api/v1/safety`)**: `GET/POST/DELETE /trusted-contacts`, `POST /sos`, `POST /share-ride`, `POST /confirm-safe-place`
- **Support (`/api/v1/support`)**: `GET /topics`, `GET/POST /tickets`, `GET /tickets/:id`, `GET/POST /chat/messages`
