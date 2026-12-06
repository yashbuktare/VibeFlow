import { env, isYouTubeConfigured } from "@/lib/env";
import { db } from "@/lib/db/repository";

const youtubeCache = new Map<string, string | null>();

export async function resolveYouTubeVideoId(
  title: string,
  artist: string
): Promise<{ videoId: string | null; configured: boolean; embedUrl: string | null }> {
  if (!isYouTubeConfigured()) {
    return { videoId: null, configured: false, embedUrl: null };
  }

  const cacheKey = `${title}::${artist}`.toLowerCase();
  if (youtubeCache.has(cacheKey)) {
    const cached = youtubeCache.get(cacheKey) || null;
    return {
      videoId: cached,
      configured: true,
      embedUrl: cached ? `https://www.youtube.com/embed/${cached}` : null,
    };
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("q", `${title} ${artist} official audio`);
  url.searchParams.set("type", "video");
  url.searchParams.set("videoCategoryId", "10");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("maxResults", "1");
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
      return { videoId: null, configured: true, embedUrl: null };
    }
    const data = (await res.json()) as {
      items?: Array<{ id?: { videoId?: string } }>;
    };
    const videoId = data.items?.[0]?.id?.videoId || null;
    youtubeCache.set(cacheKey, videoId);
    return {
      videoId,
      configured: true,
      embedUrl: videoId ? `https://www.youtube.com/embed/${videoId}` : null,
    };
  } catch {
    return { videoId: null, configured: true, embedUrl: null };
  }
}
