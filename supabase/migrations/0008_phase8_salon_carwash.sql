-- =============================================================================
-- LocalLoop Phase 8 Migration: Salon & Car Wash Modules
-- Run this in Supabase SQL Editor after 0007_phase7_loyalty_qr_coupons.sql.
-- =============================================================================

-- 1. Service Catalogue (Salon treatments, Car Wash packages, Repair services)
CREATE TABLE IF NOT EXISTS public.service_catalogue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  category text NOT NULL DEFAULT 'General',
  vehicle_type text,
  duration_minutes integer NOT NULL DEFAULT 30 CHECK (duration_minutes >= 5),
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  consumable_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (consumable_cost >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_catalogue_business ON public.service_catalogue(business_id);

DROP TRIGGER IF EXISTS trg_service_catalogue_updated_at ON public.service_catalogue;
CREATE TRIGGER trg_service_catalogue_updated_at
  BEFORE UPDATE ON public.service_catalogue
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Vehicles (Car Wash & Detailing registry)
CREATE TABLE IF NOT EXISTS public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_link_id uuid REFERENCES public.customer_business_links(id) ON DELETE SET NULL,
  customer_phone_e164 text NOT NULL,
  customer_name text NOT NULL,
  registration_number text NOT NULL,
  vehicle_model text NOT NULL,
  vehicle_type text NOT NULL DEFAULT 'Hatchback',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, registration_number)
);

CREATE INDEX IF NOT EXISTS idx_vehicles_business ON public.vehicles(business_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_phone ON public.vehicles(business_id, customer_phone_e164);

DROP TRIGGER IF EXISTS trg_vehicles_updated_at ON public.vehicles;
CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Appointments (Salon & Service bookings)
CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  customer_link_id uuid REFERENCES public.customer_business_links(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone_e164 text NOT NULL,
  service_id uuid REFERENCES public.service_catalogue(id) ON DELETE SET NULL,
  service_name text NOT NULL,
  staff_employee_id uuid REFERENCES public.business_employees(id) ON DELETE SET NULL,
  staff_name text,
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled', 'no_show')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appointments_business ON public.appointments(business_id, scheduled_at ASC);

DROP TRIGGER IF EXISTS trg_appointments_updated_at ON public.appointments;
CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Service Records (Completed washes & salon services, staff revenue, feedback)
CREATE TABLE IF NOT EXISTS public.service_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.business_branches(id) ON DELETE SET NULL,
  service_id uuid REFERENCES public.service_catalogue(id) ON DELETE SET NULL,
  service_name text NOT NULL,
  customer_link_id uuid REFERENCES public.customer_business_links(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone_e164 text NOT NULL,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  vehicle_registration text,
  staff_employee_id uuid REFERENCES public.business_employees(id) ON DELETE SET NULL,
  staff_name text,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  service_price numeric(12, 2) NOT NULL CHECK (service_price >= 0),
  consumable_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (consumable_cost >= 0),
  payment_method public.payment_method_type NOT NULL DEFAULT 'cash',
  feedback_rating integer CHECK (feedback_rating IS NULL OR (feedback_rating >= 1 AND feedback_rating <= 5)),
  feedback_notes text,
  performed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_records_business ON public.service_records(business_id, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_records_vehicle ON public.service_records(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_service_records_staff ON public.service_records(staff_employee_id);

-- 5. Service Consumables (shampoo, wax, chemicals)
CREATE TABLE IF NOT EXISTS public.service_consumables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  item_name text NOT NULL,
  unit text NOT NULL DEFAULT 'unit',
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  purchase_cost numeric(12, 2) NOT NULL CHECK (purchase_cost >= 0),
  purchased_at date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_consumables_business ON public.service_consumables(business_id, purchased_at DESC);

-- 6. Enable Row Level Security
ALTER TABLE public.service_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_consumables ENABLE ROW LEVEL SECURITY;

-- 7. RLS Policies
DROP POLICY IF EXISTS "service_catalogue_select" ON public.service_catalogue;
CREATE POLICY "service_catalogue_select" ON public.service_catalogue
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "service_catalogue_manage" ON public.service_catalogue;
CREATE POLICY "service_catalogue_manage" ON public.service_catalogue
  FOR ALL USING (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments'))
  WITH CHECK (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments'));

DROP POLICY IF EXISTS "vehicles_select" ON public.vehicles;
CREATE POLICY "vehicles_select" ON public.vehicles
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "vehicles_manage" ON public.vehicles;
CREATE POLICY "vehicles_manage" ON public.vehicles
  FOR ALL USING (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments') OR public.has_business_permission(business_id, 'can_bill'))
  WITH CHECK (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments') OR public.has_business_permission(business_id, 'can_bill'));

DROP POLICY IF EXISTS "appointments_select" ON public.appointments;
CREATE POLICY "appointments_select" ON public.appointments
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "appointments_manage" ON public.appointments;
CREATE POLICY "appointments_manage" ON public.appointments
  FOR ALL USING (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments'))
  WITH CHECK (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments'));

DROP POLICY IF EXISTS "service_records_select" ON public.service_records;
CREATE POLICY "service_records_select" ON public.service_records
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "service_records_manage" ON public.service_records;
CREATE POLICY "service_records_manage" ON public.service_records
  FOR ALL USING (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments') OR public.has_business_permission(business_id, 'can_bill'))
  WITH CHECK (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_manage_appointments') OR public.has_business_permission(business_id, 'can_bill'));

DROP POLICY IF EXISTS "service_consumables_manage" ON public.service_consumables;
CREATE POLICY "service_consumables_manage" ON public.service_consumables
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());
