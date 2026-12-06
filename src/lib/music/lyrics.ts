import { db } from "@/lib/db/repository";

export interface SyncedLyricVariant {
  id: string;
  label: string;
  durationSec: number;
  syncedLyrics: string;
  plainLyrics: string | null;
}

export interface LyricsResponse {
  found: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
  matchedDurationSec?: number | null;
  syncedVariants?: SyncedLyricVariant[];
  source: string;
}

interface LrcLibItem {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  plainLyrics?: string;
  syncedLyrics?: string;
}

const VARIANT_NOISE_WORDS = [
  "slowed",
  "reverb",
  "8d",
  "nightcore",
  "sped up",
  "remix",
  "lofi",
  "lo-fi",
  "karaoke",
  "instrumental",
  "live",
];

function scoreLrcCandidate(
  item: LrcLibItem,
  requestedTitleLower: string,
  targetDurationSec?: number
): number {
  let score = item.syncedLyrics ? 1000 : 100;
  const candidateMeta = `${item.trackName || ""} ${item.albumName || ""}`.toLowerCase();

  for (const word of VARIANT_NOISE_WORDS) {
    if (candidateMeta.includes(word) && !requestedTitleLower.includes(word)) {
      score -= 350;
    }
  }

  if (targetDurationSec && targetDurationSec > 35 && typeof item.duration === "number") {
    score -= Math.min(250, Math.abs(item.duration - targetDurationSec) * 4);
  }

  return score;
}

export async function fetchTrackLyrics(
  title: string,
  artist: string,
  album?: string,
  durationSec?: number
): Promise<LyricsResponse> {
  const cleanTitle = title.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim() || title.trim();
  const cleanArtist = artist.split(",")[0].split("&")[0].trim() || artist.trim();
  const requestedLower = title.toLowerCase();

  const startedAt = Date.now();
  try {
    const searchUrl = new URL("https://lrclib.net/api/search");
    searchUrl.searchParams.set("q", `${cleanTitle} ${cleanArtist}`);
    const sRes = await fetch(searchUrl.toString(), {
      headers: { "User-Agent": "VibeFlow/1.0 (https://vibeflow.party)" },
      next: { revalidate: 86400 },
    });

    void db.logApiUsage({
      provider: "lrclib",
      endpoint: "/api/search",
      statusCode: sRes.status,
      latencyMs: Date.now() - startedAt,
    });

    if (sRes.ok) {
      const items = ((await sRes.json()) as LrcLibItem[]).filter(
        (i) => Boolean(i.syncedLyrics || i.plainLyrics)
      );

      if (items.length > 0) {
        const ranked = [...items].sort(
          (a, b) =>
            scoreLrcCandidate(b, requestedLower, durationSec) -
            scoreLrcCandidate(a, requestedLower, durationSec)
        );

        const best = ranked[0];
        const syncedVariants: SyncedLyricVariant[] = [];
        const seenDurs = new Set<string>();
        for (const item of ranked) {
          if (!item.syncedLyrics) continue;
          const dur = Math.round(item.duration || 0);
          const key = `${dur}:${item.syncedLyrics.slice(0, 48)}`;
          if (seenDurs.has(key)) continue;
          seenDurs.add(key);
          const m = Math.floor(dur / 60);
          const s = dur % 60;
          syncedVariants.push({
            id: String(item.id || `${dur}-${syncedVariants.length}`),
            label: `${item.trackName || cleanTitle} (${m}:${s < 10 ? "0" : ""}${s})`,
            durationSec: dur,
            syncedLyrics: item.syncedLyrics,
            plainLyrics: item.plainLyrics || null,
          });
          if (syncedVariants.length >= 4) break;
        }

        return {
          found: true,
          plainLyrics: best.plainLyrics || null,
          syncedLyrics: best.syncedLyrics || null,
          matchedDurationSec: typeof best.duration === "number" ? Math.round(best.duration) : null,
          syncedVariants,
          source: "LRCLIB Open Lyrics",
        };
      }
    }

    // Fallback exact /api/get
    const url = new URL("https://lrclib.net/api/get");
    url.searchParams.set("track_name", cleanTitle);
    url.searchParams.set("artist_name", cleanArtist);
    if (album) url.searchParams.set("album_name", album);
    if (durationSec && durationSec > 35) {
      url.searchParams.set("duration", String(Math.round(durationSec)));
    }

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "VibeFlow/1.0 (https://vibeflow.party)" },
      next: { revalidate: 86400 },
    });

    if (res.ok) {
      const data = (await res.json()) as LrcLibItem;
      if (data.plainLyrics || data.syncedLyrics) {
        return {
          found: true,
          plainLyrics: data.plainLyrics || null,
          syncedLyrics: data.syncedLyrics || null,
          matchedDurationSec: typeof data.duration === "number" ? Math.round(data.duration) : null,
          syncedVariants: data.syncedLyrics
            ? [
                {
                  id: String(data.id || "exact"),
                  label: `${data.trackName || cleanTitle}`,
                  durationSec: Math.round(data.duration || 0),
                  syncedLyrics: data.syncedLyrics,
                  plainLyrics: data.plainLyrics || null,
                },
              ]
            : [],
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
    syncedVariants: [],
    source: "LRCLIB",
  };
}
