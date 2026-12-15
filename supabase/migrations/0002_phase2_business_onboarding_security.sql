-- =============================================================================
-- LocalLoop Phase 2 Migration: Business Onboarding Security & Approval Metadata
-- Run this in Supabase SQL Editor after 0001_phase1_core_auth_rbac.sql.
-- =============================================================================

-- 1. Add optional rejection/suspension reason for Super Admin governance
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS rejection_reason text;

-- 2. Prevent non-super-admin clients from altering approval_status or pilot_mode
--    even if they call Supabase REST directly with their JWT.
CREATE OR REPLACE FUNCTION public.guard_business_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role / SQL Editor (auth.uid() IS NULL) or verified super_admin
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.pilot_mode IS DISTINCT FROM OLD.pilot_mode
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
      RAISE EXCEPTION 'Only Super Admin may modify business approval status or pilot mode.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_business_admin_fields ON public.businesses;
CREATE TRIGGER trg_guard_business_admin_fields
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.guard_business_admin_fields();
