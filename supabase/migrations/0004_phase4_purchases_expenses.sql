-- =============================================================================
-- LocalLoop Phase 4 Migration: Suppliers, Purchase Invoices, Payments & Expenses
-- Run this in Supabase SQL Editor after 0003_phase3_retail_inventory.sql.
-- =============================================================================

-- 1. Payment Status & Method Enums
DO $$ BEGIN
  CREATE TYPE public.purchase_payment_status AS ENUM (
    'unpaid',
    'partial',
    'paid'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_method_type AS ENUM (
    'cash',
    'upi',
    'card',
    'bank_transfer',
    'other'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  contact_person text,
  phone_e164 text,
  email text,
  gstin text,
  address text,
  notes text,
  outstanding_balance numeric(12, 2) NOT NULL DEFAULT 0 CHECK (outstanding_balance >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_business ON public.suppliers(business_id);

DROP TRIGGER IF EXISTS trg_suppliers_updated_at ON public.suppliers;
CREATE TRIGGER trg_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Purchases (Supplier Invoices)
CREATE TABLE IF NOT EXISTS public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  subtotal_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  tax_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  payment_status public.purchase_payment_status NOT NULL DEFAULT 'unpaid',
  notes text,
  created_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_business ON public.purchases(business_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON public.purchases(supplier_id);

DROP TRIGGER IF EXISTS trg_purchases_updated_at ON public.purchases;
CREATE TRIGGER trg_purchases_updated_at
  BEFORE UPDATE ON public.purchases
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Purchase Items
CREATE TABLE IF NOT EXISTS public.purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  batch_id uuid REFERENCES public.product_batches(id) ON DELETE SET NULL,
  batch_number text NOT NULL DEFAULT 'BATCH-01',
  expiry_date date,
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12, 2) NOT NULL CHECK (unit_cost >= 0),
  line_total numeric(12, 2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON public.purchase_items(purchase_id);

-- 5. Supplier Payments
CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  purchase_id uuid REFERENCES public.purchases(id) ON DELETE SET NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  payment_method public.payment_method_type NOT NULL DEFAULT 'cash',
  reference_no text,
  paid_at date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  recorded_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_supplier_payments_business ON public.supplier_payments(business_id, paid_at DESC);

-- 6. Expense Categories (per business)
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_expense_categories_business ON public.expense_categories(business_id);

-- 7. Expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  category_id uuid REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method public.payment_method_type NOT NULL DEFAULT 'cash',
  reference_no text,
  notes text,
  recorded_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_business ON public.expenses(business_id, expense_date DESC);

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 8. Enable Row Level Security
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- 9. Strict Business-Owner / Admin RLS Policies (financial data restricted from staff by default)
DROP POLICY IF EXISTS "suppliers_owner_manage" ON public.suppliers;
CREATE POLICY "suppliers_owner_manage" ON public.suppliers
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "purchases_owner_manage" ON public.purchases;
CREATE POLICY "purchases_owner_manage" ON public.purchases
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "purchase_items_owner_manage" ON public.purchase_items;
CREATE POLICY "purchase_items_owner_manage" ON public.purchase_items
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "supplier_payments_owner_manage" ON public.supplier_payments;
CREATE POLICY "supplier_payments_owner_manage" ON public.supplier_payments
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "expense_categories_owner_manage" ON public.expense_categories;
CREATE POLICY "expense_categories_owner_manage" ON public.expense_categories
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "expenses_owner_manage" ON public.expenses;
CREATE POLICY "expenses_owner_manage" ON public.expenses
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());
