-- Cache unsuccessful YouTube lookups for 14 days.
ALTER TABLE public.tracks ADD COLUMN IF NOT EXISTS youtube_miss_at timestamptz;
CREATE INDEX IF NOT EXISTS tracks_youtube_miss_at_idx ON public.tracks (youtube_miss_at) WHERE youtube_miss_at IS NOT NULL;
