import { env, isYouTubeConfigured } from "@/lib/env";
import { db } from "@/lib/db/repository";
import {
  canSpendYoutubeQuota,
  getPermanentTrackYoutubeId,
  hasRecentYoutubeMiss,
  markYoutubeQuotaExhaustedToday,
  recordYoutubeMiss,
  recordYoutubeQuotaSpend,
  savePermanentTrackYoutubeId,
} from "@/lib/catalog/quota";
import { normalizeBaseTitle, splitIndividualArtists } from "@/lib/music/metadataUtils";
import { searchAudiusTracks } from "@/lib/music/audius";

export interface YouTubeResolutionResult {
  videoId: string | null;
  candidateIds: string[];
  configured: boolean;
  embedUrl: string | null;
  quotaExceeded?: boolean;
  audiusFallbackUrl?: string | null;
  verifiedByDuration?: boolean;
}

const youtubeMemoryCache = new Map<string, string[]>();
const inflightRequests = new Map<string, Promise<YouTubeResolutionResult>>();

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    description?: string;
  };
}

interface YouTubeVideoDetailItem {
  id: string;
  snippet?: { title?: string; channelTitle?: string };
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean; privacyStatus?: string };
}

export function parseIsoDurationSec(iso: string | undefined): number | null {
  if (!iso) return null;
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const h = parseInt(m[1] || "0", 10);
  const mins = parseInt(m[2] || "0", 10);
  const s = parseInt(m[3] || "0", 10);
  return h * 3600 + mins * 60 + s;
}

function scoreYouTubeCandidate(item: YouTubeSearchItem, index: number): number {
  const title = (item.snippet?.title || "").toLowerCase();
  const channel = (item.snippet?.channelTitle || "").toLowerCase();
  const desc = (item.snippet?.description || "").toLowerCase();

  let score = 100 - index * 5;
  if (channel.endsWith(" - topic") || desc.startsWith("provided to youtube by")) score += 120;
  if (title.includes("official audio") || title.includes("(audio)")) score += 90;
  if (title.includes("lyric") || title.includes("lyrics")) score += 45;
  if (title.includes("audio")) score += 30;
  if (title.includes("official video") || title.includes("music video")) score -= 35;
  if (title.includes("teaser") || title.includes("trailer") || title.includes("status")) score -= 80;
  if (
    title.includes("slowed") ||
    title.includes("reverb") ||
    title.includes("8d") ||
    title.includes("remix") ||
    title.includes("cover") ||
    title.includes("karaoke") ||
    title.includes("ringtone") ||
    title.includes("live") ||
    title.includes("reaction")
  ) {
    score -= 90;
  }
  return score;
}

function isTrackTitleArtistMatch(
  ytTitle: string,
  ytChannel: string,
  trackTitle: string,
  primaryArtist: string
): boolean {
  const hay = `${ytTitle} ${ytChannel}`.toLowerCase();
  const baseWords = (normalizeBaseTitle(trackTitle) || trackTitle.toLowerCase())
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const titleHits = baseWords.filter((w) => hay.includes(w)).length;
  const artistWords = primaryArtist
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const artistHits = artistWords.filter((w) => hay.includes(w)).length;
  if (baseWords.length > 0 && titleHits === 0) return false;
  if (artistWords.length > 0 && artistHits === 0 && !ytChannel.toLowerCase().includes("topic")) {
    return false;
  }
  return true;
}

/**
 * Validates already-cached video IDs with cheap videos.list (1 quota unit).
 */
export async function validateCachedYouTubeId(videoId: string): Promise<boolean> {
  if (!isYouTubeConfigured()) return false;
  if (!(await canSpendYoutubeQuota(1))) return true; // Keep cached if budget is exhausted

  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "status,contentDetails");
  url.searchParams.set("id", videoId);
  url.searchParams.set("key", env.youtubeApiKey);

  try {
    const res = await fetch(url.toString(), { next: { revalidate: 86400 } });
    await recordYoutubeQuotaSpend(1);
    if (!res.ok) return false;
    const data = (await res.json()) as { items?: YouTubeVideoDetailItem[] };
    const item = data.items?.[0];
    return Boolean(item && item.status?.embeddable !== false);
  } catch {
    return true;
  }
}

async function verifyCandidatesViaVideosList(
  candidateIds: string[],
  title: string,
  primaryArtist: string,
  targetDurationMs?: number
): Promise<{ verifiedIds: string[]; verifiedByDuration: boolean }> {
  if (candidateIds.length === 0) return { verifiedIds: [], verifiedByDuration: false };
  if (!(await canSpendYoutubeQuota(1))) {
    return { verifiedIds: candidateIds, verifiedByDuration: false };
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet,contentDetails,status");
  url.searchParams.set("id", candidateIds.join(","));
  url.searchParams.set("key", env.youtubeApiKey);

  try {
    const res = await fetch(url.toString(), { next: { revalidate: 86400 } });
    await recordYoutubeQuotaSpend(1);
    if (!res.ok) return { verifiedIds: candidateIds, verifiedByDuration: false };

    const data = (await res.json()) as { items?: YouTubeVideoDetailItem[] };
    const items = data.items || [];
    const targetSec =
      targetDurationMs && targetDurationMs > 45_000
        ? Math.round(targetDurationMs / 1000)
        : null;

    const exactMatches: string[] = [];
    for (const item of items) {
      if (item.status?.embeddable === false) continue;
      const ytTitle = item.snippet?.title || "";
      const ytChannel = item.snippet?.channelTitle || "";
      if (!isTrackTitleArtistMatch(ytTitle, ytChannel, title, primaryArtist)) continue;

      if (targetSec !== null) {
        const ytSec = parseIsoDurationSec(item.contentDetails?.duration);
        // "- Topic" uploads are the studio master, so keep them tight (+/- 5s).
        // Label "official audio" uploads (T-Series, Saregama, Sony...) often add a
        // short logo sting or outro, so allow max(10s, 5%) for those instead of
        // throwing away a correct full-length match and falling back to a preview.
        const isTopic = ytChannel.toLowerCase().endsWith(" - topic");
        const tolerance = isTopic ? 5 : Math.max(10, Math.round(targetSec * 0.05));
        if (ytSec === null || Math.abs(ytSec - targetSec) > tolerance) {
          continue;
        }
      }
      exactMatches.push(item.id);
    }

    return {
      verifiedIds: exactMatches,
      verifiedByDuration: exactMatches.length > 0,
    };
  } catch {
    return { verifiedIds: candidateIds, verifiedByDuration: false };
  }
}

async function tryExactAudiusFallback(title: string, primaryArtist: string): Promise<string | null> {
  try {
    const normTitle = normalizeBaseTitle(title);
    const hits = await searchAudiusTracks(`${title} ${primaryArtist}`, { limit: 5 });
    const match = hits.find(
      (h) =>
        normalizeBaseTitle(h.title) === normTitle &&
        h.artistName.toLowerCase().includes(primaryArtist.toLowerCase())
    );
    return match?.previewUrl || null;
  } catch {
    return null;
  }
}

export async function resolveYouTubeVideoId(
  title: string,
  artist: string,
  options: {
    trackId?: string;
    durationMs?: number;
    maxQuotaRatio?: number;
    writeSeed?: boolean;
  } = {}
): Promise<YouTubeResolutionResult> {
  if (!isYouTubeConfigured()) {
    return { videoId: null, candidateIds: [], configured: false, embedUrl: null };
  }

  const baseTitle = normalizeBaseTitle(title) || title.toLowerCase().trim();
  const primaryArtist = (splitIndividualArtists(artist)[0] || artist).toLowerCase().trim();
  const cacheKey = `v3::${baseTitle}::${primaryArtist}`;
  const legacyKey = `v2::${title}::${artist}`.toLowerCase();

  // 1. Check permanent DB/catalog storage first (0 units unless stale > 7 days, then 1 unit videos.list)
  const permanent = await getPermanentTrackYoutubeId({
    trackId: options.trackId,
    normalizedTitle: baseTitle,
  });
  if (permanent) {
    const ageMs = permanent.resolvedAt
      ? Date.now() - new Date(permanent.resolvedAt).getTime()
      : Infinity;
    const isFresh = Number.isFinite(ageMs) && ageMs < 7 * 24 * 60 * 60 * 1000;
    const valid = isFresh ? true : await validateCachedYouTubeId(permanent.videoId);
    if (valid) {
      return {
        videoId: permanent.videoId,
        candidateIds: [permanent.videoId],
        configured: true,
        embedUrl: `https://www.youtube.com/embed/${permanent.videoId}`,
        verifiedByDuration: true,
      };
    }
  }

  const memCached = youtubeMemoryCache.get(cacheKey) || youtubeMemoryCache.get(legacyKey);
  if (memCached && memCached.length > 0) {
    const first = memCached[0];
    return {
      videoId: first,
      candidateIds: memCached,
      configured: true,
      embedUrl: `https://www.youtube.com/embed/${first}`,
    };
  }

  const persisted =
    (await db.getCachedYouTubeIds(cacheKey)) || (await db.getCachedYouTubeIds(legacyKey));
  if (persisted && persisted.length > 0) {
    youtubeMemoryCache.set(cacheKey, persisted);
    const first = persisted[0];
    return {
      videoId: first,
      candidateIds: persisted,
      configured: true,
      embedUrl: `https://www.youtube.com/embed/${first}`,
    };
  }

  const existingInflight = inflightRequests.get(cacheKey);
  if (existingInflight) return existingInflight;

  const task = (async (): Promise<YouTubeResolutionResult> => {
    // Searched recently with no usable match: don't spend another ~101 units on it.
    if (await hasRecentYoutubeMiss(options.trackId)) {
      const audiusFallbackUrl = await tryExactAudiusFallback(title, primaryArtist);
      return {
        videoId: null,
        candidateIds: [],
        configured: true,
        embedUrl: null,
        audiusFallbackUrl,
        verifiedByDuration: false,
      };
    }

    const budgetRatio = options.maxQuotaRatio ?? 1.0;
    const allowed = await canSpendYoutubeQuota(101, budgetRatio);
    if (!allowed) {
      const audiusFallbackUrl = await tryExactAudiusFallback(title, primaryArtist);
      return {
        videoId: null,
        candidateIds: [],
        configured: true,
        embedUrl: null,
        quotaExceeded: true,
        audiusFallbackUrl,
      };
    }

    const cleanTitle = title.replace(/\(From\s+"[^"]+"\)/gi, "").trim();
    const cleanArtist = splitIndividualArtists(artist)[0] || artist.split(",")[0].split("&")[0].trim();

    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("q", `${cleanTitle} ${cleanArtist} official audio`);
    url.searchParams.set("type", "video");
    url.searchParams.set("videoCategoryId", "10");
    url.searchParams.set("videoEmbeddable", "true");
    url.searchParams.set("maxResults", "5");
    url.searchParams.set("key", env.youtubeApiKey);

    const startedAt = Date.now();
    try {
      const res = await fetch(url.toString(), { next: { revalidate: 86400 } });
      await recordYoutubeQuotaSpend(100);
      void db.logApiUsage({
        provider: "youtube",
        endpoint: "/youtube/v3/search",
        statusCode: res.status,
        latencyMs: Date.now() - startedAt,
      });

      if (!res.ok) {
        if (res.status === 429 || res.status === 403) {
          await markYoutubeQuotaExhaustedToday();
        }
        const audiusFallbackUrl = await tryExactAudiusFallback(title, primaryArtist);
        return {
          videoId: null,
          candidateIds: [],
          configured: true,
          embedUrl: null,
          quotaExceeded: res.status === 429 || res.status === 403,
          audiusFallbackUrl,
        };
      }

      const data = (await res.json()) as { items?: YouTubeSearchItem[] };
      const ranked = (data.items || [])
        .map((item, index) => ({ item, score: scoreYouTubeCandidate(item, index) }))
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.item.id?.videoId)
        .filter((id): id is string => Boolean(id));

      const candidateIds = Array.from(new Set(ranked)).slice(0, 5);
      const { verifiedIds, verifiedByDuration } = await verifyCandidatesViaVideosList(
        candidateIds,
        title,
        cleanArtist,
        options.durationMs
      );

      if (verifiedIds.length > 0) {
        const videoId = verifiedIds[0];
        youtubeMemoryCache.set(cacheKey, verifiedIds);
        void db.saveCachedYouTubeIds(cacheKey, verifiedIds);
        await savePermanentTrackYoutubeId({
          trackId: options.trackId,
          normalizedTitle: baseTitle,
          videoId,
          writeSeed: options.writeSeed,
        });
        return {
          videoId,
          candidateIds: verifiedIds,
          configured: true,
          embedUrl: `https://www.youtube.com/embed/${videoId}`,
          verifiedByDuration,
        };
      }

      // No YouTube candidate matched duration + title/artist -> remember the miss so the
      // next play doesn't repeat the same paid search, then fall back to Audius / preview
      await recordYoutubeMiss(options.trackId);
      const audiusFallbackUrl = await tryExactAudiusFallback(title, primaryArtist);
      return {
        videoId: null,
        candidateIds: [],
        configured: true,
        embedUrl: null,
        audiusFallbackUrl,
        verifiedByDuration: false,
      };
    } catch {
      return { videoId: null, candidateIds: [], configured: true, embedUrl: null };
    } finally {
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, task);
  // Also clear on the early-return paths above the try/finally (e.g. quota exhausted),
  // which otherwise left a stale "quota exceeded" result cached for this cache key.
  const clearInflight = () => {
    if (inflightRequests.get(cacheKey) === task) inflightRequests.delete(cacheKey);
  };
  task.then(clearInflight, clearInflight);
  return task;
}
