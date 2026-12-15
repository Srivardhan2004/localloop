-- =============================================================================
-- LocalLoop Phase 1 Migration: Core Auth, RBAC, Business Foundation & Audit
-- Run this in Supabase SQL Editor or via Supabase CLI migrations.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Enums
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM (
    'super_admin',
    'business_owner',
    'business_employee',
    'customer'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE public.approval_status AS ENUM (
    'pending',
    'approved',
    'rejected',
    'suspended'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE public.employee_status AS ENUM (
    'invited',
    'active',
    'disabled'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. User Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email text,
  phone_e164 text UNIQUE,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_phone ON public.user_profiles(phone_e164);
CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON public.user_profiles(lower(email));

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. User Roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);

-- 5. Business Categories
CREATE TABLE IF NOT EXISTS public.business_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  group_name text NOT NULL,
  description text,
  default_modules jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Businesses
CREATE TABLE IF NOT EXISTS public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.business_categories(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug text NOT NULL UNIQUE,
  description text,
  phone_e164 text NOT NULL,
  email text,
  address text,
  city text,
  state text,
  pincode text,
  logo_url text,
  operating_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  branch_count integer NOT NULL DEFAULT 1 CHECK (branch_count >= 1),
  approval_status public.approval_status NOT NULL DEFAULT 'pending',
  approved_at timestamptz,
  approved_by uuid REFERENCES public.user_profiles(id),
  pilot_mode boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_businesses_owner_id ON public.businesses(owner_id);
CREATE INDEX IF NOT EXISTS idx_businesses_category_id ON public.businesses(category_id);
CREATE INDEX IF NOT EXISTS idx_businesses_approval_status ON public.businesses(approval_status);

DROP TRIGGER IF EXISTS trg_businesses_updated_at ON public.businesses;
CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 7. Business Branches
CREATE TABLE IF NOT EXISTS public.business_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  phone_e164 text,
  is_primary boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_branches_business_id ON public.business_branches(business_id);

DROP TRIGGER IF EXISTS trg_business_branches_updated_at ON public.business_branches;
CREATE TRIGGER trg_business_branches_updated_at
  BEFORE UPDATE ON public.business_branches
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 8. Business Settings
CREATE TABLE IF NOT EXISTS public.business_settings (
  business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
  currency text NOT NULL DEFAULT 'INR',
  tax_enabled boolean NOT NULL DEFAULT false,
  loyalty_enabled boolean NOT NULL DEFAULT true,
  enabled_modules jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_business_settings_updated_at ON public.business_settings;
CREATE TRIGGER trg_business_settings_updated_at
  BEFORE UPDATE ON public.business_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 9. Business Employees (Owner & Staff share business_id with granular permissions)
CREATE TABLE IF NOT EXISTS public.business_employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  role_title text NOT NULL DEFAULT 'Staff',
  permissions jsonb NOT NULL DEFAULT '{
    "can_bill": true,
    "can_scan_qr": true,
    "can_register_customers": true,
    "can_manage_appointments": false,
    "can_manage_inventory": false,
    "can_view_cost_price": false,
    "can_view_reports": false
  }'::jsonb,
  status public.employee_status NOT NULL DEFAULT 'active',
  invited_by uuid REFERENCES public.user_profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_business_employees_business_id ON public.business_employees(business_id);
CREATE INDEX IF NOT EXISTS idx_business_employees_user_id ON public.business_employees(user_id);

DROP TRIGGER IF EXISTS trg_business_employees_updated_at ON public.business_employees;
CREATE TRIGGER trg_business_employees_updated_at
  BEFORE UPDATE ON public.business_employees
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 10. Customers (Global customer profile across multiple participating businesses)
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  normalized_phone text UNIQUE,
  marketing_opt_in boolean NOT NULL DEFAULT false,
  whatsapp_opt_in boolean NOT NULL DEFAULT false,
  email_opt_in boolean NOT NULL DEFAULT false,
  sms_opt_in boolean NOT NULL DEFAULT false,
  referral_code text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 11. Audit Logs (Append-only trail for security & governance)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_business ON public.audit_logs(business_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- 12. Security Helper Functions for RLS
CREATE OR REPLACE FUNCTION public.has_role(target_role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = target_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('super_admin'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.is_business_owner(target_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses
    WHERE id = target_business_id
      AND owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_business_member(target_business_id uuid)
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
    );
$$;

-- 13. Auto-create user_profiles row if user is created via Supabase Auth UI
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name, email, phone_e164)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, 'User'), '@', 1)),
    NEW.email,
    NULLIF(trim(NEW.raw_user_meta_data ->> 'phone_e164'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 14. Enable Row Level Security (RLS) on ALL tables
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 15. RLS Policies

-- user_profiles: self read/update; super_admin read all
DROP POLICY IF EXISTS "user_profiles_select_own_or_admin" ON public.user_profiles;
CREATE POLICY "user_profiles_select_own_or_admin" ON public.user_profiles
  FOR SELECT USING (id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "user_profiles_update_own" ON public.user_profiles;
CREATE POLICY "user_profiles_update_own" ON public.user_profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- user_roles: read own roles or super_admin reads all; NO client-side inserts/updates (server service-role only)
DROP POLICY IF EXISTS "user_roles_select_own_or_admin" ON public.user_roles;
CREATE POLICY "user_roles_select_own_or_admin" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "user_roles_admin_manage" ON public.user_roles;
CREATE POLICY "user_roles_admin_manage" ON public.user_roles
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- business_categories: publicly readable active categories; super_admin manages
DROP POLICY IF EXISTS "business_categories_select_active" ON public.business_categories;
CREATE POLICY "business_categories_select_active" ON public.business_categories
  FOR SELECT USING (is_active = true OR public.is_super_admin());

DROP POLICY IF EXISTS "business_categories_admin_manage" ON public.business_categories;
CREATE POLICY "business_categories_admin_manage" ON public.business_categories
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- businesses: members read own; customers/anon read approved active businesses; owners update own; super_admin manages all
DROP POLICY IF EXISTS "businesses_select_policy" ON public.businesses;
CREATE POLICY "businesses_select_policy" ON public.businesses
  FOR SELECT USING (
    public.is_super_admin()
    OR public.is_business_member(id)
    OR (approval_status = 'approved' AND is_active = true)
  );

DROP POLICY IF EXISTS "businesses_update_owner_or_admin" ON public.businesses;
CREATE POLICY "businesses_update_owner_or_admin" ON public.businesses
  FOR UPDATE USING (public.is_business_owner(id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(id) OR public.is_super_admin());

-- business_branches: business members read; owner/admin manage
DROP POLICY IF EXISTS "business_branches_select_member" ON public.business_branches;
CREATE POLICY "business_branches_select_member" ON public.business_branches
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "business_branches_manage_owner" ON public.business_branches;
CREATE POLICY "business_branches_manage_owner" ON public.business_branches
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

-- business_settings: business members read; owner/admin manage
DROP POLICY IF EXISTS "business_settings_select_member" ON public.business_settings;
CREATE POLICY "business_settings_select_member" ON public.business_settings
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "business_settings_manage_owner" ON public.business_settings;
CREATE POLICY "business_settings_manage_owner" ON public.business_settings
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

-- business_employees: owner manages their business's staff; employee reads own record
DROP POLICY IF EXISTS "business_employees_select_policy" ON public.business_employees;
CREATE POLICY "business_employees_select_policy" ON public.business_employees
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_business_owner(business_id)
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "business_employees_manage_owner" ON public.business_employees;
CREATE POLICY "business_employees_manage_owner" ON public.business_employees
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

-- customers: self read/update; super_admin reads all
DROP POLICY IF EXISTS "customers_select_own_or_admin" ON public.customers;
CREATE POLICY "customers_select_own_or_admin" ON public.customers
  FOR SELECT USING (id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "customers_update_own" ON public.customers;
CREATE POLICY "customers_update_own" ON public.customers
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- audit_logs: super_admin reads all; business owner reads own business logs
DROP POLICY IF EXISTS "audit_logs_select_policy" ON public.audit_logs;
CREATE POLICY "audit_logs_select_policy" ON public.audit_logs
  FOR SELECT USING (
    public.is_super_admin()
    OR (business_id IS NOT NULL AND public.is_business_owner(business_id))
  );

-- 16. Seed Initial Business Categories
INSERT INTO public.business_categories (slug, name, group_name, description, default_modules, sort_order)
VALUES
  (
    'grocery',
    'Grocery / Kirana Store',
    'Retail',
    'Inventory, batches, expiry alerts, supplier purchases, sales & loyalty',
    '{"inventory": true, "batches": true, "expiry": true, "purchases": true, "pos": true, "loyalty": true, "expenses": true}'::jsonb,
    1
  ),
  (
    'supermarket',
    'Supermarket',
    'Retail',
    'Multi-category retail inventory, barcode billing, expiry & supplier management',
    '{"inventory": true, "batches": true, "expiry": true, "purchases": true, "pos": true, "loyalty": true, "expenses": true}'::jsonb,
    2
  ),
  (
    'clothing',
    'Clothing & Apparel',
    'Retail',
    'Size/colour variants, SKU stock, billing, coupons & loyalty',
    '{"inventory": true, "variants": true, "purchases": true, "pos": true, "loyalty": true, "expenses": true}'::jsonb,
    3
  ),
  (
    'salon',
    'Salon & Beauty Parlour',
    'Service',
    'Appointments, service catalog, staff tracking, consumables & visit loyalty',
    '{"services": true, "appointments": true, "staff": true, "consumables": true, "pos": true, "loyalty": true, "expenses": true}'::jsonb,
    4
  ),
  (
    'car_wash',
    'Car Wash & Detailing',
    'Service',
    'Vehicle registration, wash history, staff assignment & reward cards',
    '{"services": true, "vehicles": true, "staff": true, "pos": true, "loyalty": true, "expenses": true}'::jsonb,
    5
  ),
  (
    'gym',
    'Gym & Fitness Centre',
    'Service',
    'Memberships, renewals, attendance, trainers & referral rewards',
    '{"memberships": true, "attendance": true, "staff": true, "pos": true, "loyalty": true, "expenses": true}'::jsonb,
    6
  ),
  (
    'medical',
    'Medical Store / Pharmacy',
    'Healthcare Retail',
    'Batch & expiry tracking, manufacturer records & regulated sale controls',
    '{"inventory": true, "batches": true, "expiry": true, "purchases": true, "pos": true, "pharma_controls": true, "expenses": true}'::jsonb,
    7
  ),
  (
    'electronics',
    'Electronics & General Retail',
    'Retail',
    'SKU inventory, supplier invoices, sales & customer loyalty',
    '{"inventory": true, "purchases": true, "pos": true, "loyalty": true, "expenses": true}'::jsonb,
    8
  ),
  (
    'restaurant_cafe',
    'Restaurant / Cafe / Bakery',
    'Other Local',
    'Fast billing, customer loyalty & daily expense tracking',
    '{"pos": true, "loyalty": true, "expenses": true}'::jsonb,
    9
  )
ON CONFLICT (slug) DO NOTHING;
