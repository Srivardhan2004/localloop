-- =============================================================================
-- LocalLoop Phase 12 Migration: AI Business Assistant Query History
-- Run this in Supabase SQL Editor after 0011_phase11_gym_medical.sql.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ai_assistant_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (char_length(trim(question)) >= 2),
  intent text NOT NULL,
  answer text NOT NULL,
  grounded_facts jsonb NOT NULL DEFAULT '{}'::jsonb,
  engine_mode text NOT NULL DEFAULT 'grounded_sql' CHECK (engine_mode IN ('grounded_sql', 'gemini_grounded')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_assistant_queries_business
  ON public.ai_assistant_queries(business_id, created_at DESC);

ALTER TABLE public.ai_assistant_queries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_queries_select" ON public.ai_assistant_queries;
CREATE POLICY "ai_queries_select" ON public.ai_assistant_queries
  FOR SELECT USING (
    public.is_business_owner(business_id)
    OR public.has_business_permission(business_id, 'can_view_reports')
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "ai_queries_insert" ON public.ai_assistant_queries;
CREATE POLICY "ai_queries_insert" ON public.ai_assistant_queries
  FOR INSERT WITH CHECK (
    (public.is_business_owner(business_id) OR public.has_business_permission(business_id, 'can_view_reports'))
    AND user_id = auth.uid()
  );
