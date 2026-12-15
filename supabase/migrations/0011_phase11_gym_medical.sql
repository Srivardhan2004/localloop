-- =============================================================================
-- LocalLoop Phase 11 Migration: Gym Memberships & Medical Store Compliance
-- Run this in Supabase SQL Editor after 0010_phase10_super_admin.sql.
-- =============================================================================

-- 1. Gym Membership Plans (per gym)
CREATE TABLE IF NOT EXISTS public.gym_membership_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  duration_type text NOT NULL CHECK (duration_type IN ('monthly', 'quarterly', 'yearly', 'custom')),
  duration_days integer NOT NULL CHECK (duration_days >= 1),
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  referral_bonus_days integer NOT NULL DEFAULT 7 CHECK (referral_bonus_days >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gym_plans_business
  ON public.gym_membership_plans(business_id);

DROP TRIGGER IF EXISTS trg_gym_plans_updated_at ON public.gym_membership_plans;
CREATE TRIGGER trg_gym_plans_updated_at
  BEFORE UPDATE ON public.gym_membership_plans
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Gym Memberships
CREATE TABLE IF NOT EXISTS public.gym_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_link_id uuid REFERENCES public.customer_business_links(id) ON DELETE SET NULL,
  plan_id uuid REFERENCES public.gym_membership_plans(id) ON DELETE SET NULL,
  member_name text NOT NULL CHECK (char_length(trim(member_name)) >= 1),
  member_phone_e164 text NOT NULL,
  plan_name text NOT NULL,
  duration_type text NOT NULL DEFAULT 'monthly',
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  end_date date NOT NULL,
  amount_paid numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  payment_method public.payment_method_type NOT NULL DEFAULT 'upi',
  trainer_employee_id uuid REFERENCES public.business_employees(id) ON DELETE SET NULL,
  trainer_name text,
  referred_by_phone_e164 text,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gym_memberships_business
  ON public.gym_memberships(business_id, end_date ASC);
CREATE INDEX IF NOT EXISTS idx_gym_memberships_phone
  ON public.gym_memberships(business_id, member_phone_e164);

DROP TRIGGER IF EXISTS trg_gym_memberships_updated_at ON public.gym_memberships;
CREATE TRIGGER trg_gym_memberships_updated_at
  BEFORE UPDATE ON public.gym_memberships
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Gym Attendance Check-Ins
CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL REFERENCES public.gym_memberships(id) ON DELETE CASCADE,
  member_name text NOT NULL,
  member_phone_e164 text NOT NULL,
  checkin_date date NOT NULL DEFAULT CURRENT_DATE,
  checkin_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  notes text,
  UNIQUE (membership_id, checkin_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_business
  ON public.attendance(business_id, checkin_at DESC);

-- 4. Medical Store Regulatory Metadata (extends public.products without storing patient EHR)
CREATE TABLE IF NOT EXISTS public.medicine_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id uuid NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
  manufacturer text NOT NULL CHECK (char_length(trim(manufacturer)) >= 1),
  composition_generic text,
  schedule_class text NOT NULL DEFAULT 'OTC' CHECK (
    schedule_class IN ('OTC', 'Schedule H', 'Schedule H1', 'Schedule X', 'Restricted')
  ),
  prescription_required boolean NOT NULL DEFAULT false,
  sale_restricted boolean NOT NULL DEFAULT false,
  is_recalled boolean NOT NULL DEFAULT false,
  recall_reason text,
  storage_instructions text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_medicine_metadata_business
  ON public.medicine_metadata(business_id);

DROP TRIGGER IF EXISTS trg_medicine_metadata_updated_at ON public.medicine_metadata;
CREATE TRIGGER trg_medicine_metadata_updated_at
  BEFORE UPDATE ON public.medicine_metadata
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 5. Enable Row Level Security
ALTER TABLE public.gym_membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_metadata ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies
DROP POLICY IF EXISTS "gym_plans_select" ON public.gym_membership_plans;
CREATE POLICY "gym_plans_select" ON public.gym_membership_plans
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "gym_plans_manage" ON public.gym_membership_plans;
CREATE POLICY "gym_plans_manage" ON public.gym_membership_plans
  FOR ALL USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS "gym_memberships_select" ON public.gym_memberships;
CREATE POLICY "gym_memberships_select" ON public.gym_memberships
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "gym_memberships_manage" ON public.gym_memberships;
CREATE POLICY "gym_memberships_manage" ON public.gym_memberships
  FOR ALL USING (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_register_customers')
    OR public.has_business_permission(business_id, 'can_bill')
  )
  WITH CHECK (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_register_customers')
    OR public.has_business_permission(business_id, 'can_bill')
  );

DROP POLICY IF EXISTS "attendance_select" ON public.attendance;
CREATE POLICY "attendance_select" ON public.attendance
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "attendance_manage" ON public.attendance;
CREATE POLICY "attendance_manage" ON public.attendance
  FOR ALL USING (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_manage_appointments')
    OR public.has_business_permission(business_id, 'can_register_customers')
  )
  WITH CHECK (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_manage_appointments')
    OR public.has_business_permission(business_id, 'can_register_customers')
  );

DROP POLICY IF EXISTS "medicine_metadata_select" ON public.medicine_metadata;
CREATE POLICY "medicine_metadata_select" ON public.medicine_metadata
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "medicine_metadata_manage" ON public.medicine_metadata;
CREATE POLICY "medicine_metadata_manage" ON public.medicine_metadata
  FOR ALL USING (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_manage_inventory')
  )
  WITH CHECK (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_manage_inventory')
  );
