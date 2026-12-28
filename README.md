# LocalLoop — Local Business Management, POS & Customer Retention Platform

**LocalLoop** is a multi-tenant, PWA-enabled SaaS platform built with **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Supabase (PostgreSQL + Auth + Row Level Security)**. It equips local Indian retail stores, service businesses, gyms, pharmacies, and restaurants/cafés with unified inventory management, FEFO batch & expiry tracking, POS billing (with online/offline sync), NPCI UPI QR checkout, digital loyalty cards, consent-first SMS/WhatsApp/Email campaigns, automated OTP & receipt delivery, and role-aware AI assistance.

> For production deployment steps, see [`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## Table of Contents

1. [Tech Stack & Architecture Overview](#1-tech-stack--architecture-overview)
2. [Role-Based Access Control (RBAC) & User Flows](#2-role-based-access-control-rbac--user-flows)
3. [Subscription Tiers & Business Category Blueprints](#3-subscription-tiers--business-category-blueprints)
4. [Complete Repository & File-by-File Map](#4-complete-repository--file-by-file-map)
5. [Core Platform Workflows & Subsystems](#5-core-platform-workflows--subsystems)
6. [Database Schema & Migrations (`0001`–`0013`)](#6-database-schema--migrations-00010013)
7. [API Routes Reference](#7-api-routes-reference)
8. [Environment Variables](#8-environment-variables)
9. [Local Setup, Seeding & Scripts](#9-local-setup-seeding--scripts)
10. [Testing & Verification](#10-testing--verification)

---

## 1. Tech Stack & Architecture Overview

| Layer | Technology / Implementation |
| --- | --- |
| **Framework** | Next.js `16.5.1` (`cacheComponents: true`, `partialPrefetching: true`, Turbopack CSS loader `@tailwindcss/turbopack`) |
| **UI & Styling** | React `19.3.1`, Tailwind CSS `4.3.3` dark plum/magenta theme (`src/app/globals.css`), `lucide-react` icons, 13 custom spring/FLIP/CSS motion primitives (`src/components/ui/motion-primitives.tsx`) |
| **Validation** | Zod `^4.6.7` schemas per domain (`src/lib/validators/*`) |
| **Database & Auth** | Supabase Cloud PostgreSQL (`@supabase/ssr`, `@supabase/supabase-js`) with strict RLS + `createAdminClient()` server bypass where audited |
| **Request Proxy & Security** | `src/proxy.ts` + HTTP security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) + in-memory sliding-window rate limiter (`src/lib/security/rate-limit.ts`) |
| **PWA & Offline Sync** | Web App Manifest (`src/app/manifest.ts`), Service Worker (`public/sw.js`), `PwaInstallBanner`, `OnlineStatusBar`, and `localStorage` offline POS bill queue (`src/lib/pwa/offline-sync.ts`) |
| **Messaging & OTP** | Automated 6-digit OTP & receipts via Phone-SIM SMS (`SMSGate` / `Traccar`), `MSG91` v5 (OTP, Email, Flow SMS, Bulk WhatsApp), Meta WhatsApp Cloud API, `OpenWA-OTP`, and multi-tenant Baileys bridge (`localloop-messaging-bridge`) |
| **AI & Telemetry** | Gemini API (`gemini-2.5-flash` default via `GEMINI_API_KEY`) paired with deterministic grounded SQL engines (`grounded_sql`) and Super Admin 24/7 App Supervisor |
| **QR & Spreadsheets** | Client/server QR generation (`qrcode`), HMAC-SHA256 loyalty/receipt tokens, `.xlsx` / `.csv` product import (`read-excel-file`) |

---

## 2. Role-Based Access Control (RBAC) & User Flows

LocalLoop enforces **4 isolated application roles** (`src/lib/auth/roles.ts`) backed by `src/proxy.ts`, server-side `requireRole()` (`src/lib/auth/rbac.ts`), API route guards, and PostgreSQL RLS policies:

| Role | Primary Route | Capabilities & Isolation |
| --- | --- | --- |
| `super_admin` | `/admin` | Exclusive identity check via `isAuthorizedSuperAdminIdentity()` (`src/lib/auth/super-admin.ts`). Grants direct portal access to Admin, Vendor, Employee, and Customer workspaces, platform analytics, business approvals, subscription UPI review, customer monitoring, OTP gateway logs, custom client desk, and AI App Supervisor. |
| `business_owner` | `/vendor` | Multi-business switching (`localloop_active_business_id` cookie), membership quota enforcement, full inventory/FEFO/expiry, purchases & suppliers, operating expenses & profit analytics, POS billing, staff & permission management, loyalty/coupons, marketing campaigns, category-specific modules (Salon/Car Wash, Gym, Medical), WhatsApp QR linking, and JSON backup export. |
| `business_employee` | `/employee` | Joins via Business ID (`slug` or UUID) + mobile + password (`/portal/business` → `POST /api/staff/portal`) or direct owner creation (`/vendor/employees`). Requires `status = 'active'` (supports `invited`, `temp_disable`, `disabled`/blocked). Dashboard tiles and APIs strictly honor 7 per-staff boolean permissions (`can_bill`, `can_scan_qr`, `can_register_customers`, `can_manage_appointments`, `can_manage_inventory`, `can_view_cost_price`, `can_view_reports`). Cost prices and profit metrics are redacted when `can_view_cost_price` is false. |
| `customer` | `/customer` | Unified loyalty wallet across participating shops: digital loyalty cards with signed `LLQR1.` QR codes, unlocked rewards, active shop coupons, purchase history, consent opt-in/opt-out per shop, and offers inbox. |

### Entry Flow
1. Unauthenticated visitors land on `/` (`src/app/page.tsx`) with an interactive `LandingAiBot`.
2. Users sign in via `/login` (email/10-digit mobile + password, or SMS/WhatsApp OTP), register via `/register` (email or SMS/WhatsApp OTP verification), or reset passwords via `/forgot-password` (OTP or email recovery link via `/auth/callback`).
3. Authenticated users are routed to `/portal` (`src/app/portal/page.tsx`), which presents **2 portals** (Business Portal & Customer Dashboard) for standard users or **3 portals** (adding Super Admin Console) for the authorized Super Admin.
4. Under `/portal/business`, users can create/switch into **Business Owner**, log in/request access as **Business Staff**, or submit a **Custom Business** build request (`custom_business_requests` in `platform_settings`).

---

## 3. Subscription Tiers & Business Category Blueprints

### Membership Tiers (`src/lib/billing/subscriptions.ts` & `0013_phase13_subscriptions_razorpay.sql`)
- `starter` (**Basic**): `₹299/mo` — `1` business, up to `3` staff, `250` daily campaign messages
- `growth` (**Medium**): `₹499/mo` — up to `3` businesses, `10` staff, `500` daily campaign messages
- `premium` (**Premium**): `₹999/mo` — up to `10` businesses, `30` staff, `2,000` daily campaign messages
- Yearly billing cycle calculates `monthlyPriceInr * 10`.
- `src/app/vendor/layout.tsx` gates `/vendor/*` routes (except `/vendor/billing` and Super Admin) until membership is active, supporting **Super Admin UPI QR + UTR manual 1-click verification** (`/vendor/billing` ↔ `/admin/subscriptions`), **Pilot Mode**, and optional **Razorpay checkout**.

### Supported Business Categories (`0001` migration & `src/lib/business/categories.ts`)
9 seeded categories resolve into 8 tailored workspace blueprints (`resolveCategoryDashboardKind`):
- `grocery`, `supermarket` → `retail_grocery`
- `clothing` → `retail_clothing`
- `electronics` → `retail_general`
- `restaurant_cafe` → `food_local`
- `salon` → `salon`
- `car_wash` → `car_wash`
- `gym` → `gym`
- `medical` → `medical`

---

## 4. Complete Repository & File-by-File Map

```text
localloop/
├── .env.example                       # Template environment variables (Supabase & MSG91 v5)
├── .gitignore                         # Ignores node_modules, .next, .env*, tsbuildinfo, etc.
├── AGENTS.md                          # Next.js 16 agent rules & upgrade reminders
├── DEPLOYMENT.md                      # Production migrations, Vercel env & operations checklist
├── README.md                          # Project documentation (this file)
├── eslint.config.mjs                  # ESLint flat config (next/core-web-vitals + typescript)
├── next.config.ts                     # Cache components, partial prefetching, security & SW headers
├── package.json                       # Scripts (dev, build, start, lint, test, seed:dev, seed:week)
├── tsconfig.json                      # Strict TypeScript config with @/* -> ./src/*
│
├── public/
│   ├── sw.js                          # Offline Service Worker (localloop-static-v4 & localloop-pages-v4)
│   ├── icons/                         # PWA app icons (192px, 512px, maskable-512px, apple-touch-icon)
│   └── images/                        # Landing showcase assets (hero-localloop, inventory-growth, pos-qr-feature)
│
├── scripts/
│   ├── seed-dev-accounts.mjs          # Seeds dev owner, staff, customer + "Sri Sai Kirana Mart" demo shop
│   └── seed-one-week-data.mjs         # Seeds 7 days of sales, batches, suppliers, expenses, loyalty & salon demo
│
├── supabase/migrations/               # 13 sequential PostgreSQL + RLS migrations (0001 to 0013)
├── tests/                             # 15 node:test suites (30 describe blocks, 79 tests)
│
└── src/
    ├── proxy.ts                       # Request path header injection, Supabase cookie refresh & auth redirect
    ├── app/
    │   ├── globals.css                # Dark plum/magenta design tokens, utility overrides & motion CSS
    │   ├── layout.tsx                 # Root metadata, viewport, dark HTML shell & global PwaInstallBanner
    │   ├── manifest.ts                # PWA Web App Manifest (/portal, /vendor/pos, /customer shortcuts)
    │   ├── page.tsx                   # Public landing page, pricing tiers, categories & LandingAiBot
    │   ├── auth/callback/route.ts     # Supabase PKCE / OTP email verification callback
    │   ├── login/page.tsx             # Email/mobile password + SMS/WhatsApp OTP sign-in
    │   ├── register/page.tsx          # Unified account signup with OTP verification
    │   ├── forgot-password/page.tsx   # Mobile/Email OTP or link password recovery
    │   ├── portal/                    # Authenticated role portal switcher & /portal/business selector
    │   ├── offline/page.tsx           # PWA offline fallback with links to local POS & wallets
    │   ├── pos/payment-failed/page.tsx# Payment aborted notice returning safely to POS
    │   ├── receipt/[saleId]/page.tsx  # HMAC-verified public digital receipt & print view
    │   ├── unauthorized/page.tsx      # Role mismatch guard page
    │   ├── vendor/                    # 16 Owner dashboard pages (+ layout.tsx membership gate & loading.tsx)
    │   ├── employee/                  # 7 Staff permission-scoped pages (+ loading.tsx)
    │   ├── customer/                  # Customer loyalty QR & offers wallet (+ loading.tsx)
    │   ├── admin/                     # 9 Super Admin pages (+ loading.tsx)
    │   └── api/                       # 67 REST/RPC Route Handlers across 22 domain folders
    │
    ├── components/
    │   ├── account/                   # account-danger-card.tsx (export, support ticket, deactivation)
    │   ├── admin/                     # 7 Admin console panels (approvals, subscriptions, customers, support, OTP logs, AI advisor, custom desk)
    │   ├── ai/                        # assistant-panel.tsx, floating-ai-widget.tsx
    │   ├── auth/                      # forgot-password-form.tsx, login-form.tsx, register-form.tsx
    │   ├── billing/                   # vendor-billing-panel.tsx
    │   ├── crm/                       # customers-panel.tsx
    │   ├── customer/                  # customer-portal-panel.tsx, qr-card-svg.tsx
    │   ├── finance/                   # expenses-panel.tsx, purchases-panel.tsx
    │   ├── gym/                       # gym-panel.tsx
    │   ├── inventory/                 # inventory-panel.tsx, expiry-panel.tsx
    │   ├── landing/                   # landing-ai-bot.tsx
    │   ├── layout/                    # dashboard-shell.tsx, dashboard-loading.tsx, sidebar-nav.tsx, sign-out-button.tsx
    │   ├── loyalty/                   # loyalty-vendor-panel.tsx, qr-scanner-panel.tsx
    │   ├── marketing/                 # campaigns-panel.tsx
    │   ├── medical/                   # medical-panel.tsx
    │   ├── portal/                    # business-portal-selector.tsx
    │   ├── pwa/                       # online-status-bar.tsx, pwa-install-banner.tsx
    │   ├── sales/                     # pos-panel.tsx, print-receipt-button.tsx
    │   ├── services/                  # services-panel.tsx
    │   ├── ui/                        # badge.tsx, button.tsx, card.tsx, input.tsx, motion-primitives.tsx
    │   └── vendor/                    # business-settings-panel.tsx, category-workspace.tsx, employees-panel.tsx, owner-businesses-bar.tsx, vendor-whatsapp-card.tsx
    │
    └── lib/                           # 61 domain modules, Supabase clients, validators & helpers
        ├── utils.ts                   # cn() class merging helper (clsx + tailwind-merge)
        ├── admin/                     # analytics.ts, inspection.ts, nav.ts
        ├── ai/                        # assistant.ts, business-context.ts, copilot.ts, gemini.ts, supervisor.ts
        ├── auth/                      # phone.ts, rbac.ts, roles.ts, super-admin.ts
        ├── billing/                   # owner-quota.ts, subscriptions.ts
        ├── business/                  # categories.ts
        ├── crm/                       # access.ts, segmentation.ts
        ├── custom-requests/           # store.ts
        ├── finance/                   # metrics.ts
        ├── gym/                       # metrics.ts
        ├── inventory/                 # access.ts, import-parser.ts, metrics.ts
        ├── loyalty/                   # engine.ts, qr.ts, service.ts
        ├── marketing/                 # engine.ts
        ├── medical/                   # safeguards.ts
        ├── messaging/                 # msg91.ts, msg91-helpers.ts, phone-sim-otp.ts, phone-sim-otp-helpers.ts
        ├── pwa/                       # offline-sync.ts
        ├── sales/                     # access.ts, billing.ts, receipt-token.ts, upi.ts
        ├── security/                  # rate-limit.ts
        ├── services/                  # access.ts, metrics.ts
        ├── supabase/                  # admin.ts, client.ts, env.ts, server.ts
        ├── validators/                # auth.ts, copilot.ts, phase2.ts – phase13.ts (13 schema files)
        └── whatsapp/                  # dispatch-invoice.ts, multi-tenant.ts
```

### App Page Routes Summary

- **Public & Auth:** `/`, `/login`, `/register`, `/forgot-password`, `/offline`, `/unauthorized`, `/pos/payment-failed`, `/receipt/[saleId]`
- **Portals:** `/portal`, `/portal/business`
- **Vendor (`/vendor`):** `/vendor`, `/vendor/pos`, `/vendor/inventory`, `/vendor/expiry`, `/vendor/purchases`, `/vendor/expenses`, `/vendor/customers`, `/vendor/employees`, `/vendor/loyalty`, `/vendor/campaigns`, `/vendor/services`, `/vendor/gym`, `/vendor/medical`, `/vendor/billing`, `/vendor/assistant`, `/vendor/settings`
- **Employee (`/employee`):** `/employee`, `/employee/pos`, `/employee/inventory`, `/employee/customers`, `/employee/qr`, `/employee/services`, `/employee/gym`
- **Customer (`/customer`):** `/customer`
- **Super Admin (`/admin`):** `/admin`, `/admin/businesses/[businessId]`, `/admin/analytics`, `/admin/subscriptions`, `/admin/customers`, `/admin/support`, `/admin/otp-logs`, `/admin/assistant`, `/admin/custom-desk`

---

## 5. Core Platform Workflows & Subsystems

### Retail Inventory, FEFO & Medical Safeguards
- **Batch Expiry Classification (`src/lib/inventory/metrics.ts`):** Classifies batches into `expired` (`<0d`), `expiring_3d`, `expiring_7d`, `expiring_15d`, `expiring_30d`, and `healthy`. Suggests tiered clearance discounts (`25%` / `20%` / `15%` / `10%`), strictly blocking clearance discounts on expired stock.
- **CSV / Excel Importer (`src/lib/inventory/import-parser.ts`):** Parses `.xlsx` via `read-excel-file/browser` and `.csv`, handling formatted quantities/units (e.g. `"1,128 SQFT"`, `PCS`, `BOX`), flexible `DD-MM-YYYY` / `YYYY-MM-DD` dates, and bulk import into `product_categories`, `products`, `product_variants`, `product_batches`, and `inventory_movements`.
- **Pharmacy Guardrails (`src/lib/medical/safeguards.ts`):** Blocks recalled (`isRecalled`) or restricted (`saleRestricted` / `Schedule Restricted`) medicines at POS, and flags `Schedule H`, `Schedule H1`, and `Schedule X` items for prescription verification without storing sensitive patient medical records.

### POS Billing, Offline Mode & Digital Receipts
- **FEFO Billing (`src/lib/sales/billing.ts`, `/api/sales`):** Allocates non-expired, non-blocked batches oldest-first (`allocateFefoBatches`), honors approved clearance prices, enforces per-sale `idempotencyKey`, supports coupons and loyalty reward redemptions, generates NPCI UPI payment URIs (`upi://pay?...&cu=INR` via `src/lib/sales/upi.ts`) or displays uploaded shop QR codes, and handles refunds with optional non-expired stock restoration (`/api/sales/[saleId]/refund`).
- **Offline POS Queue (`src/lib/pwa/offline-sync.ts`):** When offline or on network failure, `PosPanel` queues bills in `localStorage` (`localloop_offline_pos_queue_v1`), decrements local catalog counts, and displays an offline receipt. `OnlineStatusBar` automatically flushes queued bills to `POST /api/sales` once connectivity returns.
- **Signed Receipts (`src/lib/sales/receipt-token.ts`):** Signs `/receipt/[saleId]?t=<hmac>` links using HMAC-SHA256 (`RECEIPT_TOKEN_SECRET` / `LOYALTY_QR_SECRET`) verified with `timingSafeEqual`.

### CRM, Loyalty QR & Consent-First Marketing
- **Segmentation (`src/lib/crm/segmentation.ts`):** Classifies customers into `new`, `regular`, `returning`, `frequent`, `high_value` (`>= ₹5,000`), and `inactive` (`>= 30d`), syncing registered accounts automatically via DB trigger `trg_link_customer_account_by_phone`.
- **Loyalty QR (`src/lib/loyalty/qr.ts`, `src/lib/loyalty/engine.ts`):** Issues `LLQR1.<cardCode>.<businessId>.<hmac>` tokens (with `LC-...` manual fallback), supports `visit_based`, `points_based`, and `spend_milestone` programs, and enforces a 5-minute QR scan cooldown on `/api/loyalty/scan`.
- **Marketing (`src/lib/marketing/engine.ts`, `/api/marketing/campaigns`):** Enforces explicit opt-in consent per channel (`marketing`, `whatsapp`, `sms`, `email`), caps daily campaign sends (`DAILY_CAMPAIGN_MESSAGE_LIMIT = 500`), renders `{{coupon_suffix}}` templates, and dispatches via MSG91 v5 or WhatsApp bridge.

### Automated OTP & Multi-Tenant WhatsApp Bridge
- **Automated 6-Digit OTP (`src/lib/messaging/phone-sim-otp.ts`):** Generates cryptographically random 6-digit OTPs (`crypto.randomInt`), stores HMAC-SHA256 hashes in `platform_settings` (`10`-minute TTL, max `5` attempts), dispatches via SMSGate/Traccar Phone-SIM or MSG91 + WhatsApp (`openwa_otp` → `webhook` → `meta_cloud` → `msg91` → `bridge_queue`), and logs masked audit history to `auto_otp_dispatch_log` (viewable in `/admin/otp-logs`).
- **Multi-Tenant Shop WhatsApp (`src/lib/whatsapp/multi-tenant.ts`, `dispatch-invoice.ts`, `/api/vendor/whatsapp`, `/api/messaging/whatsapp-queue`):**
  - Lets each shop connect its own WhatsApp via **QR scan** or **8-digit phone pairing code** (`vendor_linked`), **Meta Cloud API** (`vendor_cloud_api`), or **Platform Default** (`platform_bridge`).
  - Prevents duplicate bill sends by checking `vendorId + billId` against `queued | sent | delivered` logs.
  - Backed by the standalone Node 20+ companion service (`../localloop-messaging-bridge/`), using `@whiskeysockets/baileys` with isolated per-shop disk sessions (`auth_sessions/<vendorId>`), Express-free `node:http` server (`:4040`), OpenWA-OTP endpoints, autonomous `/api/messaging/whatsapp-queue` poller, Docker/Render manifests, and Ubuntu PM2 / Windows background scripts.

### AI Copilot, Business Assistant & 24/7 App Supervisor
- **Business Assistant (`/vendor/assistant`, `/api/ai/assistant`):** `loadGroundedBusinessContext()` queries 9 Supabase tables in parallel for 30-day metrics, expiry alerts, low stock, slow movers, and CRM counts, then answers via deterministic engine (`grounded_sql`) optionally enhanced by Gemini (`gemini_grounded`).
- **Universal Role Copilot (`FloatingAiWidget`, `/api/ai/copilot`):** Tailors context for `business_owner`, `business_employee`, `customer`, and `super_admin`, including natural-language product insertion (`parseInventoryInsertCommand`) for owners/authorized staff.
- **24/7 App Supervisor (`/admin/assistant`, `/api/admin/supervisor`):** Monitors database reachability, pending business/subscription approvals, open support tickets, WhatsApp bridge heartbeat freshness (`< 90s`), AI model configuration, and OTP gateway readiness.

---

## 6. Database Schema & Migrations (`0001`–`0013`)

Execute all 13 migrations inside **Supabase Dashboard → SQL Editor** in exact numerical order:

| Migration | Tables, Enums & Key Security Features |
| --- | --- |
| `0001_phase1_core_auth_rbac.sql` | Enums (`app_role`, `approval_status`, `employee_status`); tables `user_profiles`, `user_roles`, `business_categories` (9 seeded), `businesses`, `business_branches`, `business_settings`, `business_employees`, `customers`, `audit_logs`; RLS helpers `has_role`, `is_super_admin`, `is_business_owner`, `is_business_member`, `handle_new_auth_user` trigger. |
| `0002_phase2_business_onboarding_security.sql` | Adds `businesses.rejection_reason` and `guard_business_admin_fields()` trigger blocking non-admin edits to `approval_status`, `pilot_mode`, etc. |
| `0003_phase3_retail_inventory.sql` | `inventory_movement_type` enum; `has_business_permission()` RLS helper; `product_categories`, `products`, `product_variants`, `product_batches`, `inventory_movements`. |
| `0004_phase4_purchases_expenses.sql` | `purchase_payment_status`, `payment_method_type`; owner/admin-only `suppliers`, `purchases`, `purchase_items`, `supplier_payments`, `expense_categories`, `expenses`. |
| `0005_phase5_sales_billing.sql` | `sale_payment_status`; `sales` (`bill_number` & `idempotency_key` unique per business), `sale_items`, `payments`, `refunds`. |
| `0006_phase6_customer_crm.sql` | `customer_business_links`, `customer_consents`, `sales.customer_link_id`, and `link_customer_account_by_phone()` auto-link trigger. |
| `0007_phase7_loyalty_qr_coupons.sql` | `loyalty_programs`, `loyalty_cards`, `loyalty_transactions` (unique partial index per sale), `rewards`, `coupons`, `coupon_redemptions`, `sales.coupon_code`. |
| `0008_phase8_salon_carwash.sql` | `service_catalogue`, `vehicles`, `appointments`, `service_records`, `service_consumables`. |
| `0009_phase9_marketing_notifications.sql` | `marketing_campaigns`, `message_logs`, `notifications`. |
| `0010_phase10_super_admin.sql` | `support_tickets`, `platform_settings` (seeds `pilot_config`). |
| `0011_phase11_gym_medical.sql` | `gym_membership_plans`, `gym_memberships`, `attendance` (1 check-in/day), `medicine_metadata` (`OTC`, `Schedule H`, `Schedule H1`, `Schedule X`, `Restricted`). |
| `0012_phase12_ai_assistant.sql` | `ai_assistant_queries` (`grounded_sql`, `gemini_grounded`). |
| `0013_phase13_subscriptions_razorpay.sql` | `subscription_plans` (seeds `starter`, `growth`, `premium`), `subscriptions`, `subscription_invoices`. |

---

## 7. API Routes Reference

| Domain | Route & Methods |
| --- | --- |
| **Health & Auth** | `GET /api/health`, `GET /auth/callback`, `POST /api/auth/login`, `POST /api/auth/login-otp`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/otp/send`, `POST /api/auth/register`, `POST /api/auth/forgot-password`, `POST /api/account/delete` |
| **Categories & Portals** | `GET /api/categories`, `POST /api/portal/create-business`, `GET/POST /api/portal/custom-request`, `POST /api/staff/portal` |
| **Vendor Setup & Finance** | `POST /api/vendor/active-business`, `GET/PATCH/PUT /api/vendor/business`, `POST /api/vendor/branches`, `PATCH /api/vendor/branches/[branchId]`, `GET/POST /api/vendor/employees`, `PATCH/DELETE /api/vendor/employees/[employeeId]`, `GET/POST /api/vendor/purchases`, `GET/POST /api/vendor/suppliers`, `POST /api/vendor/suppliers/payments`, `GET/POST/DELETE /api/vendor/expenses`, `GET /api/vendor/export`, `GET/PATCH/POST /api/vendor/whatsapp` |
| **Inventory & Medical** | `GET/POST /api/inventory`, `POST /api/inventory/adjust`, `POST /api/inventory/batches`, `POST /api/inventory/variants`, `POST /api/inventory/expiry`, `POST /api/inventory/import`, `GET/POST/PATCH /api/medical/medicines` |
| **POS Sales & Services** | `GET/POST /api/sales`, `POST /api/sales/[saleId]/receipt`, `POST /api/sales/[saleId]/refund`, `GET/POST /api/services/catalogue`, `POST/PATCH /api/services/appointments`, `POST /api/services/vehicles`, `POST /api/services/records`, `POST /api/services/consumables`, `GET/POST /api/gym/memberships`, `POST /api/gym/attendance` |
| **CRM, Loyalty & Marketing** | `GET/POST /api/crm/customers`, `GET/PATCH /api/crm/customers/[linkId]`, `GET /api/crm/lookup`, `GET/PATCH /api/customer/portal`, `GET/PATCH /api/customer/notifications`, `GET/PUT /api/loyalty/program`, `POST/PATCH /api/loyalty/coupons`, `POST /api/loyalty/coupons/validate`, `POST /api/loyalty/scan`, `GET/POST /api/marketing/campaigns` |
| **Subscriptions & Webhooks** | `GET/POST /api/subscriptions`, `POST /api/webhooks/razorpay` |
| **Messaging & AI** | `GET/POST /api/messaging/whatsapp-queue`, `POST /api/whatsapp/send-invoice`, `GET/POST /api/ai/assistant`, `POST /api/ai/copilot` |
| **Super Admin** | `GET /api/admin/overview`, `GET /api/admin/businesses`, `PATCH /api/admin/businesses/[businessId]`, `GET/PATCH /api/admin/customers`, `GET/POST/PATCH /api/admin/custom-requests`, `GET /api/admin/sim-otp`, `GET /api/admin/supervisor`, `GET/POST/PATCH/PUT /api/admin/support` |

---

## 8. Environment Variables

Configure these in `.env.local` locally and under **Vercel → Project Settings → Environment Variables** in production (see `.env.example`):

### Core (Required)
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase publishable/anon key
- `SUPABASE_SERVICE_ROLE_KEY` — Server-only Supabase service role key *(never expose via `NEXT_PUBLIC_*`)*
- `NEXT_PUBLIC_APP_URL` — Base URL (e.g. `http://localhost:3000` or live deployment URL)

### AI, QR, Security & Billing (Optional)
- `GEMINI_API_KEY`, `GEMINI_MODEL` (defaults to `gemini-2.5-flash`)
- `LOYALTY_QR_SECRET`, `RECEIPT_TOKEN_SECRET`, `NEXT_PUBLIC_SITE_URL`
- `ALLOW_PAID_CHECKOUT` (`"true"` to enable Razorpay checkout), `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_WEBHOOK_SECRET`
- `INTERNAL_API_SECRET`

### Messaging, OTP & Multi-Tenant WhatsApp (Optional)
- **Phone-SIM SMS Gateway (`SMSGate` / `Traccar`):** `SMS_GATEWAY_PROVIDER`, `SMS_GATEWAY_URL`, `SMS_GATEWAY_USERNAME`, `SMS_GATEWAY_PASSWORD`, `SMS_GATEWAY_TOKEN`, `SMS_GATEWAY_DEVICE_ID`, `SMS_GATEWAY_SIM_NUMBER`
- **WhatsApp Bridge / OpenWA-OTP / Meta Cloud:** `WHATSAPP_BRIDGE_SECRET`, `OPENWA_API_URL`, `OPENWA_API_KEY`, `OPENWA_APP_SLUG`, `WHATSAPP_GATEWAY_URL`, `WHATSAPP_GATEWAY_TOKEN`, `WHATSAPP_GATEWAY_SESSION`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_CLOUD_PHONE_NUMBER_ID`, `WHATSAPP_OTP_TEMPLATE_NAME`, `WHATSAPP_OTP_LANG`, `WHATSAPP_RECEIPT_TEMPLATE_NAME`
- **MSG91 v5:** `MSG91_AUTH_KEY`, `MSG91_OTP_TEMPLATE_ID`, `MSG91_SMS_TEMPLATE_ID`, `MSG91_SMS_SENDER_ID`, `MSG91_SMS_RECEIPT_TEMPLATE_ID`, `MSG91_EMAIL_DOMAIN`, `MSG91_EMAIL_FROM`, `MSG91_EMAIL_OTP_TEMPLATE_ID`, `MSG91_EMAIL_CAMPAIGN_TEMPLATE_ID`, `MSG91_WHATSAPP_NUMBER`, `MSG91_WHATSAPP_TEMPLATE_NAME`, `MSG91_WHATSAPP_RECEIPT_TEMPLATE_NAME`, `MSG91_WHATSAPP_OTP_TEMPLATE_NAME`, `MSG91_WHATSAPP_LANG`, `MSG91_WHATSAPP_NAMESPACE`

---

## 9. Local Setup, Seeding & Scripts

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env.local` and fill in your Supabase keys (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
3. **Run database migrations:**
   Execute `supabase/migrations/0001_*.sql` through `0013_*.sql` in order in the Supabase SQL Editor.
4. **Seed development accounts & 1-week sample data (optional):**
   ```bash
   npm run seed:dev
   npm run seed:week
   ```
5. **Run the development server & verify health:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` and verify `GET /api/health` returns `{ "ok": true, "databaseReady": true }`.

### Available `package.json` Scripts
- `npm run dev` — Start Next.js development server
- `npm run build` — Production Next.js build (`next build`)
- `npm run start` — Serve production build (`next start`)
- `npm run lint` — Run ESLint (`eslint`)
- `npm test` — Execute all unit tests (`node --test tests/*.test.ts`)
- `npm run seed:dev` — Seed demo owner, staff, customer & Kirana store (`scripts/seed-dev-accounts.mjs`)
- `npm run seed:week` — Seed 7 days of sample retail/CRM/loyalty/salon records (`scripts/seed-one-week-data.mjs`)

---

## 10. Testing & Verification

Unit tests live in `tests/` (`node:test` + `node:assert/strict`) covering all 14+ phases (`tests/copilot.test.ts` and `tests/phase1-*.test.ts` through `tests/phase14-security-hardening.test.ts`, including static scanning to confirm no server secret names appear in `src/components/`).

Run the verification suite locally:
```bash
npx tsc --noEmit
npm test
npm run lint
npm run build
```
