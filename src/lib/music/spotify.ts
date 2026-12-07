import { env, isSpotifyConfigured } from "@/lib/env";
import { db } from "@/lib/db/repository";
import { cleanMetadataText } from "@/lib/music/metadataUtils";
import { getDecadeFromYear, inferGenre, inferLanguage } from "@/lib/music/taxonomy";
import type { LanguageSlug, Track } from "@/types/music";

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getSpotifyAccessToken(): Promise<string | null> {
  if (!isSpotifyConfigured()) return null;
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.token;
  }

  const startedAt = Date.now();
  try {
    const auth = Buffer.from(`${env.spotifyClientId}:${env.spotifyClientSecret}`).toString("base64");
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    void db.logApiUsage({
      provider: "spotify",
      endpoint: "/api/token",
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token: string; expires_in: number };
    cachedToken = {
      token: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
    return cachedToken.token;
  } catch {
    return null;
  }
}

interface SpotifyTrackItem {
  id: string;
  name: string;
  uri: string;
  duration_ms: number;
  preview_url: string | null;
  external_urls: { spotify?: string };
  artists: Array<{ id: string; name: string }>;
  album: {
    id: string;
    name: string;
    release_date: string;
    images: Array<{ url: string }>;
  };
}

export async function searchSpotifyTracks(
  query: string,
  limit = 15,
  languageHint?: LanguageSlug
): Promise<Track[]> {
  const token = await getSpotifyAccessToken();
  if (!token) return [];

  const url = new URL("https://api.spotify.com/v1/search");
  url.searchParams.set("q", query);
  url.searchParams.set("type", "track");
  url.searchParams.set("market", "IN");
  url.searchParams.set("limit", String(Math.min(limit, 30)));

  const startedAt = Date.now();
  try {
    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 900 },
    });
    void db.logApiUsage({
      provider: "spotify",
      endpoint: "/v1/search",
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { tracks?: { items?: SpotifyTrackItem[] } };
    return (json.tracks?.items || []).map((item) => {
      const releaseDate = item.album.release_date || "2020-01-01";
      const year = parseInt(releaseDate.slice(0, 4), 10) || 2020;
      const title = cleanMetadataText(item.name);
      const artistName = cleanMetadataText(item.artists.map((a) => a.name).join(", "));
      const inferredLang = inferLanguage(`${title} ${artistName} ${query}`, "english", artistName);
      const genre = inferGenre(query);
      return {
        id: `spotify-${item.id}`,
        externalId: item.id,
        provider: "spotify",
        title,
        artistId: item.artists[0]?.id ? `spotify-artist-${item.artists[0].id}` : artistName,
        artistName,
        albumId: `spotify-album-${item.album.id}`,
        albumTitle: cleanMetadataText(item.album.name),
        artworkUrl: item.album.images[0]?.url || "",
        previewUrl: item.preview_url,
        spotifyUri: item.uri,
        externalUrl: item.external_urls.spotify || `https://open.spotify.com/track/${item.id}`,
        durationMs: item.duration_ms || 200000,
        releaseDate,
        releaseYear: year,
        decade: getDecadeFromYear(year),
        language: inferredLang !== "english" ? inferredLang : languageHint || inferredLang,
        genre,
        moodTags: Array.from(new Set([genre, getDecadeFromYear(year)])),
        hookStartSec: Math.min(Math.max(30, Math.floor((item.duration_ms / 1000) * 0.3)), 75),
      };
    });
  } catch {
    return [];
  }
}

export async function lookupSpotifyTrackUri(
  title: string,
  artist: string
): Promise<string | null> {
  const cleanTitle = title.replace(/\(From\s+"[^"]+"\)/gi, "").trim();
  const cleanArtist = artist.split(",")[0].split("&")[0].trim();
  const tracks = await searchSpotifyTracks(`${cleanTitle} ${cleanArtist}`, 3);
  return tracks[0]?.spotifyUri || null;
}
