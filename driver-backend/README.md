# Ultra Rapido — Production Driver Backend (`driver-backend` branch)

Complete **Node.js + Express.js + TypeScript + Prisma + PostgreSQL + Socket.IO + Swagger** backend built for every Driver/Captain screen, workflow, pass fulfillment flow, and server-side financial calculation in the Ultra Rapido Expo application.

## Setup & Execution

1. **Install dependencies & generate Prisma Client**
   ```bash
   cd backend
   npm install
   cp .env.example .env
   npx prisma generate
   ```
2. **Apply PostgreSQL migrations & seed initial data**
   ```bash
   npm run prisma:migrate
   npm run db:seed
   ```
   Seeded demo accounts:
   - Captain: `vikram@ultrarapido.in` / `rapido123` (`UR-CAP-9948`)
   - Colleague Captain: `ramesh@ultrarapido.in` / `rapido123` (`UR-CAP-3319`)
   - Ops Admin: `admin@ultrarapido.in` / `admin123`
3. **Run development server**
   ```bash
   npm run dev
   ```
   - API Base: `http://localhost:4000/api/driver`
   - Swagger UI: `http://localhost:4000/api-docs`
4. **Verify types, build & automated tests**
   ```bash
   npm run typecheck
   npm run build
   npm test
   ```

## Documentation
- [API_DOCS.md](./API_DOCS.md) — Complete REST & Socket.IO endpoint inventory
- [docs/FINANCIAL_FORMULAS.md](./docs/FINANCIAL_FORMULAS.md) — Decimal-safe calculation formulas & worked examples
- [docs/FRONTEND_INTEGRATION.md](./docs/FRONTEND_INTEGRATION.md) — Expo TypeScript API & Socket.IO integration guide
- [docs/Postman_Collection.json](./docs/Postman_Collection.json) — Ready-to-import Postman collection
