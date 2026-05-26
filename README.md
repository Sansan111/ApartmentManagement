# Apartment Management Platform

A full-stack SaaS platform for apartment businesses — manage properties, tenants, billing, maintenance, and communications from a single system.

**Three parts ship together:**
- **Backend API** — Node.js / Fastify / TypeScript / PostgreSQL
- **Web Admin Dashboard** — React / Vite / TailwindCSS (Owner & Staff)
- **Tenant Mobile App** — Flutter / Dart (Tenant role, Ember Studio design)

---

## Screenshots

| Login | Invoices | Invoice Detail |
|---|---|---|
| ![Login](docs/screenshots/login.png) | ![Invoices](docs/screenshots/invoices.png) | ![Detail](docs/screenshots/invoice-detail.png) |

---

## Features

### For Owners & Staff (web dashboard)
- **Buildings & Units** — manual or auto-generated floor/unit hierarchy
- **Contracts** — move-in workflow, locked rent, deposit, prorated first invoice
- **Invoices** — auto-generated on the 1st, meter reading input, draft → publish flow
- **Payments** — bank transfer slip review, cash recording, PDF receipt generation
- **Maintenance** — job tracking with photos, parts, cost, status transitions
- **Chat** — one-on-one inbox per tenant (text + images)
- **Announcements** — broadcast to all tenants / building / floor
- **Parcels** — log deliveries, notify tenants for pickup
- **Move-out Settlement** — deposit minus deductions minus outstanding invoices
- **Staff Management** — invite by key, role-based access (Owner vs Staff)
- **Dashboard** — financial overview, occupancy, revenue

### For Tenants (mobile app)
- View and pay invoices via bank transfer slip upload
- Submit and track maintenance requests
- Chat with the management team
- Receive announcements
- Track parcel deliveries
- Download payment receipts

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Fastify v4, TypeScript |
| Database | PostgreSQL 17, Row Level Security |
| Auth | JWT (access 15 min) + refresh token rotation |
| Web frontend | React 18, TypeScript, Vite, TailwindCSS |
| Mobile app | Flutter 3, Dart, Provider, Dio |
| Design system | Ember Studio (terracotta + warm white palette, Playfair Display + Source Sans 3) |

---

## Project Structure

```
apartment-management/
├── backend/          # Fastify API server
│   ├── src/
│   │   ├── routes/   # auth, invoices, payments, maintenance, chat …
│   │   ├── db/       # migrations (13 SQL files)
│   │   ├── lib/      # jwt, password, receipt PDF, email
│   │   └── jobs/     # monthly invoice auto-generation cron
│   └── .env.example
├── web/              # React admin dashboard
│   └── src/
│       ├── pages/    # 20+ pages
│       └── lib/      # api client, auth context
├── tenant_app/       # Flutter mobile app
│   ├── lib/
│   │   ├── core/
│   │   │   ├── theme/    # Ember Studio design system
│   │   │   ├── api/      # typed API clients
│   │   │   ├── models/
│   │   │   └── providers/
│   │   └── screens/      # login, invoices, maintenance, chat …
│   └── integration_test/ # full E2E test suite
└── docs/
    └── adr/          # architecture decision records
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL 17
- Flutter 3.x
- Xcode (for iOS) or Android Studio (for Android)

### 1. Clone

```bash
git clone https://github.com/Sansan111/ApartmentManagement.git
cd ApartmentManagement
```

### 2. Backend

```bash
cd backend
cp .env.example .env
# Fill in your DATABASE_URL, token secrets, and REGISTRATION_KEY in .env

npm install
npm run db:migrate
npm run dev          # runs on http://localhost:3000
```

### 3. Web Admin Dashboard

```bash
cd web
npm install
npm run dev          # runs on http://localhost:5173
```

Open `http://localhost:5173` → click **Register** → create your Owner account using the `REGISTRATION_KEY` from your `.env`.

### 4. Flutter Tenant App

```bash
cd tenant_app
flutter pub get
flutter run
```

> Update `kBaseUrl` in `lib/core/api/api_client.dart` to your machine's local IP (e.g. `http://192.168.1.x:3000`) so the simulator/device can reach the backend.

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `ACCESS_TOKEN_SECRET` | JWT signing secret (min 32 chars) |
| `REFRESH_TOKEN_SECRET` | Refresh token signing secret (min 32 chars) |
| `REGISTRATION_KEY` | Secret key required to register the first Owner |
| `WEB_ORIGIN` | CORS origin for the web dashboard (default: `http://localhost:5173`) |
| `PORT` | API server port (default: `3000`) |

---

## Running Tests

```bash
# Flutter widget tests
cd tenant_app && flutter test

# Flutter E2E integration tests (requires a booted iOS simulator)
cd tenant_app
flutter test integration_test/app_test.dart -d <SIMULATOR_UDID>
```

---

## Architecture Decisions

Key decisions are documented in [`docs/adr/`](docs/adr/):

- **ADR-0001** — Multi-tenant isolation via shared schema + PostgreSQL RLS
- **ADR-0002** — Invoice immutability: published invoices are never edited, only voided
- **ADR-0003** — Contract rent locked at signing; unit base price changes don't affect active contracts

---

## Domain Glossary

A full domain glossary (Organization, Unit, Contract, Invoice, Settlement, etc.) is in [`CONTEXT.md`](CONTEXT.md).

---

## License

MIT
