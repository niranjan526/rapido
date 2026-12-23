# Frontend Integration Guide (React Native + Expo + TypeScript)

This guide explains how to connect the untouched Expo frontend (`src/`) to the production Driver Backend (`backend/`) via REST and Socket.IO.

---

## 1. Environment Configuration

Set your Expo public API and Socket base URLs in `.env` at the Expo root:

```env
EXPO_PUBLIC_API_BASE_URL=http://<YOUR_LOCAL_IP>:4000/api/driver
EXPO_PUBLIC_SOCKET_URL=http://<YOUR_LOCAL_IP>:4000
```

---

## 2. Typed Driver API Interfaces

```ts
export interface DriverAuthTokens {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

export interface DriverProfileResponse {
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  avatarUrl: string | null;
  captainId: string;
  applicationId: string;
  accountStatus: 'pending_verification' | 'active' | 'suspended' | 'rejected';
  availabilityStatus: 'offline' | 'online' | 'busy';
  rating: number;
  ordersCount: number;
  profileCompletionPct: number;
  walletBalanceInr: number;
}

export interface DriverPassItem {
  id: string;
  passType: 'route' | 'distance';
  tier: 'daily' | 'weekly' | 'monthly';
  vehicleCategory: string;
  title: string;
  status: 'active' | 'expiring_soon' | 'expired' | 'exhausted' | 'cancelled';
  validity: 'active' | 'expiring_soon' | 'expired' | 'exhausted' | 'invalid' | 'unverified';
  validUntilIso: string;
  distanceDetails: { entitledKm: number; consumedKm: number; remainingKm: number } | null;
  routeDetails: {
    originLabel: string;
    destinationLabel: string;
    totalRides: number;
    remainingRides: number;
    scheduledTimeLabel: string | null;
  } | null;
  driverAssignment: { id: string; assignmentStatus: string; acceptedAtIso: string | null } | null;
}

export interface PayoutRequestResponse {
  duplicatePrevented: boolean;
  payoutRequest: {
    id: string;
    amountInr: number;
    destinationLabel: string;
    status: 'pending' | 'approved' | 'completed' | 'failed' | 'rejected';
    requestedAt: string;
  };
}
```

---

## 3. Authenticated HTTP Client with Automatic Refresh Token Rotation

```ts
let accessToken: string | null = null;
let refreshToken: string | null = null;

export async function driverFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/driver';
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (res.status === 401 && refreshToken) {
    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (refreshRes.ok) {
      const next = (await refreshRes.json()) as { accessToken: string; refreshToken: string };
      accessToken = next.accessToken;
      refreshToken = next.refreshToken;
      return driverFetch<T>(path, init);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
    throw new Error(err.message);
  }
  return (await res.json()) as T;
}
```

---

## 4. Real-Time Socket.IO Integration

```ts
import { io } from 'socket.io-client';

export function connectDriverSocket(jwtAccessToken: string) {
  const socket = io(process.env.EXPO_PUBLIC_SOCKET_URL ?? 'http://localhost:4000', {
    auth: { token: jwtAccessToken },
    transports: ['websocket'],
  });

  socket.on('ride:request_new', (ride) => {
    // Update RiderDashboard incomingRequests queue
  });

  socket.on('pass:reassigned', (payload) => {
    // Refresh RiderPassesScreen & RiderRideDetailScreen
  });

  socket.on('earning:credited', (payload) => {
    // Refresh RiderEarningsScreen & notifications
  });

  return socket;
}
```

---

## 5. Module-by-Module Endpoint Summary
- **Auth (`RiderWelcome` → `Login`)**: `POST /auth/register`, `POST /auth/send-otp`, `POST /auth/resend-otp`, `POST /auth/verify-otp`, `POST /auth/signup/verify-otp`, `POST /auth/google`, `POST /auth/apple`, `POST /auth/oauth`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`
- **KYC Docs & Vehicle**: `POST /documents`, `POST /vehicles`, `POST /vehicles/:id/images`, `POST /onboarding/submit`, `GET /onboarding/status`
- **Availability & Dashboard**: `PATCH /availability`, `GET /dashboard`, `GET /rides/requests`
- **Active Trip & OTP**: `POST /rides/:id/accept`, `POST /rides/:id/arrived`, `POST /rides/:id/verify-otp`, `POST /rides/:id/location`, `POST /rides/:id/complete`, `POST /rides/:id/cancel`
- **Passes & Handover**: `GET /passes/available`, `POST /passes/:id/accept`, `POST /passes/:id/reject`, `POST /passes/:id/reassignment`
- **Earnings & Wallet**: `GET /earnings/{daily,weekly,monthly}`, `GET /orders`, `GET /wallet`, `GET /wallet/transactions`, `POST /payouts`, `GET /rate-card`, `POST /incentives/access-pass/activate`
- **Notifications, Ratings & Support**: `GET /notifications`, `GET /ratings`, `GET /support/tickets`, `POST /support/tickets`
