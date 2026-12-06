import { db } from "@/lib/db/repository";
import { getTrendingAudiusTracks, searchAudiusTracks } from "@/lib/music/audius";
import { searchItunesTracks } from "@/lib/music/itunes";
import { searchSpotifyTracks } from "@/lib/music/spotify";
import { DECADES, GENRES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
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
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of tracks) {
    const key = `${t.title.toLowerCase()}::${t.artistName.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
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

  if (filters.query?.trim()) terms.push(filters.query.trim());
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
          dec.searchSeeds.slice(0, 2).map((seed) =>
            searchItunesTracks(
              filters.query?.trim() ? `${filters.query.trim()} ${seed}` : seed,
              { country, limit: 20, offset, languageHint: filters.language || undefined }
            )
          )
        );
        const extra = extraBatches.flat();
        const extraStrict = extra.filter(
          (t) => t.releaseYear >= dec.startYear && t.releaseYear <= dec.endYear
        );
        // Many 1930s-1980s cinema tracks are issued on digital remaster compilations with newer album releaseDate
        const merged = dedupeTracks([...strict, ...extraStrict, ...combined, ...extra]);
        combined = merged;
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

export async function getHomeCollections(): Promise<HomeSection[]> {
  if (cachedHome && cachedHome.expiresAt > Date.now()) {
    return cachedHome.sections;
  }

  const specs = [
    {
      id: "trending",
      title: "Trending Right Now",
      subtitle: "High-rotation tracks lighting up speakers across India & globally",
      badge: "HOT",
      href: "/discover?sort=trending",
      queries: ["diljit dosanjh karan aujla", "arijit singh 2025", "the weeknd sabrina carpenter"],
      country: "IN",
    },
    {
      id: "recent-2026",
      title: "2020–2026 Fresh Hits",
      subtitle: "Latest chartbusters, viral reels & modern club anthems",
      badge: "2020–2026",
      href: "/discover?decade=2020-2026",
      queries: ["new bollywood 2025 2026", "anirudh ravichander", "ap dhillon shubh"],
      country: "IN",
    },
    {
      id: "punjabi-party",
      title: "Punjabi Party Collection",
      subtitle: "Heavy basslines, bhangra drops & midnight drive essentials",
      badge: "PUNJABI",
      href: "/discover?language=punjabi",
      queries: ["diljit dosanjh party", "karan aujla", "sidhu moose wala"],
      country: "IN",
    },
    {
      id: "bollywood",
      title: "Bollywood Collections",
      subtitle: "Iconic cinema soundtracks from Pritam, A.R. Rahman & Mithoon",
      badge: "BOLLYWOOD",
      href: "/discover?genre=bollywood",
      queries: ["pritam bollywood hits", "vishal shekhar dance", "shreya ghoshal arijit"],
      country: "IN",
    },
    {
      id: "2010s",
      title: "2010s Favorites",
      subtitle: "Golden EDM festival drops, Arijit classics & peak party era",
      badge: "2010–2019",
      href: "/discover?decade=2010-2019",
      queries: ["yo yo honey singh badshah", "tamasha yeh jawaani hai deewani", "avicii calvin harris"],
      country: "IN",
    },
    {
      id: "2000s",
      title: "2000s Hits",
      subtitle: "KK, Shaan, Emraan Hashmi era & Y2K dance-floor staples",
      badge: "2000–2009",
      href: "/discover?decade=2000-2009",
      queries: ["kk bollywood hits", "atif aslam 2000s", "shaan sonu nigam 2000s"],
      country: "IN",
    },
    {
      id: "90s",
      title: "90s Nostalgia & Retro Classics",
      subtitle: "Evergreen 90s Bollywood cassettes, Indipop & retro grooves",
      badge: "1990–1999",
      href: "/discover?decade=1990-1999",
      queries: ["kumar sanu alka yagnik", "udit narayan 90s", "ar rahman dil se rangeela"],
      country: "IN",
    },
    {
      id: "golden-cinema",
      title: "Golden Cinema Classics (1930s–1980s)",
      subtitle: "Kishore Kumar, Mohammed Rafi, Lata Mangeshkar, R.D. Burman, Mukesh & classic global cinema",
      badge: "1930s–1989",
      href: "/discover?decade=1970-1979",
      queries: ["kishore kumar rd burman", "mohammed rafi lata mangeshkar", "mukesh kl saigal bappi lahiri"],
      country: "IN",
    },
    {
      id: "marathi-hits",
      title: "Marathi Hits & Classics (1950s–2026)",
      subtitle: "From Gulabi Sadi & Sairat to Natarang, Katyar & Sudhir Phadke classics",
      badge: "MARATHI",
      href: "/discover?language=marathi",
      queries: ["sanju rathod gulabi sadi", "sairat zingaat", "swapnil bandodkar bela shende"],
      country: "IN",
    },
    {
      id: "india-regional",
      title: "All-India Regional Cinema & Folk",
      subtitle: "Marathi, Tamil, Telugu, Gujarati, Bhojpuri, Haryanvi, Bengali, Odia & Assamese hits",
      badge: "ALL INDIA",
      href: "/discover?language=marathi",
      queries: ["marathi ajay atul sanju rathod", "bhojpuri gujarati haryanvi hits", "anirudh tamil thaman telugu"],
      country: "IN",
    },
    {
      id: "international",
      title: "International & World Cinema Hits",
      subtitle: "English, Korean K-Pop, Spanish Latin, Japanese J-Pop, Arabic & Afrobeats",
      badge: "WORLD",
      href: "/discover?language=korean",
      queries: ["dua lipa bruno mars", "bts blackpink bad bunny", "saad lamjarred burna boy stromae"],
      country: "US",
    },
  ];

  const [itunesSections, audiusTrending] = await Promise.all([
    Promise.all(
      specs.map(async (spec) => {
        const results = await Promise.all(
          spec.queries.map((q) => searchItunesTracks(q, { country: spec.country, limit: 8 }))
        );
        const tracks = dedupeTracks(results.flat())
          .filter((t) => Boolean(t.artworkUrl))
          .slice(0, 12);
        void db.cacheTracks(tracks);
        return {
          id: spec.id,
          title: spec.title,
          subtitle: spec.subtitle,
          badge: spec.badge,
          href: spec.href,
          tracks,
        };
      })
    ),
    getTrendingAudiusTracks(12),
  ]);

  const sections: HomeSection[] = [
    ...itunesSections,
    ...(audiusTrending.length > 0
      ? [
          {
            id: "full-length-open",
            title: "Full-Length Open Streams",
            subtitle: "100% full-length tracks streamed via Audius open music protocol",
            badge: "FULL TRACKS",
            href: "/discover?fullOnly=1",
            tracks: audiusTrending,
          },
        ]
      : []),
  ];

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
