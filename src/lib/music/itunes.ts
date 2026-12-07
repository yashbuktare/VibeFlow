import { db } from "@/lib/db/repository";
import { getDecadeFromYear, inferGenre, inferLanguage } from "@/lib/music/taxonomy";
import {
  cleanMetadataText,
  extractOriginalYear,
  isCompilationSpamTrack,
} from "@/lib/music/metadataUtils";
import type { AlbumSummary, ArtistSummary, LanguageSlug, Track } from "@/types/music";

interface ItunesResult {
  wrapperType: string;
  kind?: string;
  artistId?: number;
  collectionId?: number;
  trackId?: number;
  artistName?: string;
  collectionName?: string;
  trackName?: string;
  collectionViewUrl?: string;
  trackViewUrl?: string;
  artistViewUrl?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  trackCount?: number;
  primaryGenreName?: string;
  country?: string;
}

function upscaleArtwork(url?: string, size = 600): string {
  if (!url) return "";
  return url.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`);
}

function estimateHookStart(durationMs: number): number {
  const seconds = Math.floor(durationMs / 1000);
  if (seconds <= 60) return 0;
  // Most Bollywood/Pop/Punjabi choruses hit around 28%-38% into the track
  return Math.min(Math.max(30, Math.floor(seconds * 0.3)), 75);
}

function mapItunesTrack(
  item: ItunesResult,
  languageHint?: LanguageSlug,
  queryHint = ""
): Track | null {
  if (!item.trackId || !item.trackName || !item.artistName) return null;
  const title = cleanMetadataText(item.trackName);
  const artistName = cleanMetadataText(item.artistName);
  const albumTitle = cleanMetadataText(item.collectionName || "Single");
  if (!title || !artistName || isCompilationSpamTrack(title, artistName, queryHint)) {
    return null;
  }

  const releaseDate = item.releaseDate || "2020-01-01T00:00:00Z";
  const parsedYear = new Date(releaseDate).getUTCFullYear();
  const rawYear = Number.isFinite(parsedYear) ? parsedYear : 2020;
  const releaseYear = extractOriginalYear(title, albumTitle, rawYear, artistName);
  const decade = getDecadeFromYear(releaseYear);
  const songMetaText = `${title} ${albumTitle} ${item.primaryGenreName || ""}`;
  const inferredFromSong = inferLanguage(songMetaText, "international", `${artistName} ${queryHint}`);
  const language: LanguageSlug =
    inferredFromSong !== "international"
      ? inferredFromSong
      : languageHint || (item.country === "IND" ? "hindi" : "english");
  const genre = inferGenre(item.primaryGenreName || "", queryHint);
  const durationMs = item.trackTimeMillis || 210000;

  return {
    id: `itunes-${item.trackId}`,
    externalId: String(item.trackId),
    provider: "itunes",
    title,
    artistId: item.artistId ? `itunes-artist-${item.artistId}` : `artist-${encodeURIComponent(artistName)}`,
    artistName,
    albumId: item.collectionId ? `itunes-album-${item.collectionId}` : `album-${item.trackId}`,
    albumTitle,
    artworkUrl: upscaleArtwork(item.artworkUrl100 || item.artworkUrl60, 600),
    previewUrl: item.previewUrl || null,
    youtubeVideoId: null,
    spotifyUri: null,
    externalUrl: item.trackViewUrl || item.collectionViewUrl || "https://music.apple.com",
    durationMs,
    releaseDate,
    releaseYear,
    decade,
    language,
    genre,
    moodTags: Array.from(new Set([genre, decade, language])),
    hookStartSec: estimateHookStart(durationMs),
    energyScore: genre === "party-anthems" || genre === "edm" || genre === "punjabi-beats" ? 0.88 : 0.72,
  };
}

export async function searchItunesTracks(
  term: string,
  options: {
    country?: string;
    limit?: number;
    offset?: number;
    languageHint?: LanguageSlug;
  } = {}
): Promise<Track[]> {
  const country = options.country || "IN";
  const limit = Math.min(options.limit || 20, 50);
  const offset = Math.max(0, options.offset || 0);
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("country", country);
  url.searchParams.set("limit", String(limit));
  if (offset > 0) url.searchParams.set("offset", String(offset));

  const startedAt = Date.now();
  try {
    const res = await fetch(url.toString(), {
      next: { revalidate: 900 },
      headers: { Accept: "application/json" },
    });
    const latencyMs = Date.now() - startedAt;
    void db.logApiUsage({
      provider: "itunes",
      endpoint: "/search",
      statusCode: res.status,
      latencyMs,
    });

    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ItunesResult[] };
    const tracks = (data.results || [])
      .map((item) => mapItunesTrack(item, options.languageHint, term))
      .filter((t): t is Track => Boolean(t));

    return tracks;
  } catch {
    void db.logApiUsage({
      provider: "itunes",
      endpoint: "/search",
      statusCode: 500,
      latencyMs: Date.now() - startedAt,
    });
    return [];
  }
}

export async function lookupItunesAlbum(albumId: string): Promise<AlbumSummary | null> {
  const numericId = albumId.replace("itunes-album-", "");
  if (!/^\d+$/.test(numericId)) return null;

  const url = `https://itunes.apple.com/lookup?id=${numericId}&entity=song&country=IN`;
  const startedAt = Date.now();
  try {
    const res = await fetch(url, { next: { revalidate: 1800 } });
    void db.logApiUsage({
      provider: "itunes",
      endpoint: "/lookup?entity=song",
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: ItunesResult[] };
    const results = data.results || [];
    const albumItem = results.find((r) => r.wrapperType === "collection");
    if (!albumItem) return null;

    const releaseDate = albumItem.releaseDate || "2020-01-01";
    const year = new Date(releaseDate).getUTCFullYear() || 2020;
    const tracks = results
      .filter((r) => r.wrapperType === "track")
      .map((r) => mapItunesTrack(r))
      .filter((t): t is Track => Boolean(t));

    return {
      id: `itunes-album-${albumItem.collectionId}`,
      externalId: String(albumItem.collectionId),
      provider: "itunes",
      title: albumItem.collectionName || "Album",
      artistId: albumItem.artistId ? `itunes-artist-${albumItem.artistId}` : "",
      artistName: albumItem.artistName || "Unknown Artist",
      artworkUrl: upscaleArtwork(albumItem.artworkUrl100, 600),
      releaseDate,
      releaseYear: year,
      decade: getDecadeFromYear(year),
      genre: albumItem.primaryGenreName || "Music",
      trackCount: albumItem.trackCount || tracks.length,
      externalUrl: albumItem.collectionViewUrl || "https://music.apple.com",
      tracks,
    };
  } catch {
    return null;
  }
}

export async function lookupItunesArtist(artistIdOrName: string): Promise<ArtistSummary | null> {
  const numericMatch = artistIdOrName.match(/^(?:itunes-artist-)?(\d+)$/);
  let artistName = decodeURIComponent(artistIdOrName).replace("itunes-artist-", "");
  let artistMeta: ItunesResult | undefined;
  let tracks: Track[] = [];
  let albums: AlbumSummary[] = [];

  if (numericMatch) {
    const numericId = numericMatch[1];
    try {
      const [songsRes, albumsRes] = await Promise.all([
        fetch(`https://itunes.apple.com/lookup?id=${numericId}&entity=song&limit=25&country=IN`, {
          next: { revalidate: 1800 },
        }),
        fetch(`https://itunes.apple.com/lookup?id=${numericId}&entity=album&limit=12&country=IN`, {
          next: { revalidate: 1800 },
        }),
      ]);
      if (songsRes.ok) {
        const sData = (await songsRes.json()) as { results?: ItunesResult[] };
        artistMeta = (sData.results || []).find((r) => r.wrapperType === "artist");
        tracks = (sData.results || [])
          .filter((r) => r.wrapperType === "track")
          .map((r) => mapItunesTrack(r))
          .filter((t): t is Track => Boolean(t));
      }
      if (albumsRes.ok) {
        const aData = (await albumsRes.json()) as { results?: ItunesResult[] };
        albums = (aData.results || [])
          .filter((r) => r.wrapperType === "collection" && r.collectionId)
          .map((a) => {
            const yr = new Date(a.releaseDate || "2020-01-01").getUTCFullYear() || 2020;
            return {
              id: `itunes-album-${a.collectionId}`,
              externalId: String(a.collectionId),
              provider: "itunes" as const,
              title: a.collectionName || "Album",
              artistId: `itunes-artist-${numericId}`,
              artistName: a.artistName || artistMeta?.artistName || "Artist",
              artworkUrl: upscaleArtwork(a.artworkUrl100, 600),
              releaseDate: a.releaseDate || "",
              releaseYear: yr,
              decade: getDecadeFromYear(yr),
              genre: a.primaryGenreName || "Music",
              trackCount: a.trackCount || 0,
              externalUrl: a.collectionViewUrl || "https://music.apple.com",
            };
          });
      }
      if (artistMeta?.artistName) artistName = artistMeta.artistName;
    } catch {
      // Fallback below
    }
  }

  if (tracks.length === 0) {
    tracks = await searchItunesTracks(artistName, { country: "IN", limit: 20 });
  }

  if (!artistMeta && tracks.length === 0) return null;

  const primaryArt = tracks[0]?.artworkUrl || albums[0]?.artworkUrl || "";
  const genreSet = Array.from(new Set(tracks.map((t) => t.genre))).slice(0, 4);

  return {
    id: artistMeta?.artistId ? `itunes-artist-${artistMeta.artistId}` : `artist-${encodeURIComponent(artistName)}`,
    externalId: artistMeta?.artistId ? String(artistMeta.artistId) : artistName,
    provider: "itunes",
    name: artistMeta?.artistName || tracks[0]?.artistName || artistName,
    imageUrl: primaryArt,
    genres: genreSet.length ? genreSet : ["pop"],
    externalUrl: artistMeta?.artistViewUrl || tracks[0]?.externalUrl || "https://music.apple.com",
    topTracks: tracks,
    albums,
  };
}
