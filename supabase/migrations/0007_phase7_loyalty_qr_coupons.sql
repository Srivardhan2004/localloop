-- =============================================================================
-- LocalLoop Phase 7 Migration: Loyalty Programs, Digital QR Cards & Coupons
-- Run this in Supabase SQL Editor after 0006_phase6_customer_crm.sql.
-- =============================================================================

-- 1. Loyalty Programs (configurable per business)
CREATE TABLE IF NOT EXISTS public.loyalty_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  program_type text NOT NULL CHECK (program_type IN ('visit_based', 'points_based', 'spend_milestone')),
  visits_required integer NOT NULL DEFAULT 10 CHECK (visits_required >= 1),
  points_per_100 numeric(8, 2) NOT NULL DEFAULT 1 CHECK (points_per_100 >= 0),
  points_to_redeem integer NOT NULL DEFAULT 10 CHECK (points_to_redeem >= 1),
  spend_milestone_amount numeric(12, 2) NOT NULL DEFAULT 2000 CHECK (spend_milestone_amount >= 0),
  min_spend_per_visit numeric(12, 2) NOT NULL DEFAULT 50 CHECK (min_spend_per_visit >= 0),
  reward_type text NOT NULL CHECK (reward_type IN ('free_service', 'free_product', 'percentage_discount', 'fixed_discount')),
  reward_title text NOT NULL,
  reward_value numeric(12, 2) NOT NULL DEFAULT 0 CHECK (reward_value >= 0),
  reward_expiry_days integer CHECK (reward_expiry_days IS NULL OR reward_expiry_days >= 1),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id)
);

DROP TRIGGER IF EXISTS trg_loyalty_programs_updated_at ON public.loyalty_programs;
CREATE TRIGGER trg_loyalty_programs_updated_at
  BEFORE UPDATE ON public.loyalty_programs
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Loyalty Cards (1 per business <-> customer_business_link)
CREATE TABLE IF NOT EXISTS public.loyalty_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_link_id uuid NOT NULL REFERENCES public.customer_business_links(id) ON DELETE CASCADE,
  program_id uuid REFERENCES public.loyalty_programs(id) ON DELETE SET NULL,
  card_code text NOT NULL UNIQUE,
  current_visits integer NOT NULL DEFAULT 0 CHECK (current_visits >= 0),
  lifetime_visits integer NOT NULL DEFAULT 0 CHECK (lifetime_visits >= 0),
  points_balance integer NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  lifetime_points integer NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
  last_credited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, customer_link_id)
);

CREATE INDEX IF NOT EXISTS idx_loyalty_cards_business ON public.loyalty_cards(business_id);
CREATE INDEX IF NOT EXISTS idx_loyalty_cards_link ON public.loyalty_cards(customer_link_id);

DROP TRIGGER IF EXISTS trg_loyalty_cards_updated_at ON public.loyalty_cards;
CREATE TRIGGER trg_loyalty_cards_updated_at
  BEFORE UPDATE ON public.loyalty_cards
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Loyalty Transactions (immutable ledger preventing duplicate sale credits)
CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  card_id uuid NOT NULL REFERENCES public.loyalty_cards(id) ON DELETE CASCADE,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  tx_type text NOT NULL CHECK (tx_type IN ('earn_sale', 'earn_qr_visit', 'unlock_reward', 'redeem_reward', 'reversal')),
  visits_delta integer NOT NULL DEFAULT 0,
  points_delta integer NOT NULL DEFAULT 0,
  notes text,
  actor_user_id uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_card ON public.loyalty_transactions(card_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_loyalty_tx_unique_sale_earn
  ON public.loyalty_transactions(business_id, sale_id)
  WHERE sale_id IS NOT NULL AND tx_type = 'earn_sale';

-- 4. Unlocked Rewards & Redemptions
CREATE TABLE IF NOT EXISTS public.rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  card_id uuid NOT NULL REFERENCES public.loyalty_cards(id) ON DELETE CASCADE,
  customer_link_id uuid NOT NULL REFERENCES public.customer_business_links(id) ON DELETE CASCADE,
  title text NOT NULL,
  reward_type text NOT NULL,
  reward_value numeric(12, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'redeemed', 'expired')),
  expires_at timestamptz,
  redeemed_at timestamptz,
  redeemed_sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  redeemed_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rewards_card_status ON public.rewards(card_id, status);

-- 5. Coupons & Redemptions
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  code text NOT NULL,
  title text NOT NULL,
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value numeric(12, 2) NOT NULL CHECK (discount_value > 0),
  min_order_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount numeric(12, 2) CHECK (max_discount_amount IS NULL OR max_discount_amount > 0),
  max_redemptions integer CHECK (max_redemptions IS NULL OR max_redemptions >= 1),
  per_customer_limit integer NOT NULL DEFAULT 1 CHECK (per_customer_limit >= 1),
  times_redeemed integer NOT NULL DEFAULT 0 CHECK (times_redeemed >= 0),
  valid_from date,
  valid_until date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, code)
);

CREATE INDEX IF NOT EXISTS idx_coupons_business ON public.coupons(business_id, is_active);

DROP TRIGGER IF EXISTS trg_coupons_updated_at ON public.coupons;
CREATE TRIGGER trg_coupons_updated_at
  BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  customer_link_id uuid REFERENCES public.customer_business_links(id) ON DELETE SET NULL,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  discount_applied numeric(12, 2) NOT NULL CHECK (discount_applied >= 0),
  redeemed_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (coupon_id, sale_id)
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON public.coupon_redemptions(coupon_id, customer_link_id);

-- 6. Optional coupon metadata on sales
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS coupon_code text;

-- 7. Enable Row Level Security
ALTER TABLE public.loyalty_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- 8. RLS Policies (Strict business & customer isolation)
DROP POLICY IF EXISTS "loyalty_programs_select" ON public.loyalty_programs;
CREATE POLICY "loyalty_programs_select" ON public.loyalty_programs
  FOR SELECT USING (
    public.is_business_member(business_id)
    OR public.is_super_admin()
    OR (is_active = true)
  );

DROP POLICY IF EXISTS "loyalty_programs_manage" ON public.loyalty_programs;
CREATE POLICY "loyalty_programs_manage" ON public.loyalty_programs
  FOR ALL USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS "loyalty_cards_select" ON public.loyalty_cards;
CREATE POLICY "loyalty_cards_select" ON public.loyalty_cards
  FOR SELECT USING (
    public.is_business_member(business_id)
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.customer_business_links cbl
      WHERE cbl.id = customer_link_id AND cbl.customer_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "loyalty_transactions_select" ON public.loyalty_transactions;
CREATE POLICY "loyalty_transactions_select" ON public.loyalty_transactions
  FOR SELECT USING (
    public.is_business_member(business_id)
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.loyalty_cards lc
      JOIN public.customer_business_links cbl ON cbl.id = lc.customer_link_id
      WHERE lc.id = card_id AND cbl.customer_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "rewards_select" ON public.rewards;
CREATE POLICY "rewards_select" ON public.rewards
  FOR SELECT USING (
    public.is_business_member(business_id)
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.customer_business_links cbl
      WHERE cbl.id = customer_link_id AND cbl.customer_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "coupons_select" ON public.coupons;
CREATE POLICY "coupons_select" ON public.coupons
  FOR SELECT USING (
    public.is_business_member(business_id)
    OR public.is_super_admin()
    OR (is_active = true)
  );

DROP POLICY IF EXISTS "coupons_manage" ON public.coupons;
CREATE POLICY "coupons_manage" ON public.coupons
  FOR ALL USING (public.is_business_owner(business_id))
  WITH CHECK (public.is_business_owner(business_id));

DROP POLICY IF EXISTS "coupon_redemptions_select" ON public.coupon_redemptions;
CREATE POLICY "coupon_redemptions_select" ON public.coupon_redemptions
  FOR SELECT USING (
    public.is_business_member(business_id)
    OR public.is_super_admin()
  );
