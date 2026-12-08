import fs from "fs";
import path from "path";
import seedCatalogJson from "@/data/catalog-seed.json";
import { assertProductionDatabase, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { DECADES, inferGenre } from "@/lib/music/taxonomy";
import { curateTrackGenre } from "@/lib/music/genreCuration";
import { cleanMetadataText } from "@/lib/music/metadataUtils";
import { matchesHinglishQuery } from "@/lib/music/transliterate";
import {
  cleanDisplayTitle,
  extractNormalizedArtists,
  normalizeArtistNameKey,
  slugifyArtistName,
  type CatalogArtistRecord,
  type CatalogTrackArtistRow,
  type CatalogTrackRecord,
} from "@/lib/catalog/normalizer";
import type {
  CatalogCollectionType,
  DecadeSlug,
  GenreSlug,
  LanguageSlug,
  PartyMoodSlug,
  Track,
} from "@/types/music";

export interface CatalogCollectionRecord {
  id: string;
  slug: string;
  type: CatalogCollectionType;
  title: string;
  subtitle: string;
  badge: string;
  rules: Record<string, unknown>;
  trackIds: string[];
}

export interface LocalCatalogFile {
  artists: Record<string, CatalogArtistRecord>;
  tracks: Record<string, CatalogTrackRecord>;
  collections: Record<string, CatalogCollectionRecord>;
  updatedAt: string;
}

const RUNTIME_CATALOG_PATH = path.join(process.cwd(), ".vibeflow-data", "catalog.json");
const SEED_CATALOG_PATH = path.join(process.cwd(), "src", "data", "catalog-seed.json");
const BUNDLED_SEED = seedCatalogJson as unknown as LocalCatalogFile;

let supabaseSeededCheckDone = false;
let seedingPromise: Promise<void> | null = null;

async function ensureSupabaseSeeded(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>
): Promise<void> {
  if (supabaseSeededCheckDone) return;
  if (seedingPromise) return seedingPromise;

  seedingPromise = (async () => {
    try {
      const { count } = await admin
        .from("tracks")
        .select("id", { count: "exact", head: true });
      if ((count || 0) > 0) {
        supabaseSeededCheckDone = true;
        return;
      }
      await seedSupabaseFromBundledCatalog(admin);
      supabaseSeededCheckDone = true;
    } catch {
      // ignore and allow fallback read from bundled seed
    } finally {
      seedingPromise = null;
    }
  })();

  return seedingPromise;
}

export async function seedSupabaseFromBundledCatalog(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>
): Promise<{ tracksSeeded: number; collectionsSeeded: number }> {
  const artists = Object.values(BUNDLED_SEED.artists || {});
  const tracks = Object.values(BUNDLED_SEED.tracks || {});
  const collections = Object.values(BUNDLED_SEED.collections || {});

  for (let i = 0; i < artists.length; i += 200) {
    const slice = artists.slice(i, i + 200).map((a) => ({
      id: a.id,
      name: a.name,
      normalized_name: a.normalizedName,
      image_url: a.imageUrl || "",
      provider_ids: a.providerIds || {},
    }));
    await admin.from("catalog_artists").upsert(slice, { onConflict: "id" });
  }

  for (let i = 0; i < tracks.length; i += 200) {
    const slice = tracks.slice(i, i + 200).map((t) => ({
      id: t.id,
      title: t.title,
      normalized_title: t.normalizedTitle,
      album_title: t.albumTitle || "Single",
      artwork_url: t.artworkUrl || "",
      preview_url: t.previewUrl || null,
      external_url: t.externalUrl || "",
      duration_ms: t.durationMs || 210000,
      hook_start_sec: t.hookStartSec || 45,
      decade: t.decade || "2020-2026",
      language: t.language,
      language_source: t.languageSource || "heuristic",
      language_confidence: t.languageConfidence ?? 0.5,
      original_year: t.originalYear || t.releaseYear || 2020,
      release_year: t.releaseYear || t.originalYear || 2020,
      genre: t.genre || "pop",
      primary_artist_id: t.primaryArtistId || null,
      playback_type: t.playbackType || "preview_only",
      youtube_video_id: t.youtubeVideoId || null,
      youtube_resolved_at: t.youtubeResolvedAt || null,
      provider_ids: t.providerIds || {},
      verified: Boolean(t.verified),
      hidden: Boolean(t.hidden),
      play_count: t.playCount || 0,
    }));
    await admin.from("tracks").upsert(slice, { onConflict: "id" });

    const linkSlice = tracks.slice(i, i + 200).flatMap((t) =>
      (t.artists || []).map((a, idx) => ({
        track_id: t.id,
        artist_id: a.id,
        role: a.role,
        position: idx,
      }))
    );
    if (linkSlice.length > 0) {
      await admin
        .from("track_artists")
        .upsert(linkSlice, { onConflict: "track_id,artist_id,role" });
    }
  }

  const validIds = new Set(tracks.map((t) => t.id));
  for (const col of collections) {
    await admin.from("collections").upsert(
      {
        id: col.id,
        slug: col.slug,
        type: col.type,
        title: col.title,
        subtitle: col.subtitle || "",
        badge: col.badge || "",
        rules: col.rules || {},
      },
      { onConflict: "id" }
    );
    await admin.from("collection_tracks").delete().eq("collection_id", col.id);
    const links = (col.trackIds || [])
      .filter((tid) => validIds.has(tid))
      .map((tid, idx) => ({
        collection_id: col.id,
        track_id: tid,
        position: idx,
      }));
    if (links.length > 0) {
      await admin.from("collection_tracks").insert(links);
    }
  }

  return { tracksSeeded: tracks.length, collectionsSeeded: collections.length };
}

function readCatalogFile(): LocalCatalogFile {
  assertProductionDatabase();
  if (fs.existsSync(RUNTIME_CATALOG_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(RUNTIME_CATALOG_PATH, "utf8")) as Partial<LocalCatalogFile>;
      return {
        artists: parsed.artists || {},
        tracks: parsed.tracks || {},
        collections: parsed.collections || {},
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    } catch {
      // fall back to bundled seed
    }
  }
  return {
    artists: BUNDLED_SEED.artists || {},
    tracks: BUNDLED_SEED.tracks || {},
    collections: BUNDLED_SEED.collections || {},
    updatedAt: BUNDLED_SEED.updatedAt || new Date().toISOString(),
  };
}

function writeCatalogFile(data: LocalCatalogFile, alsoUpdateSeed = false): void {
  data.updatedAt = new Date().toISOString();
  const dir = path.dirname(RUNTIME_CATALOG_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(RUNTIME_CATALOG_PATH, JSON.stringify(data, null, 2), "utf8");
  if (alsoUpdateSeed) {
    const seedDir = path.dirname(SEED_CATALOG_PATH);
    if (!fs.existsSync(seedDir)) fs.mkdirSync(seedDir, { recursive: true });
    fs.writeFileSync(SEED_CATALOG_PATH, JSON.stringify(data, null, 2), "utf8");
  }
}

export function catalogRecordToTrack(rec: CatalogTrackRecord): Track {
  const displayArtists = rec.artists.map((a) => a.name);
  const primaryArtist = rec.artists.find((a) => a.role === "primary") || rec.artists[0];
  return {
    id: rec.id,
    externalId:
      rec.providerIds.itunes ||
      rec.providerIds.audius ||
      rec.providerIds.spotify ||
      rec.providerIds.editorial ||
      rec.id,
    provider: rec.providerIds.audius
      ? "audius"
      : rec.providerIds.spotify
      ? "spotify"
      : "itunes",
    title: rec.title,
    normalizedTitle: rec.normalizedTitle,
    artistId: primaryArtist?.id || rec.primaryArtistId || "artist-unknown",
    primaryArtistId: rec.primaryArtistId || undefined,
    artistName: displayArtists.join(", "),
    artists: rec.artists,
    albumId: `album-${rec.id}`,
    albumTitle: rec.albumTitle,
    artworkUrl: rec.artworkUrl,
    previewUrl: rec.previewUrl,
    youtubeVideoId: rec.youtubeVideoId,
    spotifyUri: null,
    externalUrl: rec.externalUrl,
    durationMs: rec.durationMs,
    isFullTrack: rec.playbackType !== "preview_only",
    playbackType: rec.playbackType,
    releaseDate: `${rec.originalYear}-01-01`,
    releaseYear: rec.originalYear,
    originalYear: rec.originalYear,
    decade: rec.decade,
    language: rec.language,
    languageSource: rec.languageSource,
    languageConfidence: rec.languageConfidence,
    genre: rec.genre,
    moodTags: [rec.genre, rec.decade, rec.language],
    hookStartSec: rec.hookStartSec,
    verified: rec.verified,
    hidden: rec.hidden,
  };
}

function hydrateSupabaseTrackRows(
  rows: Array<Record<string, unknown>>,
  artistsById: Map<string, CatalogArtistRecord>,
  trackArtistsByTrack: Map<string, CatalogTrackArtistRow[]>
): CatalogTrackRecord[] {
  return rows.map((r) => {
    const id = String(r.id);
    const links = (trackArtistsByTrack.get(id) || []).sort((a, b) => a.position - b.position);
    const artists = links
      .map((l) => {
        const a = artistsById.get(l.artistId);
        return a ? { id: a.id, name: a.name, role: l.role } : null;
      })
      .filter((x): x is { id: string; name: string; role: CatalogTrackArtistRow["role"] } => Boolean(x));

    if (artists.length === 0 && r.primary_artist_id) {
      const p = artistsById.get(String(r.primary_artist_id));
      if (p) artists.push({ id: p.id, name: p.name, role: "primary" });
    }

    return {
      id,
      title: String(r.title || ""),
      normalizedTitle: String(r.normalized_title || ""),
      albumTitle: String(r.album_title || "Single"),
      artworkUrl: String(r.artwork_url || ""),
      previewUrl: (r.preview_url as string | null) || null,
      externalUrl: String(r.external_url || ""),
      durationMs: Number(r.duration_ms || 210000),
      hookStartSec: Number(r.hook_start_sec || 45),
      decade: (r.decade as DecadeSlug) || "2020-2026",
      language: (r.language as LanguageSlug) || "hindi",
      languageSource: String(r.language_source || "heuristic"),
      languageConfidence: Number(r.language_confidence || 0.5),
      originalYear: Number(r.original_year || r.release_year || 2020),
      releaseYear: Number(r.release_year || r.original_year || 2020),
      genre: (r.genre as GenreSlug) || "pop",
      primaryArtistId: (r.primary_artist_id as string | null) || null,
      playbackType: (r.playback_type as CatalogTrackRecord["playbackType"]) || "preview_only",
      youtubeVideoId: (r.youtube_video_id as string | null) || null,
      youtubeResolvedAt: (r.youtube_resolved_at as string | null) || null,
      providerIds: (r.provider_ids as Record<string, string>) || {},
      verified: Boolean(r.verified),
      hidden: Boolean(r.hidden),
      playCount: Number(r.play_count || 0),
      artists,
    };
  });
}

export const catalogStore = {
  async upsertNormalizedBatch(
    items: Array<{
      track: CatalogTrackRecord;
      artists: CatalogArtistRecord[];
      trackArtists: CatalogTrackArtistRow[];
    }>,
    options: { writeSeed?: boolean } = {}
  ): Promise<{ added: number; updated: number }> {
    if (items.length === 0) return { added: 0, updated: 0 };

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const artistMap = new Map<string, CatalogArtistRecord>();
      for (const item of items) {
        for (const a of item.artists) artistMap.set(a.id, a);
      }
      const artistRows = [...artistMap.values()].map((a) => ({
        id: a.id,
        name: a.name,
        normalized_name: a.normalizedName,
        image_url: a.imageUrl,
        provider_ids: a.providerIds,
      }));
      if (artistRows.length > 0) {
        await admin.from("catalog_artists").upsert(artistRows, { onConflict: "id" });
      }

      const trackRows = items.map(({ track }) => ({
        id: track.id,
        title: track.title,
        normalized_title: track.normalizedTitle,
        album_title: track.albumTitle,
        artwork_url: track.artworkUrl,
        preview_url: track.previewUrl,
        external_url: track.externalUrl,
        duration_ms: track.durationMs,
        hook_start_sec: track.hookStartSec,
        decade: track.decade,
        language: track.language,
        language_source: track.languageSource,
        language_confidence: track.languageConfidence,
        original_year: track.originalYear,
        release_year: track.releaseYear,
        genre: track.genre,
        primary_artist_id: track.primaryArtistId,
        playback_type: track.playbackType,
        youtube_video_id: track.youtubeVideoId,
        youtube_resolved_at: track.youtubeResolvedAt,
        provider_ids: track.providerIds,
        verified: track.verified,
        hidden: track.hidden,
      }));
      await admin.from("tracks").upsert(trackRows, { onConflict: "id" });

      const linkRows = items.flatMap((i) =>
        i.trackArtists.map((ta) => ({
          track_id: ta.trackId,
          artist_id: ta.artistId,
          role: ta.role,
          position: ta.position,
        }))
      );
      if (linkRows.length > 0) {
        await admin
          .from("track_artists")
          .upsert(linkRows, { onConflict: "track_id,artist_id,role" });
      }
      return { added: items.length, updated: 0 };
    }

    const file = readCatalogFile();
    let added = 0;
    let updated = 0;

    for (const item of items) {
      for (const a of item.artists) {
        const existingArtist = file.artists[a.id];
        file.artists[a.id] = existingArtist
          ? {
              ...existingArtist,
              imageUrl: existingArtist.imageUrl || a.imageUrl,
              providerIds: { ...existingArtist.providerIds, ...a.providerIds },
            }
          : a;
      }

      const existingTrack = file.tracks[item.track.id];
      if (existingTrack) {
        updated += 1;
        // Preserve manual verification/hide state and already-resolved YouTube IDs
        file.tracks[item.track.id] = {
          ...item.track,
          youtubeVideoId: existingTrack.youtubeVideoId || item.track.youtubeVideoId,
          youtubeResolvedAt: existingTrack.youtubeResolvedAt || item.track.youtubeResolvedAt,
          playbackType:
            existingTrack.youtubeVideoId || item.track.youtubeVideoId
              ? "youtube_full"
              : item.track.playbackType,
          verified: existingTrack.verified || item.track.verified,
          hidden: existingTrack.hidden,
          playCount: existingTrack.playCount || 0,
          providerIds: { ...existingTrack.providerIds, ...item.track.providerIds },
        };
      } else {
        added += 1;
        file.tracks[item.track.id] = item.track;
      }
    }

    writeCatalogFile(file, options.writeSeed);
    return { added, updated };
  },

  async upsertCollection(
    col: CatalogCollectionRecord,
    options: { writeSeed?: boolean } = {}
  ): Promise<void> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("collections").upsert(
        {
          id: col.id,
          slug: col.slug,
          type: col.type,
          title: col.title,
          subtitle: col.subtitle,
          badge: col.badge,
          rules: col.rules,
        },
        { onConflict: "id" }
      );
      await admin.from("collection_tracks").delete().eq("collection_id", col.id);
      if (col.trackIds.length > 0) {
        await admin.from("collection_tracks").insert(
          col.trackIds.map((trackId, idx) => ({
            collection_id: col.id,
            track_id: trackId,
            position: idx,
          }))
        );
      }
      return;
    }

    const file = readCatalogFile();
    file.collections[col.slug] = col;
    writeCatalogFile(file, options.writeSeed);
  },

  async getCollectionTracks(slug: string, includeUnverified = false): Promise<{
    collection: CatalogCollectionRecord | null;
    tracks: Track[];
  }> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await ensureSupabaseSeeded(admin);
      const { data: colRow } = await admin
        .from("collections")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (colRow) {
        const { data: linkRows } = await admin
          .from("collection_tracks")
          .select("track_id, position")
          .eq("collection_id", colRow.id)
          .order("position", { ascending: true });

        const trackIds = (linkRows || []).map((l) => String(l.track_id));
        if (trackIds.length > 0) {
          let tQuery = admin.from("tracks").select("*").in("id", trackIds);
          if (!includeUnverified) tQuery = tQuery.eq("verified", true).eq("hidden", false);
          const { data: trackRows } = await tQuery;
          const hydrated = await hydrateRowsWithArtists(admin, trackRows || []);
          const map = new Map(hydrated.map((t) => [t.id, catalogRecordToTrack(t)]));
          const ordered = trackIds
            .map((id) => map.get(id))
            .filter((t): t is Track => Boolean(t));

          if (ordered.length > 0) {
            return {
              collection: {
                id: String(colRow.id),
                slug: String(colRow.slug),
                type: colRow.type as CatalogCollectionType,
                title: String(colRow.title),
                subtitle: String(colRow.subtitle || ""),
                badge: String(colRow.badge || ""),
                rules: (colRow.rules as Record<string, unknown>) || {},
                trackIds,
              },
              tracks: ordered,
            };
          }
        }
      }
      // Safe fallback to read-only bundled catalog if Supabase collections weren't seeded yet
      const col = BUNDLED_SEED.collections?.[slug] || null;
      if (!col) return { collection: null, tracks: [] };
      const tracks = col.trackIds
        .map((id) => BUNDLED_SEED.tracks?.[id])
        .filter((t): t is CatalogTrackRecord =>
          Boolean(t && (includeUnverified || (t.verified && !t.hidden && t.primaryArtistId !== "artist-unknown")))
        )
        .map(catalogRecordToTrack);
      return { collection: col, tracks };
    }

    const file = readCatalogFile();
    const col = file.collections[slug] || null;
    if (!col) return { collection: null, tracks: [] };
    const tracks = col.trackIds
      .map((id) => file.tracks[id])
      .filter((t): t is CatalogTrackRecord =>
        Boolean(t && (includeUnverified || (t.verified && !t.hidden && t.primaryArtistId !== "artist-unknown")))
      )
      .map(catalogRecordToTrack);
    return { collection: col, tracks };
  },

  async queryVerifiedTracks(filters: {
    query?: string;
    decade?: DecadeSlug | "";
    language?: LanguageSlug | "";
    genre?: GenreSlug | "";
    mood?: PartyMoodSlug | "";
    fullOnly?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<Track[]> {
    const limit = Math.min(filters.limit || 24, 50);
    const offset = Math.max(0, filters.offset || 0);

    // If mood collection exists in catalog, scope to its tracks first
    let candidates: CatalogTrackRecord[] = [];
    const admin = createSupabaseAdminClient();

    if (isSupabaseConfigured() && admin) {
      await ensureSupabaseSeeded(admin);
      let moodTrackIds: string[] | null = null;
      if (filters.mood) {
        const colRes = await this.getCollectionTracks(`mood-${filters.mood}`);
        if (colRes.tracks.length > 0) {
          moodTrackIds = colRes.tracks.map((t) => t.id);
        }
      }

      let q = admin
        .from("tracks")
        .select("*")
        .eq("verified", true)
        .eq("hidden", false)
        .neq("primary_artist_id", "artist-unknown")
        .order("play_count", { ascending: false })
        .limit(400);

      if (moodTrackIds) q = q.in("id", moodTrackIds);
      if (filters.language) q = q.eq("language", filters.language);
      if (filters.decade) {
        const dec = DECADES.find((d) => d.slug === filters.decade);
        if (dec) q = q.gte("original_year", dec.startYear).lte("original_year", dec.endYear);
      }
      if (filters.fullOnly) {
        q = q.in("playback_type", ["youtube_full", "audius_full"]);
      }

      const { data: rows } = await q;
      candidates = await hydrateRowsWithArtists(admin, rows || []);
      if (candidates.length === 0) {
        // Check if Supabase DB has zero tracks at all; if so serve read-only bundled verified tracks
        const { count } = await admin.from("tracks").select("id", { count: "exact", head: true });
        if ((count || 0) === 0) {
          let moodSet: Set<string> | null = null;
          if (filters.mood && BUNDLED_SEED.collections?.[`mood-${filters.mood}`]) {
            moodSet = new Set(BUNDLED_SEED.collections[`mood-${filters.mood}`].trackIds);
          }
          const dec = filters.decade ? DECADES.find((d) => d.slug === filters.decade) : undefined;
          candidates = Object.values(BUNDLED_SEED.tracks || {}).filter((t) => {
            if (!t.verified || t.hidden || t.primaryArtistId === "artist-unknown") return false;
            if (moodSet && !moodSet.has(t.id)) return false;
            if (filters.language && t.language !== filters.language) return false;
                if (dec && (t.originalYear < dec.startYear || t.originalYear > dec.endYear)) return false;
            if (filters.fullOnly && t.playbackType === "preview_only") return false;
            return true;
          });
        }
      }
    } else {
      const file = readCatalogFile();
      let moodSet: Set<string> | null = null;
      if (filters.mood && file.collections[`mood-${filters.mood}`]) {
        moodSet = new Set(file.collections[`mood-${filters.mood}`].trackIds);
      }

      const dec = filters.decade ? DECADES.find((d) => d.slug === filters.decade) : undefined;
      candidates = Object.values(file.tracks).filter((t) => {
        if (!t.verified || t.hidden || t.primaryArtistId === "artist-unknown") return false;
        if (moodSet && !moodSet.has(t.id)) return false;
        if (filters.language && t.language !== filters.language) return false;
        if (dec && (t.originalYear < dec.startYear || t.originalYear > dec.endYear)) return false;
        if (filters.fullOnly && t.playbackType === "preview_only") return false;
        return true;
      });
    }

    // Reclassify legacy broad "indie" tags from explicit release metadata before applying genre filters.
    candidates = candidates.map((track) => ({
      ...track,
      genre: curateTrackGenre(track),
    }));
    if (filters.genre) {
      candidates = candidates.filter((track) => track.genre === filters.genre);
    }

    if (filters.query?.trim()) {
      const qRaw = filters.query.trim();
      candidates = candidates.filter((t) => {
        const hay = `${t.title} ${t.artists.map((a) => a.name).join(" ")} ${t.albumTitle}`;
        return matchesHinglishQuery(hay, qRaw);
      });
    }

    // Deduplicate by normalizedTitle on page, prefer full tracks
    candidates.sort((a, b) => {
      const fullA = a.playbackType !== "preview_only" ? 1 : 0;
      const fullB = b.playbackType !== "preview_only" ? 1 : 0;
      if (fullA !== fullB) return fullB - fullA;
      return b.playCount - a.playCount;
    });

    const seenNorm = new Set<string>();
    const deduped: Track[] = [];
    for (const c of candidates) {
      const key = c.normalizedTitle || c.title.toLowerCase();
      if (seenNorm.has(key)) continue;
      seenNorm.add(key);
      deduped.push(catalogRecordToTrack(c));
    }

    return deduped.slice(offset, offset + limit);
  },

  async listAdminTracks(params: {
    status?: "unverified" | "hidden" | "verified" | "all";
    query?: string;
    limit?: number;
  }): Promise<{ tracks: CatalogTrackRecord[]; counts: { total: number; verified: number; unverified: number; hidden: number } }> {
    const limit = Math.min(params.limit || 100, 200);
    const admin = createSupabaseAdminClient();
    let all: CatalogTrackRecord[] = [];

    if (isSupabaseConfigured() && admin) {
      const { data: rows } = await admin
        .from("tracks")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(500);
      all = await hydrateRowsWithArtists(admin, rows || []);
    } else {
      all = Object.values(readCatalogFile().tracks);
    }

    const counts = {
      total: all.length,
      verified: all.filter((t) => t.verified && !t.hidden).length,
      unverified: all.filter((t) => !t.verified && !t.hidden).length,
      hidden: all.filter((t) => t.hidden).length,
    };

    const q = (params.query || "").trim().toLowerCase();
    const filtered = all.filter((t) => {
      if (params.status === "unverified" && (t.verified || t.hidden)) return false;
      if (params.status === "hidden" && !t.hidden) return false;
      if (params.status === "verified" && (!t.verified || t.hidden)) return false;
      if (q) {
        const hay = `${t.title} ${t.artists.map((a) => a.name).join(" ")} ${t.language}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return { tracks: filtered.slice(0, limit), counts };
  },

  async updateAdminTrack(
    trackId: string,
    patch: {
      verified?: boolean;
      hidden?: boolean;
      language?: LanguageSlug;
      originalYear?: number;
      artistName?: string;
      title?: string;
    }
  ): Promise<CatalogTrackRecord | null> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: existingRow } = await admin
        .from("tracks")
        .select("*")
        .eq("id", trackId)
        .maybeSingle();
      if (!existingRow) return null;

      const updateFields: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (patch.verified !== undefined) updateFields.verified = patch.verified;
      if (patch.hidden !== undefined) updateFields.hidden = patch.hidden;
      if (patch.language !== undefined) {
        updateFields.language = patch.language;
        updateFields.language_source = "admin_review";
        updateFields.language_confidence = 1.0;
      }
      if (patch.originalYear !== undefined) {
        updateFields.original_year = patch.originalYear;
      }
      if (patch.title !== undefined) {
        updateFields.title = cleanMetadataText(patch.title);
      }
      if (patch.artistName !== undefined) {
        const norm = extractNormalizedArtists({
          artistName: patch.artistName,
          title: patch.title || String(existingRow.title),
        });
        for (const a of norm.artists) {
          await admin.from("catalog_artists").upsert(
            {
              id: a.id,
              name: a.name,
              normalized_name: a.normalizedName,
              image_url: a.imageUrl,
              provider_ids: a.providerIds,
            },
            { onConflict: "id" }
          );
        }
        await admin.from("track_artists").delete().eq("track_id", trackId);
        await admin.from("track_artists").insert(
          norm.roles.map((r) => ({
            track_id: trackId,
            artist_id: r.artistId,
            role: r.role,
            position: r.position,
          }))
        );
        updateFields.primary_artist_id = norm.primaryArtistId;
      }

      await admin.from("tracks").update(updateFields).eq("id", trackId);
      const { data: updatedRows } = await admin.from("tracks").select("*").eq("id", trackId);
      return (await hydrateRowsWithArtists(admin, updatedRows || []))[0] || null;
    }

    const file = readCatalogFile();
    const existing = file.tracks[trackId];
    if (!existing) return null;

    const updated: CatalogTrackRecord = {
      ...existing,
      title: patch.title ? cleanMetadataText(patch.title) : existing.title,
      verified: patch.verified ?? existing.verified,
      hidden: patch.hidden ?? existing.hidden,
      language: patch.language ?? existing.language,
      languageSource: patch.language ? "admin_review" : existing.languageSource,
      languageConfidence: patch.language ? 1.0 : existing.languageConfidence,
      originalYear: patch.originalYear ?? existing.originalYear,
    };

    if (patch.artistName !== undefined) {
      const norm = extractNormalizedArtists({
        artistName: patch.artistName,
        title: updated.title,
        artworkUrl: updated.artworkUrl,
      });
      for (const a of norm.artists) {
        file.artists[a.id] = file.artists[a.id] || a;
      }
      updated.primaryArtistId = norm.primaryArtistId;
      updated.artists = norm.roles.map((r) => {
        const art = norm.artists.find((x) => x.id === r.artistId)!;
        return { id: art.id, name: art.name, role: r.role };
      });
      updated.hidden = norm.hiddenUnknown;
    }

    file.tracks[trackId] = updated;
    writeCatalogFile(file);
    return updated;
  },

  async importEditorialCsv(csvText: string): Promise<{
    importedTracks: number;
    updatedCollections: number;
  }> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return { importedTracks: 0, updatedCollections: 0 };

    // CSV columns: slug,type,collection_title,title,artist,original_year,language,genre
    const parseLine = (line: string): string[] => {
      const cols: string[] = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
          cols.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      cols.push(cur.trim());
      return cols;
    };

    const header = parseLine(lines[0]).map((h) => h.toLowerCase());
    const idxOf = (name: string) => header.indexOf(name);

    const items: Array<{
      track: CatalogTrackRecord;
      artists: CatalogArtistRecord[];
      trackArtists: CatalogTrackArtistRow[];
    }> = [];
    const colMap = new Map<string, CatalogCollectionRecord>();

    for (let i = 1; i < lines.length; i++) {
      const cols = parseLine(lines[i]);
      const rawTitle = cols[idxOf("title")] || "";
      const rawArtist = cols[idxOf("artist")] || "";
      if (!rawTitle || !rawArtist) continue;

      const slug = cols[idxOf("slug")] || "editorial-curated";
      const type = (cols[idxOf("type")] as CatalogCollectionType) || "editorial";
      const colTitle = cols[idxOf("collection_title")] || slug;
      const year = parseInt(cols[idxOf("original_year")] || "2020", 10) || 2020;
      const language = (cols[idxOf("language")] as LanguageSlug) || "hindi";
      const genre = (cols[idxOf("genre")] as GenreSlug) || inferGenre(colTitle);

      const cleanTitle = cleanDisplayTitle(rawTitle);
      const norm = extractNormalizedArtists({ artistName: rawArtist, title: cleanTitle });
      const trackId = `editorial-${slugifyArtistName(cleanTitle).replace("artist-", "")}-${norm.primaryArtistId || "x"}`;
      const dec = DECADES.find((d) => year >= d.startYear && year <= d.endYear)?.slug || "2020-2026";

      const track: CatalogTrackRecord = {
        id: trackId,
        title: cleanTitle,
        normalizedTitle: cleanTitle.toLowerCase(),
        albumTitle: colTitle,
        artworkUrl: "",
        previewUrl: null,
        externalUrl: `https://music.apple.com/in/search?term=${encodeURIComponent(`${cleanTitle} ${rawArtist}`)}`,
        durationMs: 220000,
        hookStartSec: 45,
        decade: dec,
        language,
        languageSource: "editorial_csv",
        languageConfidence: 1.0,
        originalYear: year,
        releaseYear: year,
        genre,
        primaryArtistId: norm.primaryArtistId,
        playbackType: "preview_only",
        youtubeVideoId: null,
        youtubeResolvedAt: null,
        providerIds: { editorial: trackId },
        verified: true,
        hidden: norm.hiddenUnknown,
        playCount: 10,
        artists: norm.roles.map((r) => {
          const a = norm.artists.find((item) => item.id === r.artistId)!;
          return { id: a.id, name: a.name, role: r.role };
        }),
      };

      items.push({
        track,
        artists: norm.artists,
        trackArtists: norm.roles.map((r) => ({
          trackId,
          artistId: r.artistId,
          role: r.role,
          position: r.position,
        })),
      });

      const existingCol = colMap.get(slug) || {
        id: `col-${slug}`,
        slug,
        type,
        title: colTitle,
        subtitle: `Curated editorial collection (${language})`,
        badge: language.toUpperCase(),
        rules: { language, source: "editorial_csv" },
        trackIds: [],
      };
      if (!existingCol.trackIds.includes(trackId)) {
        existingCol.trackIds.push(trackId);
      }
      colMap.set(slug, existingCol);
    }

    await this.upsertNormalizedBatch(items);
    for (const col of colMap.values()) {
      await this.upsertCollection(col);
    }
    return { importedTracks: items.length, updatedCollections: colMap.size };
  },

  async findArtistInCatalog(artistIdOrName: string): Promise<{
    artist: CatalogArtistRecord | null;
    tracks: Track[];
  }> {
    const cleanDecoded = decodeURIComponent(artistIdOrName);
    const targetNorm = normalizeArtistNameKey(cleanDecoded);
    const admin = createSupabaseAdminClient();

    if (isSupabaseConfigured() && admin) {
      const { data: artistRow } = await admin
        .from("catalog_artists")
        .select("*")
        .or(`id.eq.${cleanDecoded},normalized_name.eq.${targetNorm}`)
        .limit(1)
        .maybeSingle();
      if (!artistRow) return { artist: null, tracks: [] };
      const artist: CatalogArtistRecord = {
        id: String(artistRow.id),
        name: String(artistRow.name),
        normalizedName: String(artistRow.normalized_name),
        imageUrl: String(artistRow.image_url || ""),
        providerIds: (artistRow.provider_ids as Record<string, string>) || {},
      };
      const { data: taRows } = await admin
        .from("track_artists")
        .select("track_id")
        .eq("artist_id", artist.id);
      const ids = (taRows || []).map((r) => String(r.track_id));
      if (ids.length === 0) return { artist, tracks: [] };
      const { data: trackRows } = await admin
        .from("tracks")
        .select("*")
        .in("id", ids)
        .eq("verified", true)
        .eq("hidden", false);
      const hydrated = await hydrateRowsWithArtists(admin, trackRows || []);
      return { artist, tracks: hydrated.map(catalogRecordToTrack) };
    }

    const file = readCatalogFile();
    const artist =
      file.artists[cleanDecoded] ||
      Object.values(file.artists).find((a) => a.normalizedName === targetNorm) ||
      null;
    if (!artist) return { artist: null, tracks: [] };

    const tracks = Object.values(file.tracks)
      .filter(
        (t) =>
          t.verified &&
          !t.hidden &&
          (t.primaryArtistId === artist.id || t.artists.some((a) => a.id === artist.id))
      )
      .map(catalogRecordToTrack);
    return { artist, tracks };
  },
};

async function hydrateRowsWithArtists(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  rows: Array<Record<string, unknown>>
): Promise<CatalogTrackRecord[]> {
  if (rows.length === 0) return [];
  const trackIds = rows.map((r) => String(r.id));
  const { data: linkRows } = await admin
    .from("track_artists")
    .select("*")
    .in("track_id", trackIds);

  const artistIds = Array.from(
    new Set([
      ...(linkRows || []).map((l) => String(l.artist_id)),
      ...rows.map((r) => String(r.primary_artist_id || "")).filter(Boolean),
    ])
  );
  const artistsById = new Map<string, CatalogArtistRecord>();
  if (artistIds.length > 0) {
    const { data: artistRows } = await admin.from("catalog_artists").select("*").in("id", artistIds);
    for (const a of artistRows || []) {
      artistsById.set(String(a.id), {
        id: String(a.id),
        name: String(a.name),
        normalizedName: String(a.normalized_name),
        imageUrl: String(a.image_url || ""),
        providerIds: (a.provider_ids as Record<string, string>) || {},
      });
    }
  }

  const taByTrack = new Map<string, CatalogTrackArtistRow[]>();
  for (const l of linkRows || []) {
    const tid = String(l.track_id);
    const list = taByTrack.get(tid) || [];
    list.push({
      trackId: tid,
      artistId: String(l.artist_id),
      role: l.role as CatalogTrackArtistRow["role"],
      position: Number(l.position || 0),
    });
    taByTrack.set(tid, list);
  }

  return hydrateSupabaseTrackRows(rows, artistsById, taByTrack);
}
