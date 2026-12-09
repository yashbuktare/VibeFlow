import { db } from "@/lib/db/repository";
import { getDecadeFromYear, inferGenre, inferLanguage } from "@/lib/music/taxonomy";
import { cleanMetadataText } from "@/lib/music/metadataUtils";
import type { LanguageSlug, Track } from "@/types/music";

interface AudiusUser {
  id: string;
  name: string;
  handle: string;
}

interface AudiusTrack {
  id: string;
  title: string;
  genre?: string;
  mood?: string;
  duration?: number;
  release_date?: string;
  permalink?: string;
  artwork?: {
    "480x480"?: string;
    "150x150"?: string;
    "1000x1000"?: string;
  };
  user?: AudiusUser;
}

function mapAudiusTrack(item: AudiusTrack, languageHint?: LanguageSlug): Track | null {
  if (!item.id || !item.title || !item.user?.name) return null;
  let title = cleanMetadataText(item.title);
  const artistName = cleanMetadataText(item.user.name);
  // Strip redundant "Artist - Title" prefix common on indie Audius uploads
  const dashIdx = title.indexOf(" - ");
  if (dashIdx > 0) {
    const maybePrefix = title.slice(0, dashIdx).trim().toLowerCase();
    if (
      maybePrefix === artistName.toLowerCase() ||
      artistName.toLowerCase().includes(maybePrefix) ||
      maybePrefix.includes(artistName.toLowerCase())
    ) {
      title = title.slice(dashIdx + 3).trim() || title;
    }
  }

  const releaseDate = item.release_date || "2024-01-01T00:00:00Z";
  const parsedYear = new Date(releaseDate).getUTCFullYear();
  const releaseYear = Number.isFinite(parsedYear) && parsedYear >= 1930 ? parsedYear : 2024;
  const durationSec = item.duration || 180;
  if (durationSec < 25) return null;
  const durationMs = durationSec * 1000;
  const artwork =
    item.artwork?.["480x480"] ||
    item.artwork?.["1000x1000"] ||
    item.artwork?.["150x150"] ||
    "";

  return {
    id: `audius-${item.id}`,
    externalId: item.id,
    provider: "audius",
    title,
    artistId: `audius-artist-${item.user.id}`,
    artistName,
    albumId: `audius-track-${item.id}`,
    albumTitle: item.genre ? `${item.genre} • Open Release` : "Audius Full Release",
    artworkUrl: artwork,
    previewUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=VibeFlow`,
    isFullTrack: true,
    youtubeVideoId: null,
    spotifyUri: null,
    externalUrl: item.permalink
      ? `https://audius.co${item.permalink}`
      : `https://audius.co`,
    durationMs,
    releaseDate,
    releaseYear,
    decade: getDecadeFromYear(releaseYear),
    language: languageHint || inferLanguage(`${title} ${item.genre || ""}`, "english", artistName),
    genre: inferGenre(item.genre || "", item.mood || ""),
    moodTags: Array.from(new Set([item.genre || "indie", item.mood || "full-track"].filter(Boolean))),
    hookStartSec: Math.min(Math.max(25, Math.floor(durationSec * 0.3)), 75),
    energyScore: 0.78,
  };
}

export async function searchAudiusTracks(
  query: string,
  options: { limit?: number; languageHint?: LanguageSlug } = {}
): Promise<Track[]> {
  const limit = Math.min(options.limit || 12, 30);
  const url = new URL("https://api.audius.co/v1/tracks/search");
  url.searchParams.set("query", query);
  url.searchParams.set("app_name", "VibeFlow");
  url.searchParams.set("limit", String(limit));

  const startedAt = Date.now();
  const providers = ["https://api.audius.co/v1", "https://discoveryprovider.audius.co/v1"];
  for (const baseUrl of providers) {
    try {
      const endpoint = new URL(`${baseUrl}/tracks/search`);
      endpoint.searchParams.set("query", query);
      endpoint.searchParams.set("app_name", "VibeFlow");
      endpoint.searchParams.set("limit", String(limit));
      const res = await fetch(endpoint.toString(), {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; VibeFlow/1.0)",
          Accept: "application/json",
        },
        next: { revalidate: 900 },
      });
      void db.logApiUsage({
        provider: "audius",
        endpoint: "/v1/tracks/search",
        statusCode: res.status,
        latencyMs: Date.now() - startedAt,
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { data?: AudiusTrack[] };
      const tracks = (json.data || [])
        .map((item) => mapAudiusTrack(item, options.languageHint))
        .filter((t): t is Track => Boolean(t));
      if (tracks.length > 0) return tracks;
    } catch {
      // Try the next official Audius discovery host.
    }
  }
  return [];
}

export async function getTrendingAudiusTracks(limit = 12): Promise<Track[]> {
  const url = `https://api.audius.co/v1/tracks/trending?app_name=VibeFlow&limit=${Math.min(limit, 25)}`;
  const startedAt = Date.now();
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; VibeFlow/1.0)",
        Accept: "application/json",
      },
      next: { revalidate: 900 },
    });
    void db.logApiUsage({
      provider: "audius",
      endpoint: "/v1/tracks/trending",
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: AudiusTrack[] };
    return (json.data || [])
      .map((item) => mapAudiusTrack(item))
      .filter((t): t is Track => Boolean(t));
  } catch {
    return [];
  }
}
