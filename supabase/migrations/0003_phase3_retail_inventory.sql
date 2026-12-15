-- =============================================================================
-- LocalLoop Phase 3 Migration: Retail Inventory, Variants, Batches & Expiry
-- Run this in Supabase SQL Editor after 0002_phase2_business_onboarding_security.sql.
-- =============================================================================

-- 1. Stock Movement Enum
DO $$ BEGIN
  CREATE TYPE public.inventory_movement_type AS ENUM (
    'purchase',
    'manual_add',
    'adjustment_add',
    'adjustment_remove',
    'damaged',
    'returned',
    'expired_writeoff',
    'sale'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Helper function: check whether the current user is the business owner OR
--    an active employee with a specific boolean permission key.
CREATE OR REPLACE FUNCTION public.has_business_permission(
  target_business_id uuid,
  perm_key text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_business_owner(target_business_id)
    OR EXISTS (
      SELECT 1
      FROM public.business_employees
      WHERE business_id = target_business_id
        AND user_id = auth.uid()
        AND status = 'active'
        AND COALESCE((permissions ->> perm_key)::boolean, false) = true
    );
$$;

-- 3. Product Categories (per business)
CREATE TABLE IF NOT EXISTS public.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_product_categories_business
  ON public.product_categories(business_id);

-- 4. Products
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.product_categories(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  sku text,
  barcode text,
  brand text,
  unit text NOT NULL DEFAULT 'pcs',
  description text,
  image_url text,
  has_variants boolean NOT NULL DEFAULT false,
  track_expiry boolean NOT NULL DEFAULT false,
  low_stock_threshold numeric(12, 2) NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_business ON public.products(business_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(business_id, barcode);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products(business_id, sku);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 5. Product Variants (tracks Standard SKU or Clothing Size/Colour variants)
CREATE TABLE IF NOT EXISTS public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_name text NOT NULL DEFAULT 'Standard',
  size text,
  colour text,
  sku text,
  barcode text,
  purchase_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  mrp numeric(12, 2) NOT NULL DEFAULT 0 CHECK (mrp >= 0),
  selling_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_business ON public.product_variants(business_id);

DROP TRIGGER IF EXISTS trg_product_variants_updated_at ON public.product_variants;
CREATE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 6. Product Batches (Batch-wise stock, FEFO expiry, damaged/returned, clearance)
CREATE TABLE IF NOT EXISTS public.product_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  batch_number text NOT NULL DEFAULT 'DEFAULT',
  supplier_name text,
  manufactured_date date,
  expiry_date date,
  purchase_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  mrp numeric(12, 2) NOT NULL DEFAULT 0 CHECK (mrp >= 0),
  selling_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  clearance_price numeric(12, 2) CHECK (clearance_price IS NULL OR clearance_price >= 0),
  clearance_approved boolean NOT NULL DEFAULT false,
  qty_purchased numeric(12, 2) NOT NULL DEFAULT 0 CHECK (qty_purchased >= 0),
  qty_available numeric(12, 2) NOT NULL DEFAULT 0 CHECK (qty_available >= 0),
  qty_reserved numeric(12, 2) NOT NULL DEFAULT 0 CHECK (qty_reserved >= 0),
  qty_damaged numeric(12, 2) NOT NULL DEFAULT 0 CHECK (qty_damaged >= 0),
  qty_returned numeric(12, 2) NOT NULL DEFAULT 0 CHECK (qty_returned >= 0),
  is_blocked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_batches_business ON public.product_batches(business_id);
CREATE INDEX IF NOT EXISTS idx_product_batches_expiry
  ON public.product_batches(business_id, expiry_date ASC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_product_batches_variant ON public.product_batches(variant_id);

DROP TRIGGER IF EXISTS trg_product_batches_updated_at ON public.product_batches;
CREATE TRIGGER trg_product_batches_updated_at
  BEFORE UPDATE ON public.product_batches
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 7. Inventory Movements Ledger
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.product_batches(id) ON DELETE SET NULL,
  movement_type public.inventory_movement_type NOT NULL,
  quantity_delta numeric(12, 2) NOT NULL,
  unit_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  reason text,
  actor_user_id uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_business
  ON public.inventory_movements(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product
  ON public.inventory_movements(product_id);

-- 8. Enable Row Level Security
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

-- 9. RLS Policies (Strict business isolation)

DROP POLICY IF EXISTS "product_categories_select" ON public.product_categories;
CREATE POLICY "product_categories_select" ON public.product_categories
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "product_categories_manage" ON public.product_categories;
CREATE POLICY "product_categories_manage" ON public.product_categories
  FOR ALL USING (public.has_business_permission(business_id, 'can_manage_inventory'))
  WITH CHECK (public.has_business_permission(business_id, 'can_manage_inventory'));

DROP POLICY IF EXISTS "products_select" ON public.products;
CREATE POLICY "products_select" ON public.products
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "products_manage" ON public.products;
CREATE POLICY "products_manage" ON public.products
  FOR ALL USING (public.has_business_permission(business_id, 'can_manage_inventory'))
  WITH CHECK (public.has_business_permission(business_id, 'can_manage_inventory'));

DROP POLICY IF EXISTS "product_variants_select" ON public.product_variants;
CREATE POLICY "product_variants_select" ON public.product_variants
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "product_variants_manage" ON public.product_variants;
CREATE POLICY "product_variants_manage" ON public.product_variants
  FOR ALL USING (public.has_business_permission(business_id, 'can_manage_inventory'))
  WITH CHECK (public.has_business_permission(business_id, 'can_manage_inventory'));

DROP POLICY IF EXISTS "product_batches_select" ON public.product_batches;
CREATE POLICY "product_batches_select" ON public.product_batches
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "product_batches_manage" ON public.product_batches;
CREATE POLICY "product_batches_manage" ON public.product_batches
  FOR ALL USING (public.has_business_permission(business_id, 'can_manage_inventory'))
  WITH CHECK (public.has_business_permission(business_id, 'can_manage_inventory'));

DROP POLICY IF EXISTS "inventory_movements_select" ON public.inventory_movements;
CREATE POLICY "inventory_movements_select" ON public.inventory_movements
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "inventory_movements_insert" ON public.inventory_movements;
CREATE POLICY "inventory_movements_insert" ON public.inventory_movements
  FOR INSERT WITH CHECK (public.has_business_permission(business_id, 'can_manage_inventory'));
