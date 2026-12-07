import fs from "fs";
import path from "path";

const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx > 0 && !line.trim().startsWith("#")) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}

import type {
  CatalogArtistRecord,
  CatalogTrackArtistRow,
  CatalogTrackRecord,
} from "../src/lib/catalog/normalizer";
import type { CatalogCollectionRecord } from "../src/lib/catalog/store";
import type { LanguageSlug, Track } from "../src/types/music";

type NormalizedEntry = {
  track: CatalogTrackRecord;
  artists: CatalogArtistRecord[];
  trackArtists: CatalogTrackArtistRow[];
};

const CURATED_COLLECTION_SEEDS: Array<{
  slug: string;
  type: "editorial" | "mood";
  title: string;
  subtitle: string;
  badge: string;
  queries: Array<{ term: string; languageHint?: LanguageSlug; forceVerified?: boolean }>;
  requireLanguage?: LanguageSlug;
}> = [
  {
    slug: "editorial-hero-spotlight",
    type: "editorial",
    title: "Live Party Deck Preview",
    subtitle: "Verified crowd-tested party starters",
    badge: "NO-AUX DECK",
    queries: [
      { term: "sauda khara khara good newwz", forceVerified: true },
      { term: "tauba tauba karan aujla", forceVerified: true },
      { term: "gulabi sadi sanju rathod", languageHint: "marathi", forceVerified: true },
      { term: "zingaat sairat ajay atul", languageHint: "marathi", forceVerified: true },
      { term: "kesariya arijit singh", languageHint: "hindi", forceVerified: true },
      { term: "chaleya jawan arijit", languageHint: "hindi", forceVerified: true },
      { term: "lalkara diljit dosanjh", languageHint: "punjabi", forceVerified: true },
      { term: "bom diggy diggy zack knight", languageHint: "hindi", forceVerified: true },
    ],
  },
  {
    slug: "editorial-trending",
    type: "editorial",
    title: "Popular Right Now",
    subtitle: "Verified high-rotation songs across India & globally",
    badge: "HOT",
    queries: [
      { term: "arijit singh sajni tainu khabar nahi", languageHint: "hindi", forceVerified: true },
      { term: "pritam satranga aabaad barbaad", languageHint: "hindi", forceVerified: true },
      { term: "karan aujla punjabi", languageHint: "punjabi", forceVerified: true },
      { term: "diljit dosanjh goat case", languageHint: "punjabi", forceVerified: true },
      { term: "the weeknd blinding lights", languageHint: "english", forceVerified: true },
      { term: "sabrina carpenter espresso", languageHint: "english", forceVerified: true },
      { term: "dua lipa levitating", languageHint: "english", forceVerified: true },
      { term: "anirudh ravichander tamil", languageHint: "tamil", forceVerified: true },
    ],
  },
  {
    slug: "editorial-marathi-classics",
    type: "editorial",
    title: "Marathi Classics & DJ Hits",
    subtitle: "Verified Marathi crowd favorites only — zero Hindi/Sindhi crossovers",
    badge: "MARATHI",
    requireLanguage: "marathi",
    queries: [
      { term: "sanju rathod gulabi sadi", languageHint: "marathi" },
      { term: "ajay atul sairat zingaat", languageHint: "marathi" },
      { term: "ajay atul natarang apsara", languageHint: "marathi" },
      { term: "lallati bhandar ajay atul", languageHint: "marathi" },
      { term: "vaishali samant aika dajiba", languageHint: "marathi" },
      { term: "kombadi palali marathi", languageHint: "marathi" },
      { term: "chandramukhi chandra marathi", languageHint: "marathi" },
      { term: "ved tuza marathi", languageHint: "marathi" },
    ],
  },
];

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const { isSupabaseConfigured } = await import("../src/lib/env");
  const { searchAudiusTracks, getTrendingAudiusTracks } = await import("../src/lib/music/audius");
  const { searchItunesTracks } = await import("../src/lib/music/itunes");
  const { DECADES, LANGUAGES, PARTY_MOODS } = await import("../src/lib/music/taxonomy");
  const { catalogStore } = await import("../src/lib/catalog/store");
  const { normalizeTrackToCatalog } = await import("../src/lib/catalog/normalizer");

  console.log(
    "Starting VibeFlow Catalog Ingestion Pipeline -> Target:",
    isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY
      ? "SUPABASE"
      : "LOCAL JSON (.vibeflow-data/catalog.json)"
  );

  const fetchItunesSafe = async (
    term: string,
    languageHint?: LanguageSlug,
    country = "IN",
    limit = 10
  ): Promise<Track[]> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await searchItunesTracks(term, { country, limit, languageHint });
        if (res.length > 0) return res;
      } catch {
        // retry once after backoff
      }
      await sleep(350);
    }
    return [];
  };

  const allEntriesMap = new Map<string, NormalizedEntry>();
  const pendingCollections: CatalogCollectionRecord[] = [];

  const ingestRawList = (
    rawList: Track[],
    opts: { queryLanguageHint?: LanguageSlug; forceVerified?: boolean } = {}
  ): string[] => {
    const addedIds: string[] = [];
    for (const raw of rawList) {
      const normalized = normalizeTrackToCatalog(raw, opts);
      if (!normalized) continue;
      if (normalized.track.hidden) continue;
      allEntriesMap.set(normalized.track.id, normalized);
      addedIds.push(normalized.track.id);
    }
    return addedIds;
  };

  // 1. Ingest Editorial Collections
  for (const col of CURATED_COLLECTION_SEEDS) {
    console.log(`Ingesting editorial collection: ${col.slug}...`);
    const ids: string[] = [];
    for (const q of col.queries) {
      const res = await fetchItunesSafe(q.term, q.languageHint, "IN", 8);
      let takenForSeed = 0;
      for (const raw of res) {
        const norm = normalizeTrackToCatalog(raw, {
          queryLanguageHint: q.languageHint,
          forceVerified: q.forceVerified,
        });
        if (!norm || norm.track.hidden || !norm.track.verified) continue;
        if (col.requireLanguage && norm.track.language !== col.requireLanguage) continue;
        allEntriesMap.set(norm.track.id, norm);
        if (!ids.includes(norm.track.id) && takenForSeed < 3) {
          ids.push(norm.track.id);
          takenForSeed += 1;
        }
      }
      await sleep(250);
    }
    if (ids.length >= 8 || col.slug === "editorial-hero-spotlight") {
      pendingCollections.push({
        id: `col-${col.slug}`,
        slug: col.slug,
        type: col.type,
        title: col.title,
        subtitle: col.subtitle,
        badge: col.badge,
        rules: { requireLanguage: col.requireLanguage || null },
        trackIds: ids.slice(0, 20),
      });
    }
  }

  // 2. Ingest Era Collections (1930 -> 2026) strictly enforcing originalYear
  for (const dec of DECADES) {
    console.log(`Ingesting era ${dec.slug}...`);
    const eraIds: string[] = [];
    for (const seed of dec.searchSeeds) {
      const res = await fetchItunesSafe(seed, undefined, "IN", 10);
      for (const raw of res) {
        const norm = normalizeTrackToCatalog(raw);
        if (!norm || norm.track.hidden || !norm.track.verified) continue;
        if (
          norm.track.originalYear < dec.startYear ||
          norm.track.originalYear > dec.endYear
        ) {
          continue;
        }
        allEntriesMap.set(norm.track.id, norm);
        if (!eraIds.includes(norm.track.id)) eraIds.push(norm.track.id);
      }
      await sleep(120);
    }
    if (eraIds.length > 0) {
      pendingCollections.push({
        id: `col-era-${dec.slug}`,
        slug: `era-${dec.slug}`,
        type: "era",
        title: dec.label,
        subtitle: dec.tagline,
        badge: dec.shortLabel,
        rules: { startYear: dec.startYear, endYear: dec.endYear },
        trackIds: eraIds.slice(0, 24),
      });
    }
  }

  // 3. Ingest All 33 Languages (filtering strictly verified matches per language)
  const regionalHighlightIds: string[] = [];
  for (const lang of LANGUAGES) {
    console.log(`Ingesting language ${lang.slug}...`);
    const langIds: string[] = [];
    for (const seed of lang.searchSeeds.slice(0, 3)) {
      const res = await fetchItunesSafe(seed, lang.slug, lang.countryCode.toUpperCase(), 12);
      for (const raw of res) {
        const norm = normalizeTrackToCatalog(raw, { queryLanguageHint: lang.slug });
        if (!norm || norm.track.hidden) continue;
        // Persist all entries (unverified stay out of public collections!)
        allEntriesMap.set(norm.track.id, norm);
        if (norm.track.verified && norm.track.language === lang.slug && !langIds.includes(norm.track.id)) {
          langIds.push(norm.track.id);
        }
      }
      await sleep(120);
    }
    if (langIds.length > 0) {
      pendingCollections.push({
        id: `col-lang-${lang.slug}`,
        slug: `lang-${lang.slug}`,
        type: "language",
        title: `${lang.name} (${lang.nativeName})`,
        subtitle: `${lang.regionLabel} hits & classics`,
        badge: lang.name.toUpperCase(),
        rules: { language: lang.slug },
        trackIds: langIds.slice(0, 30),
      });
      if (lang.regionGroup === "india" && langIds[0]) {
        regionalHighlightIds.push(langIds[0]);
      }
    }
  }

  if (regionalHighlightIds.length >= 8) {
    pendingCollections.push({
      id: "col-editorial-india-languages",
      slug: "editorial-india-languages",
      type: "editorial",
      title: "Regional Cinema & Folk",
      subtitle: "Verified songs across Indian languages",
      badge: "INDIA 22",
      rules: { regionGroup: "india" },
      trackIds: regionalHighlightIds,
    });
  }

  // 4. Ingest Party Moods & Occasion Packs
  for (const mood of PARTY_MOODS) {
    console.log(`Ingesting mood ${mood.slug}...`);
    const moodIds: string[] = [];
    for (const seed of mood.searchSeeds.slice(0, 2)) {
      const res = await fetchItunesSafe(seed, undefined, "IN", 10);
      for (const raw of res) {
        const norm = normalizeTrackToCatalog(raw);
        if (!norm || norm.track.hidden || !norm.track.verified) continue;
        allEntriesMap.set(norm.track.id, norm);
        if (!moodIds.includes(norm.track.id)) moodIds.push(norm.track.id);
      }
      await sleep(100);
    }
    if (moodIds.length > 0) {
      pendingCollections.push({
        id: `col-mood-${mood.slug}`,
        slug: `mood-${mood.slug}`,
        type: "mood",
        title: mood.name,
        subtitle: mood.description,
        badge: mood.energy,
        rules: { mood: mood.slug },
        trackIds: moodIds.slice(0, 24),
      });
    }
  }

  // 5. Ingest Full-Length Open Tracks (Audius)
  console.log("Ingesting Audius full-length streams...");
  try {
    const audiusTrending = await getTrendingAudiusTracks(16);
    const audiusHindi = await searchAudiusTracks("bollywood remix", { limit: 8, languageHint: "hindi" });
    const ids = ingestRawList([...audiusTrending, ...audiusHindi], { forceVerified: true });
    if (ids.length >= 8) {
      pendingCollections.push({
        id: "col-editorial-audius-full",
        slug: "editorial-audius-full",
        type: "editorial",
        title: "Full-Length Independent Streams",
        subtitle: "Complete open-license tracks via Audius",
        badge: "FULL TRACK",
        rules: { fullOnly: true },
        trackIds: ids.slice(0, 16),
      });
    }
  } catch {
    // non-fatal
  }

  // Deduplicate globally by (normalizedTitle + primaryArtistId) before persisting tracks
  const dedupedByKey = new Map<string, NormalizedEntry>();
  for (const entry of allEntriesMap.values()) {
    const key = `${entry.track.normalizedTitle}::${entry.track.primaryArtistId || ""}`;
    if (!dedupedByKey.has(key)) {
      dedupedByKey.set(key, entry);
    }
  }

  const batch = [...dedupedByKey.values()];
  const validTrackIds = new Set(batch.map((b) => b.track.id));
  const res = await catalogStore.upsertNormalizedBatch(batch, { writeSeed: true });

  // Persist collections AFTER tracks so Postgres FK constraints pass cleanly
  for (const col of pendingCollections) {
    col.trackIds = col.trackIds.filter((id) => validTrackIds.has(id));
    await catalogStore.upsertCollection(col, { writeSeed: true });
  }

  console.log("=== INGESTION COMPLETE ===");
  console.log("Normalized tracks persisted:", batch.length, res);
  console.log(
    "Verified tracks:",
    batch.filter((b) => b.track.verified && !b.track.hidden).length,
    "| Unverified (for /admin/catalog review):",
    batch.filter((b) => !b.track.verified).length
  );
}

void main();
