# Cova — Booking & Service Platform (Web, Mobile, Admin & PHP/Laravel API)

A responsive web app (installable PWA) with an integrated **Admin Panel**, a cross-platform **React Native / Expo** mobile companion app, shared design tokens & TypeScript API contracts, and a production-ready **PHP/Laravel 11 REST API backend** (`/laravel-api`) using Laravel Sanctum and MySQL/PostgreSQL.

> **Runtime Note**: The live interactive preview in this workspace runs on the local Node/Express adapter (`server.ts`) mirroring the exact same REST API contract, roles, sandbox payments, and seed accounts so you can test end-to-end immediately. Deploy `/laravel-api` to any PHP 8.2+ host for the production Laravel + MySQL/PostgreSQL backend.

---

## 1. Proposed Frontend + Mobile + Backend Pairing

| Layer | Technology | Why |
| --- | --- | --- |
| **Web App, PWA & Admin Panel** | React 19 + Vite + Tailwind CSS v4 (`/src`) | Fast responsive UI across desktop/mobile, installable PWA, integrated Admin console, shares TypeScript contracts directly with mobile. |
| **Cross-Platform Mobile** | React Native + Expo (`/mobile`) | Single codebase for iOS & Android reusing `packages/shared/tokens.ts` and `packages/shared/apiClient.ts`. |
| **Production REST API** | PHP 8.2+ / Laravel 11 + Sanctum (`/laravel-api`) | Strong ecosystem for RBAC, Sanctum tokens, Eloquent migrations/seeders, queues, mail, Razorpay/Stripe webhooks, and MySQL/PostgreSQL. |
| **Real-Time & Hooks** | SSE (preview) / Laravel Reverb or Pusher (prod) + Resend + Expo Push | Instant booking-scoped chat and in-app notifications with clean outbound email/push hooks. |

---

## 2. Folder Structure

```text
/
├── packages/shared/               # Single source of truth for Web & Mobile
│   ├── tokens.ts                  # Shared colors, spacing, radii, typography
│   ├── types.ts                   # UserRole (customer|provider|admin), Booking, Invoice, AdminMetrics
│   └── apiClient.ts               # Shared typed REST client (Bearer token auth)
├── laravel-api/                   # PHP / Laravel 11 REST API backend
│   ├── composer.json
│   ├── .env.example               # Sanctum, MySQL/Postgres, Stripe/Razorpay, Mail/Push vars
│   ├── config/
│   │   ├── cors.php               # Restricted origin allowlist
│   │   └── services.php           # Stripe, Razorpay, Resend, Expo Push keys
│   ├── routes/api.php             # Public, auth:sanctum, provider, and admin routes
│   ├── app/Http/Middleware/
│   │   └── EnsureRole.php         # Role-based access control middleware (`role:admin`, etc.)
│   ├── app/Http/Controllers/Api/
│   │   ├── AuthController.php
│   │   ├── ListingController.php
│   │   ├── BookingController.php
│   │   ├── PaymentWebhookController.php  # Sandbox checkout + HMAC webhook verification
│   │   ├── MessageController.php
│   │   └── AdminController.php
│   ├── app/Models/                # PSR-4 models (User, Listing, Booking, Invoice, Message, Notification)
│   └── database/
│       ├── migrations/2026_01_01_000001_create_cova_tables.php
│       └── seeders/DatabaseSeeder.php
├── src/                           # Responsive Web App, PWA & Admin Panel
│   ├── components/
│   │   ├── AdminView.tsx          # Metrics, Users, Listings, Bookings & Disputes/Refunds
│   │   ├── AuthModal.tsx          # Sign in, Sign up, Password Reset + Demo Quick Login
│   │   ├── BookingModal.tsx       # Date/time slot booking flow
│   │   ├── CheckoutModal.tsx      # Stripe / Razorpay test mode checkout
│   │   ├── InvoiceModal.tsx       # Printable receipt view
│   │   ├── BookingsView.tsx       # Upcoming/Past/Cancelled + Reschedule/Cancel/Dispute
│   │   ├── MessagesView.tsx       # Real-time booking chat
│   │   ├── ProviderView.tsx       # Listing creation & host workspace
│   │   └── ProfileView.tsx        # Editable profile & notification hooks
│   └── context/AuthContext.tsx    # In-memory Bearer token session
├── mobile/                        # React Native / Expo companion app
│   ├── app.json
│   ├── package.json
│   └── App.tsx
└── server/                        # Local preview Express API adapter mirroring Laravel contract
```

---

## 3. Setup & Run Commands

### A. Live Interactive Preview (Web + Local API Adapter)
```bash
npm install
cp .env.example .env
npm run seed          # Seeds admin, customer, providers, listings, bookings & open dispute
npm run dev           # Starts Express API + Vite web app at http://localhost:3000
npm run lint          # TypeScript check
npm run build         # Production build
npm start             # Production server
```

### B. PHP / Laravel 11 REST API Backend (`/laravel-api`)
```bash
cd laravel-api
composer install
cp .env.example .env
php artisan key:generate
php artisan install:api --sanctum   # Publishes Sanctum migration & bootstrap wiring (register 'role' => EnsureRole::class)
php artisan migrate --seed          # Runs MySQL/PostgreSQL migrations + DatabaseSeeder
php artisan serve --port=8000       # Serves REST API at http://localhost:8000/api
```

### C. Cross-Platform Mobile App (Expo)
```bash
cd mobile
npm install
# Point to either the local preview (port 3000) or Laravel API (port 8000)
EXPO_PUBLIC_API_URL="http://<your-lan-ip>:8000" npm start
```

---

## 4. Seeded Test Accounts & Sandbox Testing

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@cova.example` | `CovaAdmin!2026` |
| **Customer** | `maya.patel@cova.example` | `CovaDemo!2026` |
| **Provider** | `elena.roberts@cova.example` | `CovaHost!2026` |
| **Provider** | `marcus.chen@cova.example` | `CovaHost!2026` |

- **Sandbox Payment Cards**: Use `4242 4242 4242 4242` (any future `MM/YY`, 3-digit CVC) to succeed, or any card ending in `0002` to test a declined transaction.
- **Dispute Review Flow**: Booking `CV-4710` is seeded with an open dispute so you can test Admin resolution & refunds immediately, or click **Open dispute** on any paid booking.

---

## 5. Pre-Production Manual Verification Checklist

- [ ] **Secrets & Keys**: Generate strong `APP_KEY` and `SESSION_SECRET`, configure live `STRIPE_SECRET_KEY`, `RAZORPAY_KEY_SECRET`, `STRIPE_WEBHOOK_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, and `EXPO_PUSH_ACCESS_TOKEN`.
- [ ] **Database & Seeders**: Switch `DB_CONNECTION` to production MySQL/PostgreSQL, run `php artisan migrate`, and remove all demo/seed accounts before launch.
- [ ] **Sanctum & CORS**: Set `APP_ENV=production`, `APP_DEBUG=false`, restrict `CORS_ALLOWED_ORIGINS` strictly to production domains, and register `'role' => \App\Http\Middleware\EnsureRole::class` in `bootstrap/app.php`.
- [ ] **Payment Webhooks**: Point Stripe/Razorpay dashboards to HTTPS `/api/webhooks/stripe` and `/api/webhooks/razorpay` and verify live signature checks.
- [ ] **Real-Time & Outbound Notifications**: Configure Laravel Reverb/Pusher for WebSockets, wire Resend SMTP/API mailers, and enable Expo push tokens on physical devices.
- [ ] **Mobile Store Builds**: Update bundle IDs, icons, and privacy manifests in `mobile/app.json`, then run `eas build --platform all` for TestFlight and Google Play.
- [ ] **Security Audit**: Add rate limiting (`throttle:api`) on `/auth/*`, enforce HTTPS/HSTS, audit file upload/avatar validation, and verify policy/ownership checks across all roles.
