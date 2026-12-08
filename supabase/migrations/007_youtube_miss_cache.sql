-- VibeFlow: remember songs YouTube search could not match.
--
-- A YouTube search costs ~101 of the 10,000 free daily quota units. Without this,
-- a song with no good full-length match was searched again on every play (and
-- again by the daily pre-resolve job), burning quota without ever succeeding.
-- The resolver skips a song for 14 days after a recorded miss, then retries.

ALTER TABLE public.tracks
  ADD COLUMN IF NOT EXISTS youtube_miss_at timestamptz;
