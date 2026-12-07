-- VibeFlow V3: Complete RLS coverage & schema alignment
-- Apply after 002_v2_party_realtime.sql

-- 1. Enable RLS on remaining operational/admin tables
ALTER TABLE public.api_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playback_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No direct client read api_usage_logs" ON public.api_usage_logs;
CREATE POLICY "No direct client read api_usage_logs" ON public.api_usage_logs FOR SELECT USING (false);

DROP POLICY IF EXISTS "No direct client read playback_errors" ON public.playback_errors;
CREATE POLICY "No direct client read playback_errors" ON public.playback_errors FOR SELECT USING (false);

DROP POLICY IF EXISTS "No direct client read platform_settings" ON public.platform_settings;
CREATE POLICY "No direct client read platform_settings" ON public.platform_settings FOR SELECT USING (false);

-- 2. Protect secret host_token column from anon/authenticated direct SELECTs
REVOKE SELECT (host_token) ON public.party_sessions FROM anon, authenticated;

-- 3. Align guests table (party_participants) with explicit device_id column
ALTER TABLE public.party_participants
  ADD COLUMN IF NOT EXISTS device_id TEXT;

UPDATE public.party_participants
  SET device_id = participant_token
  WHERE device_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_party_participants_device
  ON public.party_participants(session_id, device_id);
