import { db } from "@/lib/db/repository";

export interface LyricsResponse {
  found: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
  source: string;
}

export async function fetchTrackLyrics(
  title: string,
  artist: string,
  album?: string
): Promise<LyricsResponse> {
  const cleanTitle = title.replace(/\s*\(.*?\)\s*/g, "").trim();
  const cleanArtist = artist.split(",")[0].trim();

  const url = new URL("https://lrclib.net/api/get");
  url.searchParams.set("track_name", cleanTitle);
  url.searchParams.set("artist_name", cleanArtist);
  if (album) url.searchParams.set("album_name", album);

  const startedAt = Date.now();
  try {
    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "VibeFlow/1.0 (https://vibeflow.party)" },
      next: { revalidate: 86400 },
    });
    void db.logApiUsage({
      provider: "lrclib",
      endpoint: "/api/get",
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
    });

    if (res.ok) {
      const data = (await res.json()) as {
        plainLyrics?: string;
        syncedLyrics?: string;
      };
      if (data.plainLyrics || data.syncedLyrics) {
        return {
          found: true,
          plainLyrics: data.plainLyrics || null,
          syncedLyrics: data.syncedLyrics || null,
          source: "LRCLIB Open Lyrics",
        };
      }
    }

    // Fallback search endpoint on LRCLIB
    const searchUrl = new URL("https://lrclib.net/api/search");
    searchUrl.searchParams.set("q", `${cleanTitle} ${cleanArtist}`);
    const sRes = await fetch(searchUrl.toString(), {
      headers: { "User-Agent": "VibeFlow/1.0" },
      next: { revalidate: 86400 },
    });
    if (sRes.ok) {
      const items = (await sRes.json()) as Array<{
        plainLyrics?: string;
        syncedLyrics?: string;
      }>;
      const first = items.find((i) => i.plainLyrics || i.syncedLyrics);
      if (first) {
        return {
          found: true,
          plainLyrics: first.plainLyrics || null,
          syncedLyrics: first.syncedLyrics || null,
          source: "LRCLIB Open Lyrics",
        };
      }
    }
  } catch {
    // Graceful fallback
  }

  return {
    found: false,
    plainLyrics: null,
    syncedLyrics: null,
    source: "LRCLIB",
  };
}
