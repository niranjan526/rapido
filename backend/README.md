# Ultra Rapido — Customer Backend (`customer-backend` branch)

Dedicated **Customer Backend** service (Node.js + Express.js + PostgreSQL + JWT) for customer authentication, ride booking & quotes, dual pass systems (Route Pass + Distance Pass), customer wallet, safety SOS, and support/chatbot.

*(Driver/Captain APIs live separately on the `driver-backend` branch.)*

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

See [API_DOCS.md](./API_DOCS.md) for the complete Customer API specification.
