-- VibeFlow Music Streaming & Party Platform — Initial Schema
-- Run this migration in your Supabase SQL Editor or via `supabase db push`

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (profiles linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  preferred_languages TEXT[] NOT NULL DEFAULT ARRAY['hindi', 'english', 'punjabi'],
  preferred_genres TEXT[] NOT NULL DEFAULT ARRAY['bollywood', 'pop', 'party-anthems'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Languages
CREATE TABLE IF NOT EXISTS public.languages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  native_name TEXT,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Genres
CREATE TABLE IF NOT EXISTS public.genres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  accent_color TEXT DEFAULT '#a855f7',
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Artists
CREATE TABLE IF NOT EXISTS public.artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT NOT NULL,
  source_provider TEXT NOT NULL DEFAULT 'itunes',
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  image_url TEXT,
  bio TEXT,
  genres TEXT[] NOT NULL DEFAULT '{}',
  languages TEXT[] NOT NULL DEFAULT '{}',
  popularity_score INT NOT NULL DEFAULT 50,
  external_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_provider, external_id)
);

-- 5. Albums
CREATE TABLE IF NOT EXISTS public.albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT NOT NULL,
  source_provider TEXT NOT NULL DEFAULT 'itunes',
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  artist_id UUID REFERENCES public.artists(id) ON DELETE SET NULL,
  artist_name TEXT NOT NULL,
  artwork_url TEXT,
  release_date TEXT,
  release_year INT,
  decade TEXT,
  language_slug TEXT REFERENCES public.languages(slug) ON DELETE SET NULL,
  genre_slug TEXT REFERENCES public.genres(slug) ON DELETE SET NULL,
  track_count INT DEFAULT 0,
  external_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_provider, external_id)
);

-- 6. Songs
CREATE TABLE IF NOT EXISTS public.songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT NOT NULL,
  source_provider TEXT NOT NULL DEFAULT 'itunes',
  title TEXT NOT NULL,
  artist_id UUID REFERENCES public.artists(id) ON DELETE SET NULL,
  artist_name TEXT NOT NULL,
  album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL,
  album_title TEXT,
  artwork_url TEXT,
  preview_url TEXT,
  youtube_video_id TEXT,
  spotify_uri TEXT,
  external_url TEXT,
  duration_ms INT NOT NULL DEFAULT 30000,
  release_date TEXT,
  release_year INT,
  decade TEXT,
  language_slug TEXT REFERENCES public.languages(slug) ON DELETE SET NULL,
  genre_slug TEXT REFERENCES public.genres(slug) ON DELETE SET NULL,
  mood_tags TEXT[] NOT NULL DEFAULT '{}',
  energy_score NUMERIC(3,2) DEFAULT 0.70,
  tempo_bpm INT,
  hook_start_sec INT NOT NULL DEFAULT 45,
  lyrics_plain TEXT,
  lyrics_synced TEXT,
  play_count BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_provider, external_id)
);

-- 7. Playlists
CREATE TABLE IF NOT EXISTS public.playlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  cover_url TEXT,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  category TEXT DEFAULT 'custom',
  mood TEXT,
  decade TEXT,
  language_slug TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Playlist Tracks
CREATE TABLE IF NOT EXISTS public.playlist_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id UUID NOT NULL REFERENCES public.playlists(id) ON DELETE CASCADE,
  song_id UUID REFERENCES public.songs(id) ON DELETE CASCADE,
  song_snapshot JSONB,
  position INT NOT NULL DEFAULT 0,
  added_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Favorites (songs or saved albums)
CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL DEFAULT 'song' CHECK (item_type IN ('song', 'album')),
  song_id UUID REFERENCES public.songs(id) ON DELETE CASCADE,
  album_id UUID REFERENCES public.albums(id) ON DELETE CASCADE,
  item_snapshot JSONB,
  external_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, item_type, external_key)
);

-- 10. Listening History
CREATE TABLE IF NOT EXISTS public.listening_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  song_id UUID REFERENCES public.songs(id) ON DELETE SET NULL,
  song_snapshot JSONB NOT NULL,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  source_context TEXT DEFAULT 'discover'
);

-- 11. Party Sessions
CREATE TABLE IF NOT EXISTS public.party_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  host_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  host_name TEXT NOT NULL DEFAULT 'Party Host',
  mood TEXT NOT NULL DEFAULT 'house-party',
  atmosphere_prompt TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_playing BOOLEAN NOT NULL DEFAULT FALSE,
  current_song JSONB,
  current_position_sec INT NOT NULL DEFAULT 0,
  playback_mode TEXT NOT NULL DEFAULT 'hook_drop' CHECK (playback_mode IN ('full', 'hook_drop')),
  settings JSONB NOT NULL DEFAULT '{"allowGuestAdd": true, "allowGuestVote": true, "allowGuestSkip": false}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Party Participants
CREATE TABLE IF NOT EXISTS public.party_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.party_sessions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  participant_token TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('host', 'guest')),
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, participant_token)
);

-- 13. Shared Queues
CREATE TABLE IF NOT EXISTS public.shared_queues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.party_sessions(id) ON DELETE CASCADE,
  song_id UUID REFERENCES public.songs(id) ON DELETE SET NULL,
  song_snapshot JSONB NOT NULL,
  added_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  added_by_name TEXT NOT NULL DEFAULT 'Guest',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'playing', 'played', 'skipped')),
  votes_count INT NOT NULL DEFAULT 0,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Votes
CREATE TABLE IF NOT EXISTS public.votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_item_id UUID NOT NULL REFERENCES public.shared_queues(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.party_sessions(id) ON DELETE CASCADE,
  voter_identifier TEXT NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  vote_value INT NOT NULL DEFAULT 1 CHECK (vote_value IN (-1, 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (queue_item_id, voter_identifier)
);

-- 15. Admin & Telemetry Tables
CREATE TABLE IF NOT EXISTS public.api_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  status_code INT NOT NULL,
  latency_ms INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.playback_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  song_external_id TEXT,
  provider TEXT NOT NULL,
  error_message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for query optimization
CREATE INDEX IF NOT EXISTS idx_songs_decade ON public.songs(decade);
CREATE INDEX IF NOT EXISTS idx_songs_language ON public.songs(language_slug);
CREATE INDEX IF NOT EXISTS idx_songs_genre ON public.songs(genre_slug);
CREATE INDEX IF NOT EXISTS idx_songs_release_year ON public.songs(release_year);
CREATE INDEX IF NOT EXISTS idx_songs_play_count ON public.songs(play_count DESC);
CREATE INDEX IF NOT EXISTS idx_albums_artist_name ON public.albums(artist_name);
CREATE INDEX IF NOT EXISTS idx_favorites_user_id ON public.favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_history_user_played ON public.listening_history(user_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_party_code ON public.party_sessions(code);
CREATE INDEX IF NOT EXISTS idx_shared_queues_session_status ON public.shared_queues(session_id, status, votes_count DESC, position ASC);
CREATE INDEX IF NOT EXISTS idx_votes_queue_item ON public.votes(queue_item_id);

-- Seed reference languages & genres
INSERT INTO public.languages (slug, name, native_name, display_order) VALUES
  ('hindi', 'Hindi', 'हिन्दी', 1),
  ('punjabi', 'Punjabi', 'ਪੰਜਾਬੀ', 2),
  ('tamil', 'Tamil', 'தமிழ்', 3),
  ('telugu', 'Telugu', 'తెలుగు', 4),
  ('malayalam', 'Malayalam', 'മലയാളം', 5),
  ('kannada', 'Kannada', 'ಕನ್ನಡ', 6),
  ('bengali', 'Bengali', 'বাংলা', 7),
  ('marathi', 'Marathi', 'मराठी', 8),
  ('gujarati', 'Gujarati', 'ગુજરાતી', 9),
  ('bhojpuri', 'Bhojpuri', 'भोजपुरी', 10),
  ('haryanvi', 'Haryanvi', 'हरियाणवी', 11),
  ('rajasthani', 'Rajasthani', 'राजस्थानी', 12),
  ('odia', 'Odia', 'ଓଡ଼ିଆ', 13),
  ('assamese', 'Assamese', 'অসমীয়া', 14),
  ('kashmiri', 'Kashmiri', 'کٲشُر', 15),
  ('konkani', 'Konkani', 'कोंकणी', 16),
  ('manipuri', 'Manipuri', 'মৈতৈলোন্', 17),
  ('nepali', 'Nepali', 'नेपाली', 18),
  ('urdu', 'Urdu', 'اردو', 19),
  ('tulu', 'Tulu', 'ತುಳು', 20),
  ('maithili', 'Maithili', 'मैथिली', 21),
  ('sanskrit', 'Sanskrit', 'संस्कृतम्', 22),
  ('english', 'English', 'English', 23),
  ('spanish', 'Spanish', 'Español', 24),
  ('korean', 'Korean', '한국어', 25),
  ('japanese', 'Japanese', '日本語', 26),
  ('arabic', 'Arabic', 'العربية', 27),
  ('french', 'French', 'Français', 28),
  ('portuguese', 'Portuguese', 'Português', 29),
  ('turkish', 'Turkish', 'Türkçe', 30),
  ('african', 'Afrobeats', 'Africa', 31),
  ('german', 'German', 'Deutsch', 32),
  ('international', 'World Mix', 'Global', 33)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.genres (slug, name, description, accent_color, display_order) VALUES
  ('bollywood', 'Bollywood', 'Hindi cinema chartbusters and timeless film soundtracks', '#ec4899', 1),
  ('pop', 'Pop', 'Chart-topping global and regional pop anthems', '#a855f7', 2),
  ('hip-hop', 'Hip-Hop', 'Beats, flows, and street-culture anthems', '#3b82f6', 3),
  ('rap', 'Rap', 'Desi hip-hop and global lyrical powerhouses', '#6366f1', 4),
  ('rock', 'Rock', 'Classic rock, alt-rock, and stadium anthems', '#ef4444', 5),
  ('edm', 'EDM', 'Festival drops, progressive house, and electronic bangers', '#06b6d4', 6),
  ('house', 'House', 'Groovy deep house, Afro house, and club rhythms', '#8b5cf6', 7),
  ('punjabi-beats', 'Punjabi Beats', 'High-energy bhangra, trap, and Punjabi club hits', '#f59e0b', 8),
  ('rnb', 'R&B', 'Smooth soul, neo-R&B, and late-night grooves', '#d946ef', 9),
  ('indie', 'Indie', 'Independent acoustic, lo-fi, and alt-pop gems', '#10b981', 10),
  ('classical', 'Classical', 'Hindustani, Carnatic, and timeless instrumental works', '#eab308', 11),
  ('retro', 'Retro', 'Iconic 90s and early 2000s nostalgic favorites', '#f43f5e', 12),
  ('party-anthems', 'Party Anthems', 'Peak-hour bangers built for house parties', '#c026d3', 13),
  ('romantic', 'Romantic', 'Heartfelt melodies and slow-dance classics', '#fb7185', 14),
  ('sad-songs', 'Sad Songs', 'Emotional ballads and late-night heartbreak tracks', '#64748b', 15)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.platform_settings (key, value) VALUES
  ('party_mode_defaults', '{"defaultPlaybackMode": "hook_drop", "maxQueueSize": 100}'::jsonb),
  ('featured_banner', '{"headline": "Turn Any Room Into The Main Stage", "enabled": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Row Level Security Policies
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playlist_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listening_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.party_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.party_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_queues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;

-- Public read access for catalog tables
ALTER TABLE public.languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.songs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read languages" ON public.languages;
CREATE POLICY "Public read languages" ON public.languages FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public read genres" ON public.genres;
CREATE POLICY "Public read genres" ON public.genres FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public read artists" ON public.artists;
CREATE POLICY "Public read artists" ON public.artists FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public read albums" ON public.albums;
CREATE POLICY "Public read albums" ON public.albums FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public read songs" ON public.songs;
CREATE POLICY "Public read songs" ON public.songs FOR SELECT USING (true);

-- User profile policies
DROP POLICY IF EXISTS "Users read own profile" ON public.users;
CREATE POLICY "Users read own profile" ON public.users FOR SELECT USING (auth.uid() = id);
DROP POLICY IF EXISTS "Users update own profile" ON public.users;
CREATE POLICY "Users update own profile" ON public.users FOR UPDATE USING (auth.uid() = id);

-- Playlist policies
DROP POLICY IF EXISTS "Read public or own playlists" ON public.playlists;
CREATE POLICY "Read public or own playlists" ON public.playlists FOR SELECT USING (is_public = true OR auth.uid() = user_id);
DROP POLICY IF EXISTS "Manage own playlists" ON public.playlists;
CREATE POLICY "Manage own playlists" ON public.playlists FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Read playlist tracks" ON public.playlist_tracks;
CREATE POLICY "Read playlist tracks" ON public.playlist_tracks FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.playlists p WHERE p.id = playlist_id AND (p.is_public = true OR p.user_id = auth.uid()))
);
DROP POLICY IF EXISTS "Manage own playlist tracks" ON public.playlist_tracks;
CREATE POLICY "Manage own playlist tracks" ON public.playlist_tracks FOR ALL USING (
  EXISTS (SELECT 1 FROM public.playlists p WHERE p.id = playlist_id AND p.user_id = auth.uid())
);

-- Favorites & history policies
DROP POLICY IF EXISTS "Manage own favorites" ON public.favorites;
CREATE POLICY "Manage own favorites" ON public.favorites FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Manage own history" ON public.listening_history;
CREATE POLICY "Manage own history" ON public.listening_history FOR ALL USING (auth.uid() = user_id);

-- Party session collaborative policies (anyone with room code can participate via server/realtime)
DROP POLICY IF EXISTS "Public read active parties" ON public.party_sessions;
CREATE POLICY "Public read active parties" ON public.party_sessions FOR SELECT USING (true);
DROP POLICY IF EXISTS "Authenticated create parties" ON public.party_sessions;
CREATE POLICY "Authenticated create parties" ON public.party_sessions FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Host update party" ON public.party_sessions;
CREATE POLICY "Host update party" ON public.party_sessions FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Public read participants" ON public.party_participants;
CREATE POLICY "Public read participants" ON public.party_participants FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public join participants" ON public.party_participants;
CREATE POLICY "Public join participants" ON public.party_participants FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Public read shared queues" ON public.shared_queues;
CREATE POLICY "Public read shared queues" ON public.shared_queues FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public modify shared queues" ON public.shared_queues;
CREATE POLICY "Public modify shared queues" ON public.shared_queues FOR ALL USING (true);
DROP POLICY IF EXISTS "Public read/write votes" ON public.votes;
CREATE POLICY "Public read/write votes" ON public.votes FOR ALL USING (true);

-- Function & Trigger: Auto-create public.users profile on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, 'user'), '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enable Supabase Realtime for collaborative party rooms
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.party_sessions;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.party_participants;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_queues;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.votes;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
