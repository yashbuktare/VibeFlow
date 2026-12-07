import { db } from "@/lib/db/repository";
import { getTrendingAudiusTracks, searchAudiusTracks } from "@/lib/music/audius";
import { searchItunesTracks } from "@/lib/music/itunes";
import { searchSpotifyTracks } from "@/lib/music/spotify";
import { DECADES, GENRES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import { dedupeTracksGlobal } from "@/lib/music/metadataUtils";
import { hasNonLatinScript, transliterateToRoman } from "@/lib/music/transliterate";
import type {
  DecadeSlug,
  FavoriteItem,
  GenreSlug,
  LanguageSlug,
  ListeningHistoryEntry,
  PartyMoodSlug,
  Track,
} from "@/types/music";

function dedupeTracks(tracks: Track[]): Track[] {
  return dedupeTracksGlobal(tracks);
}

export interface SearchFilters {
  query?: string;
  decade?: DecadeSlug | "";
  language?: LanguageSlug | "";
  genre?: GenreSlug | "";
  year?: number | null;
  limit?: number;
  offset?: number;
  fullOnly?: boolean;
}

const ALL_ERA_SEEDS = [
  "arijit singh",
  "diljit dosanjh",
  "anirudh ravichander",
  "pritam bollywood",
  "sanju rathod gulabi sadi",
  "ajay atul marathi",
  "devi sri prasad telugu",
  "the weeknd dua lipa",
  "kumar sanu 90s",
  "kishore kumar rd burman",
  "mohammed rafi lata mangeshkar",
  "badshah karan aujla",
  "sushin shyam malayalam",
  "bts blackpink",
  "bad bunny shakira",
];

export async function searchCatalog(filters: SearchFilters): Promise<Track[]> {
  const limit = Math.min(filters.limit || 24, 50);
  const offset = Math.max(0, filters.offset || 0);
  const pageIdx = Math.floor(offset / limit);
  const terms: string[] = [];
  const langMeta = filters.language
    ? LANGUAGES.find((l) => l.slug === filters.language)
    : undefined;

  if (filters.query?.trim()) {
    const rawQ = filters.query.trim();
    const expanded = hasNonLatinScript(rawQ) ? transliterateToRoman(rawQ) : rawQ;
    terms.push(expanded);
  }
  if (langMeta) {
    const baseSeedIdx = pageIdx * 3;
    terms.push(
      filters.query?.trim()
        ? langMeta.name
        : langMeta.searchSeeds[baseSeedIdx % langMeta.searchSeeds.length] || langMeta.name
    );
  }
  if (filters.genre) {
    const g = GENRES.find((item) => item.slug === filters.genre);
    if (g) terms.push(g.name);
  }
  if (filters.year) {
    terms.push(String(filters.year));
  } else if (filters.decade) {
    const d = DECADES.find((item) => item.slug === filters.decade);
    if (d && !filters.query?.trim() && !langMeta) {
      terms.push(d.searchSeeds[pageIdx % d.searchSeeds.length]);
    }
  }

  const defaultTerm =
    ALL_ERA_SEEDS[pageIdx % ALL_ERA_SEEDS.length] || "top bollywood pop hits 2025";
  const searchTerm = terms.join(" ").trim() || defaultTerm;
  const country = langMeta ? langMeta.countryCode.toUpperCase() : "IN";

  // When a language has many seeds (e.g. Marathi has 15 seeds = 5 distinct pages),
  // rotate through 3 fresh seeds per page before advancing iTunes offset!
  const seedCount = langMeta?.searchSeeds.length || 1;
  const cycleRound = Math.floor((pageIdx * 3) / seedCount);
  const itunesOffset =
    langMeta && !filters.query?.trim()
      ? cycleRound * 20
      : !filters.language && !filters.query?.trim() && !filters.decade && !filters.genre
      ? Math.floor(pageIdx / ALL_ERA_SEEDS.length) * 20
      : offset;

  const seed2 =
    langMeta && !filters.query?.trim()
      ? langMeta.searchSeeds[(pageIdx * 3 + 1) % seedCount]
      : !filters.language && !filters.query?.trim() && !filters.decade
      ? ALL_ERA_SEEDS[(pageIdx + 1) % ALL_ERA_SEEDS.length]
      : null;

  const seed3 =
    langMeta && !filters.query?.trim()
      ? langMeta.searchSeeds[(pageIdx * 3 + 2) % seedCount]
      : !filters.language && !filters.query?.trim() && !filters.decade
      ? ALL_ERA_SEEDS[(pageIdx + 2) % ALL_ERA_SEEDS.length]
      : null;

  const [itunesPrimary, itunesSecondarySeed, itunesTertiarySeed, spotifyTracks, audiusTracks] = await Promise.all([
    filters.fullOnly
      ? Promise.resolve([])
      : searchItunesTracks(searchTerm, {
          country,
          limit: Math.min(limit + 20, 50),
          offset: itunesOffset,
          languageHint: filters.language || undefined,
        }),
    !filters.fullOnly && seed2
      ? searchItunesTracks(seed2, {
          country,
          limit: 20,
          offset: itunesOffset,
          languageHint: filters.language || undefined,
        })
      : Promise.resolve([]),
    !filters.fullOnly && seed3
      ? searchItunesTracks(seed3, {
          country,
          limit: 20,
          offset: itunesOffset,
          languageHint: filters.language || undefined,
        })
      : Promise.resolve([]),
    filters.fullOnly ? Promise.resolve([]) : searchSpotifyTracks(searchTerm, 12),
    filters.fullOnly || !filters.language || filters.language === "english" || filters.language === "hindi"
      ? searchAudiusTracks(searchTerm, {
          limit: filters.fullOnly ? limit : 6,
          languageHint: filters.language || undefined,
        })
      : Promise.resolve([]),
  ]);

  let combined = dedupeTracks([
    ...(filters.fullOnly
      ? audiusTracks
      : [...itunesPrimary, ...itunesSecondarySeed, ...itunesTertiarySeed, ...spotifyTracks, ...audiusTracks]),
  ]);

  if (filters.language && filters.language !== "punjabi" && !filters.query?.trim()) {
    const filtered = combined.filter(
      (t) =>
        !(
          t.artistName.toLowerCase().includes("karan aujla") ||
          t.artistName.toLowerCase().includes("diljit dosanjh")
        )
    );
    if (filtered.length >= 6) combined = filtered;
  }

  // If filtering by decade without exact year, enrich with decade seeds and prioritize original-era releases
  if (filters.decade && !filters.fullOnly) {
    const dec = DECADES.find((d) => d.slug === filters.decade);
    if (dec) {
      const strict = combined.filter(
        (t) => t.releaseYear >= dec.startYear && t.releaseYear <= dec.endYear
      );
      if (strict.length >= 10) {
        combined = strict;
      } else {
        const extraBatches = await Promise.all(
          dec.searchSeeds.slice(0, 4).map((seed) =>
            searchItunesTracks(
              filters.query?.trim() ? `${filters.query.trim()} ${seed}` : seed,
              { country, limit: 20, offset, languageHint: filters.language || undefined }
            )
          )
        );
        const extraStrict = extraBatches
          .flat()
          .filter((t) => t.releaseYear >= dec.startYear && t.releaseYear <= dec.endYear);
        const strictMerged = dedupeTracks([...strict, ...extraStrict]);
        combined =
          strictMerged.length > 0
            ? strictMerged
            : dedupeTracks([...combined, ...extraBatches.flat()]);
      }
    }
  }

  if (filters.year) {
    const byYear = combined.filter((t) => t.releaseYear === filters.year);
    if (byYear.length > 0) combined = byYear;
  }

  // Prioritize tracks with playable audio streams
  combined.sort((a, b) => Number(Boolean(b.previewUrl)) - Number(Boolean(a.previewUrl)));

  const sliced = combined.slice(0, limit);
  void db.cacheTracks(sliced);
  return sliced;
}

export interface HomeSection {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  href: string;
  tracks: Track[];
}

let cachedHome: { sections: HomeSection[]; expiresAt: number } | null = null;

interface HomeSpec {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  href: string;
  queries: Array<{ term: string; languageHint?: LanguageSlug }>;
  country: string;
  yearRange?: [number, number];
  requireLanguage?: LanguageSlug;
}

export async function getHomeCollections(): Promise<HomeSection[]> {
  if (cachedHome && cachedHome.expiresAt > Date.now()) {
    return cachedHome.sections;
  }

  const specs: HomeSpec[] = [
    {
      id: "hero-spotlight",
      title: "Live Party Deck Preview",
      subtitle: "Host-ready anthems queued in the interactive Party preview",
      badge: "NO-AUX DECK",
      href: "/party",
      queries: [{ term: "sauda khara khara good newwz", languageHint: "hindi" }],
      country: "IN",
    },
    {
      id: "trending",
      title: "Popular Right Now",
      subtitle: "High-rotation tracks lighting up speakers across India & globally",
      badge: "HOT",
      href: "/discover?sort=trending",
      queries: [
        { term: "karan aujla tauba tauba" },
        { term: "arijit singh 2024 2025", languageHint: "hindi" },
        { term: "the weeknd sabrina carpenter", languageHint: "english" },
      ],
      country: "IN",
    },
    {
      id: "recent-2026",
      title: "2020–2026 Fresh Hits",
      subtitle: "Verified 2020–2026 releases, chartbusters & party anthems",
      badge: "2020–2026",
      href: "/discover?decade=2020-2026",
      queries: [
        { term: "anirudh leo" },
        { term: "ap dhillon", languageHint: "punjabi" },
        { term: "animal ranbir kapoor", languageHint: "hindi" },
      ],
      country: "IN",
      yearRange: [2020, 2026],
    },
    {
      id: "2010s",
      title: "2010s Favorites",
      subtitle: "2010–2019 Bollywood soundtracks, EDM drops & party classics",
      badge: "2010–2019",
      href: "/discover?decade=2010-2019",
      queries: [
        { term: "yeh jawaani hai deewani", languageHint: "hindi" },
        { term: "aashiqui 2", languageHint: "hindi" },
        { term: "calvin harris", languageHint: "english" },
      ],
      country: "IN",
      yearRange: [2010, 2019],
    },
    {
      id: "2000s",
      title: "2000s Hits",
      subtitle: "2000–2009 KK, Atif Aslam, Shaan & Y2K dance staples",
      badge: "2000–2009",
      href: "/discover?decade=2000-2009",
      queries: [
        { term: "kal ho naa ho", languageHint: "hindi" },
        { term: "jab we met", languageHint: "hindi" },
        { term: "dil chahta hai", languageHint: "hindi" },
        { term: "om shanti om", languageHint: "hindi" },
      ],
      country: "IN",
      yearRange: [2000, 2009],
    },
    {
      id: "90s",
      title: "90s Nostalgia & Retro Classics",
      subtitle: "Authentic 1990–1999 Bollywood cassettes, Indipop & Rahman",
      badge: "1990–1999",
      href: "/discover?decade=1990-1999",
      queries: [
        { term: "kumar sanu", languageHint: "hindi" },
        { term: "dilwale dulhania le jayenge", languageHint: "hindi" },
        { term: "udit narayan", languageHint: "hindi" },
      ],
      country: "IN",
      yearRange: [1990, 1999],
    },
    {
      id: "golden-cinema",
      title: "Golden Cinema Classics (1930s–1980s)",
      subtitle: "Authentic 1930s–1989 gems from K.L. Saigal, Mukesh, Rafi, Kishore & R.D. Burman",
      badge: "1930s–1989",
      href: "/discover?decade=1930-1959",
      queries: [
        { term: "kl saigal", languageHint: "hindi" },
        { term: "mohammed rafi", languageHint: "hindi" },
        { term: "kishore kumar", languageHint: "hindi" },
      ],
      country: "IN",
      yearRange: [1930, 1989],
    },
    {
      id: "punjabi-party",
      title: "Punjabi Party Collection",
      subtitle: "Verified Punjabi bangers & bhangra drops",
      badge: "PUNJABI",
      href: "/discover?language=punjabi",
      queries: [
        { term: "diljit dosanjh punjabi", languageHint: "punjabi" },
        { term: "sidhu moose wala", languageHint: "punjabi" },
      ],
      country: "IN",
      requireLanguage: "punjabi",
    },
    {
      id: "marathi-hits",
      title: "Marathi Hits & Classics",
      subtitle: "Gulabi Sadi, Sairat, Natarang, Ajay-Atul & Marathi favorites",
      badge: "MARATHI",
      href: "/discover?language=marathi",
      queries: [
        { term: "sanju rathod gulabi sadi", languageHint: "marathi" },
        { term: "sairat zingaat marathi", languageHint: "marathi" },
      ],
      country: "IN",
      requireLanguage: "marathi",
    },
  ];

  // Fetch regional tracks per language so "Regional Cinema & Folk" contains genuine tracks
  const regionalSpecs: Array<{ lang: LanguageSlug; label: string; query: string }> = [
    { lang: "marathi", label: "Marathi", query: "ajay atul marathi" },
    { lang: "tamil", label: "Tamil", query: "tamil" },
    { lang: "telugu", label: "Telugu", query: "telugu" },
    { lang: "gujarati", label: "Gujarati", query: "kirtidan gadhvi gujarati" },
    { lang: "bhojpuri", label: "Bhojpuri", query: "pawan singh bhojpuri" },
    { lang: "haryanvi", label: "Haryanvi", query: "sapna choudhary haryanvi" },
    { lang: "bengali", label: "Bengali", query: "mon majhi re" },
    { lang: "odia", label: "Odia", query: "humane sagar odia" },
    { lang: "assamese", label: "Assamese", query: "zubeen garg assamese" },
  ];

  async function runBatched<T>(tasks: Array<() => Promise<T>>, batchSize = 6): Promise<T[]> {
    const out: T[] = [];
    for (let i = 0; i < tasks.length; i += batchSize) {
      const slice = tasks.slice(i, i + batchSize).map((fn) => fn());
      out.push(...(await Promise.all(slice)));
    }
    return out;
  }

  const rawItunesBatches = await runBatched(
    specs.map((spec) => async () => {
      const results = await Promise.all(
        spec.queries.map((q) =>
          searchItunesTracks(q.term, {
            country: spec.country,
            limit: 8,
            languageHint: q.languageHint,
          })
        )
      );
      return { spec, tracks: results.flat() };
    }),
    3
  );

  const regionalBatches = await runBatched(
    regionalSpecs.map((rs) => async () => ({
      ...rs,
      tracks: await searchItunesTracks(rs.query, {
        country: "IN",
        limit: 4,
        languageHint: rs.lang,
      }),
    })),
    5
  );

  const audiusTrending = await getTrendingAudiusTracks(12);

  // Global dedupe across ALL homepage sections so zero songs repeat across rows
  const globalSeenKeys = new Set<string>();
  const globalSeenTitles = new Set<string>();

  const sections: HomeSection[] = rawItunesBatches.map(({ spec, tracks: candidateTracks }) => {
    let filtered = candidateTracks.filter((t) => Boolean(t.artworkUrl));
    if (spec.yearRange) {
      const [minY, maxY] = spec.yearRange;
      filtered = filtered.filter((t) => t.releaseYear >= minY && t.releaseYear <= maxY);
    }
    if (spec.requireLanguage) {
      filtered = filtered.filter((t) => t.language === spec.requireLanguage);
    }
    const deduped = dedupeTracksGlobal(filtered, globalSeenKeys, globalSeenTitles).slice(0, 12);
    void db.cacheTracks(deduped);
    return {
      id: spec.id,
      title: spec.title,
      subtitle: spec.subtitle,
      badge: spec.badge,
      href: spec.href,
      tracks: deduped,
    };
  });

  // Build All-India Regional Cinema & Folk with verified representation + accurate dynamic subtitle
  const regionalPicked: Track[] = [];
  const presentLabels: string[] = [];
  for (const rb of regionalBatches) {
    const matched = dedupeTracksGlobal(
      rb.tracks.filter((t) => Boolean(t.artworkUrl) && t.language === rb.lang),
      globalSeenKeys,
      globalSeenTitles
    ).slice(0, 2);
    if (matched.length > 0) {
      regionalPicked.push(...matched);
      presentLabels.push(rb.label);
    }
  }
  if (regionalPicked.length > 0) {
    void db.cacheTracks(regionalPicked);
    sections.push({
      id: "india-regional",
      title: "Regional Cinema & Folk",
      subtitle: presentLabels.join(", "),
      badge: "REGIONAL",
      href: "/discover?language=marathi",
      tracks: regionalPicked,
    });
  }

  const dedupedAudius = dedupeTracksGlobal(audiusTrending, globalSeenKeys, globalSeenTitles);
  if (dedupedAudius.length > 0) {
    sections.push({
      id: "full-length-open",
      title: "Full-Length Independent Streams",
      subtitle: "Complete open-license tracks via Audius protocol",
      badge: "FULL TRACK",
      href: "/discover?fullOnly=1",
      tracks: dedupedAudius,
    });
  }

  cachedHome = {
    sections,
    expiresAt: Date.now() + 1000 * 60 * 15,
  };
  return sections;
}

export async function generatePartyQueue(input: {
  mood: PartyMoodSlug;
  atmospherePrompt?: string;
  language?: LanguageSlug | "";
  decade?: DecadeSlug | "";
  limit?: number;
}): Promise<Track[]> {
  const moodMeta = PARTY_MOODS.find((m) => m.slug === input.mood) || PARTY_MOODS[0];
  const promptText = (input.atmospherePrompt || "").trim();
  const queries = [...moodMeta.searchSeeds];

  if (promptText) {
    queries.unshift(promptText);
  }
  if (input.language) {
    const lang = LANGUAGES.find((l) => l.slug === input.language);
    if (lang) queries[0] = `${queries[0]} ${lang.name}`;
  }

  const batches = await Promise.all(
    queries.slice(0, 4).map((q) =>
      searchItunesTracks(q, {
        country: input.language === "english" ? "US" : "IN",
        limit: 12,
        languageHint: input.language || undefined,
      })
    )
  );

  let tracks = dedupeTracks(batches.flat()).filter((t) => Boolean(t.previewUrl));
  if (tracks.length < 8) {
    tracks = dedupeTracks(batches.flat());
  }

  if (input.decade) {
    const dec = DECADES.find((d) => d.slug === input.decade);
    if (dec) {
      const filtered = tracks.filter(
        (t) => t.releaseYear >= dec.startYear && t.releaseYear <= dec.endYear
      );
      if (filtered.length >= 6) tracks = filtered;
    }
  }

  // Shuffle slightly for fresh party sets while keeping relevant hits near top
  const head = tracks.slice(0, 4);
  const rest = tracks.slice(4).sort(() => Math.random() - 0.5);
  const finalQueue = [...head, ...rest].slice(0, input.limit || 15);
  void db.cacheTracks(finalQueue);
  return finalQueue;
}

export async function getPersonalizedRecommendations(input: {
  history: ListeningHistoryEntry[];
  favorites: FavoriteItem[];
  preferredLanguages: LanguageSlug[];
  preferredGenres: GenreSlug[];
}): Promise<Track[]> {
  const recentArtists = Array.from(
    new Set([
      ...input.history.slice(0, 5).map((h) => h.track.artistName),
      ...input.favorites.filter((f) => f.track).slice(0, 4).map((f) => f.track!.artistName),
    ])
  ).slice(0, 3);

  const queries = recentArtists.length
    ? recentArtists
    : [
        `${input.preferredLanguages[0] || "hindi"} ${input.preferredGenres[0] || "bollywood"} hits`,
        `${input.preferredLanguages[1] || "punjabi"} top songs`,
      ];

  const batches = await Promise.all(
    queries.map((q) => searchItunesTracks(q, { country: "IN", limit: 8 }))
  );
  const heardIds = new Set(input.history.map((h) => h.track.id));
  const recs = dedupeTracks(batches.flat()).filter((t) => !heardIds.has(t.id));
  return (recs.length ? recs : dedupeTracks(batches.flat())).slice(0, 12);
}
