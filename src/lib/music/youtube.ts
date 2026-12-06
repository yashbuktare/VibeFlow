import { env, isYouTubeConfigured } from "@/lib/env";
import { db } from "@/lib/db/repository";

const youtubeCache = new Map<string, string[]>();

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

  const cacheKey = `${title}::${artist}`.toLowerCase();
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
  url.searchParams.set("q", `${cleanTitle} ${cleanArtist} audio song`);
  url.searchParams.set("type", "video");
  url.searchParams.set("videoCategoryId", "10");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("maxResults", "3");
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
    const data = (await res.json()) as {
      items?: Array<{ id?: { videoId?: string } }>;
    };
    const candidateIds = (data.items || [])
      .map((i) => i.id?.videoId)
      .filter((id): id is string => Boolean(id));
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
