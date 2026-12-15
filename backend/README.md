# Ultra Rapido — Driver / Captain Backend (`driver-backend` branch)

Dedicated **Driver / Captain Backend** service (Node.js + Express.js + PostgreSQL + JWT) for Captain KYC onboarding, online dispatch & ride acceptance, 4-digit OTP ride start verification, Route Pass substitute reassignment, earnings ledger, ₹29 daily ₹0-commission access pass, withdrawals, and captain support.

*(Customer APIs live separately on the `customer-backend` branch.)*

## Quick Start
```bash
cd backend
npm install
cp .env.example .env
npm run db:setup
npm run dev
```

## Verify
```bash
npm run typecheck
npm run build
npm test
```

See [API_DOCS.md](./API_DOCS.md) for the complete Driver/Captain API specification.
