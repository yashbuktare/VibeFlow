-- VibeFlow Phase 1: Owned Catalog Schema & Strict Row Level Security

DO $$ BEGIN
  CREATE TYPE public.catalog_playback_type AS ENUM ('youtube_full', 'audius_full', 'preview_only');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.catalog_artist_role AS ENUM ('primary', 'featured', 'composer', 'music_director');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.catalog_collection_type AS ENUM ('era', 'language', 'mood', 'editorial');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.catalog_artists (
  id text PRIMARY KEY,
  name text NOT NULL,
  normalized_name text NOT NULL,
  image_url text NOT NULL DEFAULT '',
  provider_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS catalog_artists_normalized_name_uidx
  ON public.catalog_artists (normalized_name);

CREATE TABLE IF NOT EXISTS public.tracks (
  id text PRIMARY KEY,
  title text NOT NULL,
  normalized_title text NOT NULL,
  album_title text NOT NULL DEFAULT 'Single',
  artwork_url text NOT NULL DEFAULT '',
  preview_url text,
  external_url text NOT NULL DEFAULT '',
  duration_ms integer NOT NULL DEFAULT 210000,
  hook_start_sec integer NOT NULL DEFAULT 45,
  decade text NOT NULL DEFAULT '2020-2026',
  language text NOT NULL,
  language_source text NOT NULL DEFAULT 'heuristic',
  language_confidence numeric(4, 3) NOT NULL DEFAULT 0.500,
  original_year integer NOT NULL,
  release_year integer NOT NULL,
  genre text NOT NULL DEFAULT 'pop',
  primary_artist_id text REFERENCES public.catalog_artists(id) ON DELETE SET NULL,
  playback_type public.catalog_playback_type NOT NULL DEFAULT 'preview_only',
  youtube_video_id text,
  youtube_resolved_at timestamptz,
  provider_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  play_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tracks_public_lang_idx
  ON public.tracks (language, verified, hidden);

CREATE INDEX IF NOT EXISTS tracks_public_year_idx
  ON public.tracks (original_year, verified, hidden);

CREATE INDEX IF NOT EXISTS tracks_normalized_title_idx
  ON public.tracks (normalized_title);

CREATE TABLE IF NOT EXISTS public.track_artists (
  track_id text NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  artist_id text NOT NULL REFERENCES public.catalog_artists(id) ON DELETE CASCADE,
  role public.catalog_artist_role NOT NULL DEFAULT 'primary',
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (track_id, artist_id, role)
);

CREATE TABLE IF NOT EXISTS public.collections (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  type public.catalog_collection_type NOT NULL,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  badge text NOT NULL DEFAULT '',
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.collection_tracks (
  collection_id text NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  track_id text NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, track_id)
);

CREATE INDEX IF NOT EXISTS collection_tracks_order_idx
  ON public.collection_tracks (collection_id, position);

-- Row Level Security on every catalog table
ALTER TABLE public.catalog_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.track_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_tracks ENABLE ROW LEVEL SECURITY;

-- Public read access for visible catalog entities
DROP POLICY IF EXISTS "catalog_artists_public_read" ON public.catalog_artists;
CREATE POLICY "catalog_artists_public_read"
  ON public.catalog_artists
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "tracks_public_verified_read" ON public.tracks;
CREATE POLICY "tracks_public_verified_read"
  ON public.tracks
  FOR SELECT
  USING (verified = true AND hidden = false);

DROP POLICY IF EXISTS "track_artists_public_read" ON public.track_artists;
CREATE POLICY "track_artists_public_read"
  ON public.track_artists
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tracks t
      WHERE t.id = track_id AND t.verified = true AND t.hidden = false
    )
  );

DROP POLICY IF EXISTS "collections_public_read" ON public.collections;
CREATE POLICY "collections_public_read"
  ON public.collections
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "collection_tracks_public_read" ON public.collection_tracks;
CREATE POLICY "collection_tracks_public_read"
  ON public.collection_tracks
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tracks t
      WHERE t.id = track_id AND t.verified = true AND t.hidden = false
    )
  );

-- Service-role full write/admin review access
DROP POLICY IF EXISTS "catalog_artists_service_all" ON public.catalog_artists;
CREATE POLICY "catalog_artists_service_all"
  ON public.catalog_artists
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "tracks_service_all" ON public.tracks;
CREATE POLICY "tracks_service_all"
  ON public.tracks
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "track_artists_service_all" ON public.track_artists;
CREATE POLICY "track_artists_service_all"
  ON public.track_artists
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "collections_service_all" ON public.collections;
CREATE POLICY "collections_service_all"
  ON public.collections
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "collection_tracks_service_all" ON public.collection_tracks;
CREATE POLICY "collection_tracks_service_all"
  ON public.collection_tracks
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
