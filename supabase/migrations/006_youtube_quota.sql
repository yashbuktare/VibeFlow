-- VibeFlow Phase 2: YouTube Daily Quota Ledger (RLS protected)

CREATE TABLE IF NOT EXISTS public.youtube_quota_daily (
  usage_date date PRIMARY KEY DEFAULT CURRENT_DATE,
  units_used integer NOT NULL DEFAULT 0,
  daily_limit integer NOT NULL DEFAULT 10000,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.youtube_quota_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "youtube_quota_service_all" ON public.youtube_quota_daily;
CREATE POLICY "youtube_quota_service_all"
  ON public.youtube_quota_daily
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
