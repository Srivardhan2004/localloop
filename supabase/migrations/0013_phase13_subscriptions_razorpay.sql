-- =============================================================================
-- LocalLoop Phase 13 Migration: Subscriptions, Invoices & Razorpay Integration
-- Run this in Supabase SQL Editor after 0012_phase12_ai_assistant.sql.
-- =============================================================================

-- 1. Subscription Plans (Super Admin configurable)
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code IN ('starter', 'growth', 'premium')),
  name text NOT NULL,
  monthly_price_inr numeric(12, 2) NOT NULL CHECK (monthly_price_inr >= 0),
  max_branches integer NOT NULL DEFAULT 1 CHECK (max_branches >= 1),
  daily_message_limit integer NOT NULL DEFAULT 500 CHECK (daily_message_limit >= 10),
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_subscription_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER trg_subscription_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

INSERT INTO public.subscription_plans (code, name, monthly_price_inr, max_branches, daily_message_limit, features)
VALUES
  (
    'starter',
    'Starter',
    299,
    1,
    250,
    '["Core inventory & POS billing", "Customer CRM & consent tracking", "Digital QR loyalty card"]'::jsonb
  ),
  (
    'growth',
    'Growth',
    499,
    3,
    500,
    '["Everything in Starter", "Expiry alert centre & clearance", "Salon & Car Wash modules", "WhatsApp/In-App campaigns"]'::jsonb
  ),
  (
    'premium',
    'Premium',
    999,
    10,
    2000,
    '["Everything in Growth", "Gym & Medical Store modules", "AI Business Assistant", "Multi-branch analytics & priority support"]'::jsonb
  )
ON CONFLICT (code) DO NOTHING;

-- 2. Business Subscriptions
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  plan_code text NOT NULL DEFAULT 'pilot',
  plan_name text NOT NULL DEFAULT 'Free Pilot',
  amount_inr numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_inr >= 0),
  status text NOT NULL DEFAULT 'pilot' CHECK (
    status IN ('pilot', 'pending', 'active', 'past_due', 'cancelled', 'expired')
  ),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  razorpay_order_id text,
  razorpay_payment_id text,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_business
  ON public.subscriptions(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscriptions_order
  ON public.subscriptions(razorpay_order_id);

DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Subscription Invoices
CREATE TABLE IF NOT EXISTS public.subscription_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  invoice_number text NOT NULL UNIQUE,
  amount_inr numeric(12, 2) NOT NULL CHECK (amount_inr >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'pending', 'failed', 'refunded')),
  payment_method text DEFAULT 'razorpay',
  razorpay_order_id text,
  razorpay_payment_id text,
  failure_reason text,
  issued_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_invoices_business
  ON public.subscription_invoices(business_id, issued_at DESC);

-- 4. Enable RLS
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_invoices ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies
DROP POLICY IF EXISTS "subscription_plans_select" ON public.subscription_plans;
CREATE POLICY "subscription_plans_select" ON public.subscription_plans
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "subscription_plans_admin" ON public.subscription_plans;
CREATE POLICY "subscription_plans_admin" ON public.subscription_plans
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "subscriptions_select" ON public.subscriptions;
CREATE POLICY "subscriptions_select" ON public.subscriptions
  FOR SELECT USING (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "subscriptions_manage" ON public.subscriptions;
CREATE POLICY "subscriptions_manage" ON public.subscriptions
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "subscription_invoices_select" ON public.subscription_invoices;
CREATE POLICY "subscription_invoices_select" ON public.subscription_invoices
  FOR SELECT USING (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "subscription_invoices_admin" ON public.subscription_invoices;
CREATE POLICY "subscription_invoices_admin" ON public.subscription_invoices
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
