-- =============================================================================
-- LocalLoop Phase 9 Migration: Customer Notifications & Marketing
-- Run this in Supabase SQL Editor after 0008_phase8_salon_carwash.sql.
-- =============================================================================

-- 1. Marketing Campaigns
CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  campaign_type text NOT NULL CHECK (
    campaign_type IN (
      'discount_coupon',
      'festival_offer',
      'birthday_offer',
      'clearance_offer',
      'appointment_reminder',
      'renewal_reminder',
      'loyalty_reward',
      'reengagement'
    )
  ),
  channel text NOT NULL CHECK (channel IN ('in_app', 'whatsapp', 'sms', 'email')),
  target_segment text NOT NULL DEFAULT 'all_opted_in' CHECK (
    target_segment IN (
      'all_opted_in',
      'new',
      'regular',
      'returning',
      'frequent',
      'high_value',
      'inactive',
      'birthday_month'
    )
  ),
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code text,
  template_key text,
  message_body text NOT NULL CHECK (char_length(trim(message_body)) >= 5),
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('draft', 'sent', 'cancelled')),
  eligible_count integer NOT NULL DEFAULT 0 CHECK (eligible_count >= 0),
  sent_count integer NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  skipped_no_consent_count integer NOT NULL DEFAULT 0 CHECK (skipped_no_consent_count >= 0),
  created_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_business
  ON public.marketing_campaigns(business_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_marketing_campaigns_updated_at ON public.marketing_campaigns;
CREATE TRIGGER trg_marketing_campaigns_updated_at
  BEFORE UPDATE ON public.marketing_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Message Delivery Logs
CREATE TABLE IF NOT EXISTS public.message_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
  customer_link_id uuid NOT NULL REFERENCES public.customer_business_links(id) ON DELETE CASCADE,
  customer_name text NOT NULL,
  phone_e164 text NOT NULL,
  email text,
  channel text NOT NULL CHECK (channel IN ('in_app', 'whatsapp', 'sms', 'email')),
  delivery_status text NOT NULL DEFAULT 'delivered' CHECK (
    delivery_status IN (
      'queued',
      'delivered',
      'simulated_external',
      'failed',
      'skipped_no_consent',
      'unsubscribed'
    )
  ),
  provider_note text,
  rendered_message text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_message_logs_campaign
  ON public.message_logs(campaign_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_message_logs_business_sent
  ON public.message_logs(business_id, sent_at DESC);

-- 3. In-App Notifications (Customer Inbox & Offer Alerts)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_link_id uuid REFERENCES public.customer_business_links(id) ON DELETE CASCADE,
  customer_user_id uuid REFERENCES public.customers(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL,
  notification_type text NOT NULL DEFAULT 'offer' CHECK (
    notification_type IN (
      'offer',
      'loyalty_reward',
      'appointment_reminder',
      'renewal_reminder',
      'clearance',
      'system'
    )
  ),
  title text NOT NULL,
  body text NOT NULL,
  coupon_code text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_customer_user
  ON public.notifications(customer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_customer_link
  ON public.notifications(customer_link_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_business
  ON public.notifications(business_id, created_at DESC);

-- 4. Enable Row Level Security
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies
DROP POLICY IF EXISTS "marketing_campaigns_select" ON public.marketing_campaigns;
CREATE POLICY "marketing_campaigns_select" ON public.marketing_campaigns
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "marketing_campaigns_manage" ON public.marketing_campaigns;
CREATE POLICY "marketing_campaigns_manage" ON public.marketing_campaigns
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "message_logs_select" ON public.message_logs;
CREATE POLICY "message_logs_select" ON public.message_logs
  FOR SELECT USING (public.is_business_member(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "message_logs_manage" ON public.message_logs;
CREATE POLICY "message_logs_manage" ON public.message_logs
  FOR ALL USING (public.is_business_owner(business_id) OR public.is_super_admin())
  WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "notifications_select" ON public.notifications;
CREATE POLICY "notifications_select" ON public.notifications
  FOR SELECT USING (
    customer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.customer_business_links cbl
      WHERE cbl.id = notifications.customer_link_id
        AND cbl.customer_user_id = auth.uid()
    )
    OR public.is_business_member(business_id)
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "notifications_update_customer" ON public.notifications;
CREATE POLICY "notifications_update_customer" ON public.notifications
  FOR UPDATE USING (
    customer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.customer_business_links cbl
      WHERE cbl.id = notifications.customer_link_id
        AND cbl.customer_user_id = auth.uid()
    )
    OR public.is_business_owner(business_id)
  )
  WITH CHECK (
    customer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.customer_business_links cbl
      WHERE cbl.id = notifications.customer_link_id
        AND cbl.customer_user_id = auth.uid()
    )
    OR public.is_business_owner(business_id)
  );

DROP POLICY IF EXISTS "notifications_insert_business" ON public.notifications;
CREATE POLICY "notifications_insert_business" ON public.notifications
  FOR INSERT WITH CHECK (public.is_business_owner(business_id) OR public.is_super_admin());
