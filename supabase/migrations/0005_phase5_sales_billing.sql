-- =============================================================================
-- LocalLoop Phase 5 Migration: Sales, POS Billing, Payments & Refunds
-- Run this in Supabase SQL Editor after 0004_phase4_purchases_expenses.sql.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.sale_payment_status AS ENUM (
    'paid',
    'partial_refund',
    'refunded'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 1. Sales (Bills / Invoices)
CREATE TABLE IF NOT EXISTS public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  bill_number text NOT NULL,
  idempotency_key text NOT NULL,
  customer_name text,
  customer_phone_e164 text,
  subtotal_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  discount_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  cogs_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (cogs_amount >= 0),
  payment_method public.payment_method_type NOT NULL DEFAULT 'cash',
  payment_status public.sale_payment_status NOT NULL DEFAULT 'paid',
  notes text,
  cashier_user_id uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  sold_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, bill_number),
  UNIQUE (business_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_sales_business_sold ON public.sales(business_id, sold_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_customer_phone ON public.sales(business_id, customer_phone_e164);

-- 2. Sale Items (Retail products with batch/COGS or Service items)
CREATE TABLE IF NOT EXISTS public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  item_type text NOT NULL DEFAULT 'product' CHECK (item_type IN ('product', 'service')),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  batch_id uuid REFERENCES public.product_batches(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  unit text NOT NULL DEFAULT 'pcs',
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  unit_price numeric(12, 2) NOT NULL CHECK (unit_price >= 0),
  unit_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  line_discount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (line_discount >= 0),
  line_total numeric(12, 2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON public.sale_items(sale_id);

-- 3. Payments (Recorded Cash / UPI / Card / Bank / Other receipts)
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount >= 0),
  payment_method public.payment_method_type NOT NULL DEFAULT 'cash',
  reference_no text,
  received_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_sale ON public.payments(sale_id);

-- 4. Refunds
CREATE TABLE IF NOT EXISTS public.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  payment_method public.payment_method_type NOT NULL DEFAULT 'cash',
  reason text,
  restocked boolean NOT NULL DEFAULT false,
  processed_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  refunded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refunds_sale ON public.refunds(sale_id);

-- 5. Enable Row Level Security
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies
DROP POLICY IF EXISTS "sales_select" ON public.sales;
CREATE POLICY "sales_select" ON public.sales
  FOR SELECT USING (
    public.has_business_permission(business_id, 'can_bill')
    OR public.has_business_permission(business_id, 'can_view_reports')
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "sales_insert" ON public.sales;
CREATE POLICY "sales_insert" ON public.sales
  FOR INSERT WITH CHECK (public.has_business_permission(business_id, 'can_bill'));

DROP POLICY IF EXISTS "sales_update" ON public.sales;
CREATE POLICY "sales_update" ON public.sales
  FOR UPDATE USING (public.has_business_permission(business_id, 'can_bill'))
  WITH CHECK (public.has_business_permission(business_id, 'can_bill'));

DROP POLICY IF EXISTS "sale_items_select" ON public.sale_items;
CREATE POLICY "sale_items_select" ON public.sale_items
  FOR SELECT USING (
    public.has_business_permission(business_id, 'can_bill')
    OR public.has_business_permission(business_id, 'can_view_reports')
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "sale_items_insert" ON public.sale_items;
CREATE POLICY "sale_items_insert" ON public.sale_items
  FOR INSERT WITH CHECK (public.has_business_permission(business_id, 'can_bill'));

DROP POLICY IF EXISTS "payments_select" ON public.payments;
CREATE POLICY "payments_select" ON public.payments
  FOR SELECT USING (
    public.has_business_permission(business_id, 'can_bill')
    OR public.has_business_permission(business_id, 'can_view_reports')
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "payments_insert" ON public.payments;
CREATE POLICY "payments_insert" ON public.payments
  FOR INSERT WITH CHECK (public.has_business_permission(business_id, 'can_bill'));

DROP POLICY IF EXISTS "refunds_manage" ON public.refunds;
CREATE POLICY "refunds_manage" ON public.refunds
  FOR ALL USING (public.has_business_permission(business_id, 'can_bill'))
  WITH CHECK (public.has_business_permission(business_id, 'can_bill'));
