-- =============================================================================
-- LocalLoop Phase 10 Migration: Super Admin Monitoring, Support Tickets & Config
-- Run this in Supabase SQL Editor after 0009_phase9_marketing_notifications.sql.
-- =============================================================================

-- 1. Support Tickets (Business Owner & Customer support queue for Super Admin)
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
  subject text NOT NULL CHECK (char_length(trim(subject)) >= 3),
  description text NOT NULL CHECK (char_length(trim(description)) >= 5),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'closed')),
  admin_notes text,
  resolved_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status
  ON public.support_tickets(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_reporter
  ON public.support_tickets(reporter_user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_support_tickets_updated_at ON public.support_tickets;
CREATE TRIGGER trg_support_tickets_updated_at
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Platform Settings (Global feature/pilot configuration)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  description text,
  updated_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (key, value, description)
VALUES
  (
    'pilot_config',
    '{"pilot_enabled": true, "auto_approve_businesses": false, "default_daily_message_limit": 500, "require_admin_approval": true}'::jsonb,
    'Global pilot launch flags and messaging limits'
  )
ON CONFLICT (key) DO NOTHING;

-- 3. Enable RLS
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies
DROP POLICY IF EXISTS "support_tickets_select" ON public.support_tickets;
CREATE POLICY "support_tickets_select" ON public.support_tickets
  FOR SELECT USING (
    reporter_user_id = auth.uid()
    OR (business_id IS NOT NULL AND public.is_business_owner(business_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "support_tickets_insert" ON public.support_tickets;
CREATE POLICY "support_tickets_insert" ON public.support_tickets
  FOR INSERT WITH CHECK (reporter_user_id = auth.uid());

DROP POLICY IF EXISTS "support_tickets_admin_update" ON public.support_tickets;
CREATE POLICY "support_tickets_admin_update" ON public.support_tickets
  FOR UPDATE USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "platform_settings_select" ON public.platform_settings;
CREATE POLICY "platform_settings_select" ON public.platform_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "platform_settings_manage" ON public.platform_settings;
CREATE POLICY "platform_settings_manage" ON public.platform_settings
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
