-- VibeFlow V2: Persistent Party State, Games, Reactions, Recaps, Moderation, & Hardened RLS
-- Apply after 001_initial_schema.sql

-- 1. Extend users with retention, plan tier, and host stats
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'pro')),
  ADD COLUMN IF NOT EXISTS rooms_hosted_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS streak_state JSONB NOT NULL DEFAULT '{"currentStreak":0,"lastPartyDate":null}'::jsonb;

-- 2. Extend party_sessions (rooms) with occasion packs, host token, provider, crossfade & status
ALTER TABLE public.party_sessions
  ADD COLUMN IF NOT EXISTS occasion TEXT NOT NULL DEFAULT 'house-party',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  ADD COLUMN IF NOT EXISTS host_token TEXT,
  ADD COLUMN IF NOT EXISTS host_music_provider TEXT NOT NULL DEFAULT 'youtube' CHECK (host_music_provider IN ('youtube', 'spotify', 'apple', 'preview')),
  ADD COLUMN IF NOT EXISTS skip_threshold_pct INT NOT NULL DEFAULT 40 CHECK (skip_threshold_pct BETWEEN 20 AND 90),
  ADD COLUMN IF NOT EXISTS crossfade_sec INT NOT NULL DEFAULT 4 CHECK (crossfade_sec BETWEEN 0 AND 12),
  ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ;

-- 3. Extend party_participants (guests) with moderation ban flag & device_id alias clarity
ALTER TABLE public.party_participants
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Extend shared_queues (queue_items) with dedication, skip votes & played timestamp
ALTER TABLE public.shared_queues
  ADD COLUMN IF NOT EXISTS dedication TEXT,
  ADD COLUMN IF NOT EXISTS skip_votes_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS played_at TIMESTAMPTZ;

-- 5. Extend votes to support 'up', 'down', and 'skip' cleanly
ALTER TABLE public.votes
  DROP CONSTRAINT IF EXISTS votes_queue_item_id_voter_identifier_key;

ALTER TABLE public.votes
  ADD COLUMN IF NOT EXISTS vote_type TEXT NOT NULL DEFAULT 'up' CHECK (vote_type IN ('up', 'down', 'skip'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_item_voter_type
  ON public.votes(queue_item_id, voter_identifier, vote_type);

-- 6. Reactions table (durable + Supabase Realtime)
CREATE TABLE IF NOT EXISTS public.reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.party_sessions(id) ON DELETE CASCADE,
  guest_id UUID REFERENCES public.party_participants(id) ON DELETE SET NULL,
  voter_identifier TEXT NOT NULL,
  sender_name TEXT NOT NULL DEFAULT 'Guest',
  emoji TEXT NOT NULL DEFAULT '🔥',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reactions_session_created
  ON public.reactions(session_id, created_at DESC);

-- 7. Games table (Antakshari & Guess the Era persisted in DB)
CREATE TABLE IF NOT EXISTS public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.party_sessions(id) ON DELETE CASCADE,
  game_type TEXT NOT NULL CHECK (game_type IN ('antakshari', 'guess_era')),
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'active', 'revealed', 'finished')),
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, game_type)
);

-- 8. Recaps table (9:16 party wrap data)
CREATE TABLE IF NOT EXISTS public.recaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID UNIQUE NOT NULL REFERENCES public.party_sessions(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  share_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Growth / Analytics events table (durable telemetry alongside PostHog)
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name TEXT NOT NULL,
  session_id UUID REFERENCES public.party_sessions(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_event_created
  ON public.analytics_events(event_name, created_at DESC);

-- Enable RLS on all new tables and replace overly permissive policies on party tables
ALTER TABLE public.reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

-- Tighten party_sessions policies: public read active/ended rooms; mutations ONLY via validated API / service role
DROP POLICY IF EXISTS "Public read active parties" ON public.party_sessions;
DROP POLICY IF EXISTS "Authenticated create parties" ON public.party_sessions;
DROP POLICY IF EXISTS "Host update party" ON public.party_sessions;
DROP POLICY IF EXISTS "Read party rooms" ON public.party_sessions;
DROP POLICY IF EXISTS "No direct client insert rooms" ON public.party_sessions;
DROP POLICY IF EXISTS "No direct client update rooms" ON public.party_sessions;
DROP POLICY IF EXISTS "No direct client delete rooms" ON public.party_sessions;
CREATE POLICY "Read party rooms" ON public.party_sessions FOR SELECT USING (true);
CREATE POLICY "No direct client insert rooms" ON public.party_sessions FOR INSERT WITH CHECK (false);
CREATE POLICY "No direct client update rooms" ON public.party_sessions FOR UPDATE USING (false);
CREATE POLICY "No direct client delete rooms" ON public.party_sessions FOR DELETE USING (false);

-- Tighten party_participants: public read; writes via API route handler validation
DROP POLICY IF EXISTS "Public read participants" ON public.party_participants;
DROP POLICY IF EXISTS "Public join participants" ON public.party_participants;
DROP POLICY IF EXISTS "Read party guests" ON public.party_participants;
DROP POLICY IF EXISTS "No direct client write guests" ON public.party_participants;
DROP POLICY IF EXISTS "No direct client update guests" ON public.party_participants;
DROP POLICY IF EXISTS "No direct client delete guests" ON public.party_participants;
CREATE POLICY "Read party guests" ON public.party_participants FOR SELECT USING (true);
CREATE POLICY "No direct client write guests" ON public.party_participants FOR INSERT WITH CHECK (false);
CREATE POLICY "No direct client update guests" ON public.party_participants FOR UPDATE USING (false);
CREATE POLICY "No direct client delete guests" ON public.party_participants FOR DELETE USING (false);

-- Tighten shared_queues: public read; writes via API route handler (enforces ban, profanity, Antakshari, fair order)
DROP POLICY IF EXISTS "Public read shared queues" ON public.shared_queues;
DROP POLICY IF EXISTS "Public modify shared queues" ON public.shared_queues;
DROP POLICY IF EXISTS "Read queue items" ON public.shared_queues;
DROP POLICY IF EXISTS "No direct client write queue" ON public.shared_queues;
DROP POLICY IF EXISTS "No direct client update queue" ON public.shared_queues;
DROP POLICY IF EXISTS "No direct client delete queue" ON public.shared_queues;
CREATE POLICY "Read queue items" ON public.shared_queues FOR SELECT USING (true);
CREATE POLICY "No direct client write queue" ON public.shared_queues FOR INSERT WITH CHECK (false);
CREATE POLICY "No direct client update queue" ON public.shared_queues FOR UPDATE USING (false);
CREATE POLICY "No direct client delete queue" ON public.shared_queues FOR DELETE USING (false);

-- Tighten votes: public read; writes via API route handler
DROP POLICY IF EXISTS "Public read/write votes" ON public.votes;
DROP POLICY IF EXISTS "Read votes" ON public.votes;
DROP POLICY IF EXISTS "No direct client write votes" ON public.votes;
DROP POLICY IF EXISTS "No direct client update votes" ON public.votes;
DROP POLICY IF EXISTS "No direct client delete votes" ON public.votes;
CREATE POLICY "Read votes" ON public.votes FOR SELECT USING (true);
CREATE POLICY "No direct client write votes" ON public.votes FOR INSERT WITH CHECK (false);
CREATE POLICY "No direct client update votes" ON public.votes FOR UPDATE USING (false);
CREATE POLICY "No direct client delete votes" ON public.votes FOR DELETE USING (false);

-- Reactions, Games, Recaps: readable for live Realtime UI; mutations via API route handlers
DROP POLICY IF EXISTS "Read reactions" ON public.reactions;
CREATE POLICY "Read reactions" ON public.reactions FOR SELECT USING (true);
DROP POLICY IF EXISTS "Read games" ON public.games;
CREATE POLICY "Read games" ON public.games FOR SELECT USING (true);
DROP POLICY IF EXISTS "Read recaps" ON public.recaps;
CREATE POLICY "Read recaps" ON public.recaps FOR SELECT USING (true);

-- Analytics & admin logs: restricted to service role (no anon SELECT)
DROP POLICY IF EXISTS "No public analytics read" ON public.analytics_events;
CREATE POLICY "No public analytics read" ON public.analytics_events FOR SELECT USING (false);

-- Add new tables to Supabase Realtime publication
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.reactions;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.games;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.recaps;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
