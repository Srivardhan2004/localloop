-- =============================================================================
-- LocalLoop Phase 6 Migration: Shared Customer CRM, Segmentation & Consent
-- Run this in Supabase SQL Editor after 0005_phase5_sales_billing.sql.
-- =============================================================================

-- 1. Customer <-> Business Links (per-business CRM tied to normalized mobile)
CREATE TABLE IF NOT EXISTS public.customer_business_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_user_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  phone_e164 text NOT NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 1),
  email text,
  birthday date,
  total_visits integer NOT NULL DEFAULT 0 CHECK (total_visits >= 0),
  total_spent numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
  first_visit_at timestamptz NOT NULL DEFAULT now(),
  last_visit_at timestamptz,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  marketing_consent boolean NOT NULL DEFAULT false,
  whatsapp_consent boolean NOT NULL DEFAULT false,
  sms_consent boolean NOT NULL DEFAULT false,
  email_consent boolean NOT NULL DEFAULT false,
  consent_updated_at timestamptz,
  is_favourite boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, phone_e164)
);

CREATE INDEX IF NOT EXISTS idx_cbl_business ON public.customer_business_links(business_id);
CREATE INDEX IF NOT EXISTS idx_cbl_phone ON public.customer_business_links(phone_e164);
CREATE INDEX IF NOT EXISTS idx_cbl_customer_user ON public.customer_business_links(customer_user_id);
CREATE INDEX IF NOT EXISTS idx_cbl_last_visit ON public.customer_business_links(business_id, last_visit_at DESC);

DROP TRIGGER IF EXISTS trg_cbl_updated_at ON public.customer_business_links;
CREATE TRIGGER trg_cbl_updated_at
  BEFORE UPDATE ON public.customer_business_links
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Customer Consent Audit Trail
CREATE TABLE IF NOT EXISTS public.customer_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_link_id uuid NOT NULL REFERENCES public.customer_business_links(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('marketing', 'whatsapp', 'sms', 'email')),
  consented boolean NOT NULL,
  source text NOT NULL DEFAULT 'in_store' CHECK (source IN ('in_store', 'customer_portal', 'signup')),
  actor_user_id uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_consents_link ON public.customer_consents(customer_link_id, created_at DESC);

-- 3. Link sales rows to customer_business_links
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS customer_link_id uuid REFERENCES public.customer_business_links(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sales_customer_link ON public.sales(customer_link_id);

-- 4. Auto-link existing in-store customer_business_links when a customer creates an account
CREATE OR REPLACE FUNCTION public.link_customer_account_by_phone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.normalized_phone IS NOT NULL THEN
    UPDATE public.customer_business_links
    SET customer_user_id = NEW.id
    WHERE phone_e164 = NEW.normalized_phone
      AND customer_user_id IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_link_customer_account_by_phone ON public.customers;
CREATE TRIGGER trg_link_customer_account_by_phone
  AFTER INSERT OR UPDATE OF normalized_phone ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.link_customer_account_by_phone();

-- 5. Enable Row Level Security
ALTER TABLE public.customer_business_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_consents ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies
DROP POLICY IF EXISTS "cbl_select_policy" ON public.customer_business_links;
CREATE POLICY "cbl_select_policy" ON public.customer_business_links
  FOR SELECT USING (
    customer_user_id = auth.uid()
    OR public.has_business_permission(business_id, 'can_register_customers')
    OR public.has_business_permission(business_id, 'can_bill')
    OR public.is_business_owner(business_id)
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "cbl_manage_business" ON public.customer_business_links;
CREATE POLICY "cbl_manage_business" ON public.customer_business_links
  FOR INSERT WITH CHECK (
    public.has_business_permission(business_id, 'can_register_customers')
    OR public.has_business_permission(business_id, 'can_bill')
    OR public.is_business_owner(business_id)
  );

DROP POLICY IF EXISTS "cbl_update_policy" ON public.customer_business_links;
CREATE POLICY "cbl_update_policy" ON public.customer_business_links
  FOR UPDATE USING (
    customer_user_id = auth.uid()
    OR public.has_business_permission(business_id, 'can_register_customers')
    OR public.is_business_owner(business_id)
  )
  WITH CHECK (
    customer_user_id = auth.uid()
    OR public.has_business_permission(business_id, 'can_register_customers')
    OR public.is_business_owner(business_id)
  );

DROP POLICY IF EXISTS "customer_consents_select" ON public.customer_consents;
CREATE POLICY "customer_consents_select" ON public.customer_consents
  FOR SELECT USING (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_register_customers')
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.customer_business_links cbl
      WHERE cbl.id = customer_link_id AND cbl.customer_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "customer_consents_insert" ON public.customer_consents;
CREATE POLICY "customer_consents_insert" ON public.customer_consents
  FOR INSERT WITH CHECK (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_register_customers')
    OR EXISTS (
      SELECT 1 FROM public.customer_business_links cbl
      WHERE cbl.id = customer_link_id AND cbl.customer_user_id = auth.uid()
    )
  );
