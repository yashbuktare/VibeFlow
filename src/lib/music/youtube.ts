import { env, isYouTubeConfigured } from "@/lib/env";
import { db } from "@/lib/db/repository";

const youtubeCache = new Map<string, string[]>();

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    description?: string;
  };
}

function scoreYouTubeCandidate(item: YouTubeSearchItem, index: number): number {
  const title = (item.snippet?.title || "").toLowerCase();
  const channel = (item.snippet?.channelTitle || "").toLowerCase();
  const desc = (item.snippet?.description || "").toLowerCase();

  let score = 100 - index * 5;

  // Topic & Official Audio uploads match studio master timing (0.0s intro parity with lyrics)
  if (channel.endsWith(" - topic") || desc.startsWith("provided to youtube by")) score += 120;
  if (title.includes("official audio") || title.includes("(audio)")) score += 90;
  if (title.includes("lyric") || title.includes("lyrics")) score += 45;
  if (title.includes("audio")) score += 30;

  // Music videos / teasers often add spoken dialogue or visual intros that shift timestamps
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

export async function resolveYouTubeVideoId(
  title: string,
  artist: string
): Promise<{
  videoId: string | null;
  candidateIds: string[];
  configured: boolean;
  embedUrl: string | null;
}> {
  if (!isYouTubeConfigured()) {
    return { videoId: null, candidateIds: [], configured: false, embedUrl: null };
  }

  const cacheKey = `v2::${title}::${artist}`.toLowerCase();
  if (youtubeCache.has(cacheKey)) {
    const cached = youtubeCache.get(cacheKey) || [];
    const first = cached[0] || null;
    return {
      videoId: first,
      candidateIds: cached,
      configured: true,
      embedUrl: first ? `https://www.youtube.com/embed/${first}` : null,
    };
  }

  // Check persistent DB/store cache before calling YouTube Data API v3 (saves quota!)
  const persisted = await db.getCachedYouTubeIds(cacheKey);
  if (persisted && persisted.length > 0) {
    youtubeCache.set(cacheKey, persisted);
    const first = persisted[0];
    return {
      videoId: first,
      candidateIds: persisted,
      configured: true,
      embedUrl: `https://www.youtube.com/embed/${first}`,
    };
  }

  const cleanTitle = title.replace(/\(From\s+"[^"]+"\)/gi, "").trim();
  const cleanArtist = artist.split(",")[0].split("&")[0].trim();

  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("q", `${cleanTitle} ${cleanArtist} official audio`);
  url.searchParams.set("type", "video");
  url.searchParams.set("videoCategoryId", "10");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("maxResults", "8");
  url.searchParams.set("key", env.youtubeApiKey);

  const startedAt = Date.now();
  try {
    const res = await fetch(url.toString(), { next: { revalidate: 86400 } });
    void db.logApiUsage({
      provider: "youtube",
      endpoint: "/youtube/v3/search",
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
    });
    if (!res.ok) {
      return { videoId: null, candidateIds: [], configured: true, embedUrl: null };
    }
    const data = (await res.json()) as { items?: YouTubeSearchItem[] };
    const ranked = (data.items || [])
      .map((item, index) => ({ item, score: scoreYouTubeCandidate(item, index) }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item.id?.videoId)
      .filter((id): id is string => Boolean(id));

    const candidateIds = Array.from(new Set(ranked)).slice(0, 5);
    const videoId = candidateIds[0] || null;
    if (candidateIds.length > 0) {
      youtubeCache.set(cacheKey, candidateIds);
      void db.saveCachedYouTubeIds(cacheKey, candidateIds);
    }
    return {
      videoId,
      candidateIds,
      configured: true,
      embedUrl: videoId ? `https://www.youtube.com/embed/${videoId}` : null,
    };
  } catch {
    return { videoId: null, candidateIds: [], configured: true, embedUrl: null };
  }
}
