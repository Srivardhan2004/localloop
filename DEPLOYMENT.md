# LocalLoop — Production Deployment & Operations Guide

## 1. Architecture Summary

- **Frontend & APIs:** Next.js 16 (App Router + Turbopack + Server Components)
- **Database, Auth & RLS:** Supabase Cloud PostgreSQL with strict Row Level Security (`is_business_owner`, `has_business_permission`, `is_super_admin`, `customer_user_id = auth.uid()`)
- **PWA Ready:** Responsive Web App with `src/app/manifest.ts` and `src/app/icon.svg`

---

## 2. Database Migrations (Run in Exact Order)

Execute each file inside **Supabase Dashboard → SQL Editor**:

1. `supabase/migrations/0001_phase1_core_auth_rbac.sql`
2. `supabase/migrations/0002_phase2_business_onboarding_security.sql`
3. `supabase/migrations/0003_phase3_retail_inventory.sql`
4. `supabase/migrations/0004_phase4_purchases_expenses.sql`
5. `supabase/migrations/0005_phase5_sales_billing.sql`
6. `supabase/migrations/0006_phase6_customer_crm.sql`
7. `supabase/migrations/0007_phase7_loyalty_qr_coupons.sql`
8. `supabase/migrations/0008_phase8_salon_carwash.sql`
9. `supabase/migrations/0009_phase9_marketing_notifications.sql`
10. `supabase/migrations/0010_phase10_super_admin.sql`
11. `supabase/migrations/0011_phase11_gym_medical.sql`
12. `supabase/migrations/0012_phase12_ai_assistant.sql`
13. `supabase/migrations/0013_phase13_subscriptions_razorpay.sql`

---

## 3. Environment Variables (`.env.local` / Vercel Project Settings)

### Required
- `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase publishable/anon key
- `SUPABASE_SERVICE_ROLE_KEY` — Server-only secret key (never expose in `NEXT_PUBLIC_*`)

### Optional Integrations (Pilot Mode Works Without These)
- `LOYALTY_QR_SECRET` — HMAC secret for signing customer QR tokens (defaults safely per environment if unset; set a fixed random 32+ char string in production)
- `GEMINI_API_KEY` — Enables conversational Gemini formatting in Phase 12 AI Business Assistant
- `ALLOW_PAID_CHECKOUT` — Set `"true"` only when leaving Free Pilot Mode
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_WEBHOOK_SECRET`
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`

---

## 4. Vercel Deployment Checklist

1. Import repository in Vercel and configure all **Required** environment variables.
2. Run `npm run build` locally to confirm zero TypeScript or bundle errors.
3. After deploying, hit `/api/health` and verify `"ok": true` and `"databaseReady": true`.
4. If paid billing is enabled later, point Razorpay Webhooks to `https://<your-domain>/api/webhooks/razorpay` for `payment.captured`, `order.paid`, and `payment.failed`.

---

## 5. Backup, Export & Security Controls

- **Database Backups:** Enable Supabase daily automated backups / Point-in-Time Recovery (PITR) before scaling production merchants.
- **Merchant Self-Service Backup:** Business owners can export a JSON backup of their business records from `/vendor/settings` (`GET /api/vendor/export`).
- **Account Deactivation:** Vendors and customers can deactivate their accounts and revoke marketing consents via `POST /api/account/delete`.
- **HTTP Headers & Rate Limiting:** Security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) and sliding-window rate limits are enforced on login, registration, AI queries, and QR scans.
