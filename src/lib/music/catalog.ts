import { db } from "@/lib/db/repository";
import { catalogRecordToTrack, catalogStore } from "@/lib/catalog/store";
import { normalizeTrackToCatalog } from "@/lib/catalog/normalizer";
import { searchAudiusTracks } from "@/lib/music/audius";
import { searchItunesTracks } from "@/lib/music/itunes";
import { searchSpotifyTracks } from "@/lib/music/spotify";
import { DECADES, GENRES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import { dedupeTracksGlobal } from "@/lib/music/metadataUtils";
import { curateTrackGenre } from "@/lib/music/genreCuration";
import { expandSearchQueries, matchesHinglishQuery } from "@/lib/music/transliterate";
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
  mood?: PartyMoodSlug | "";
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
  "ar rahman hindi",
  "shreya ghoshal",
  "sonu nigam kk",
  "asha bhosle",
  "mukesh old hindi",
  "kl saigal vintage",
  "udit narayan alka yagnik",
  "honey singh yo yo",
  "mc stan divine",
  "prateek kuhad anuv jain",
  "kirtidan gadhvi gujarati",
  "pawan singh bhojpuri",
  "zubeen garg assamese",
  "vijay prakash kannada",
  "bts blackpink",
  "bad bunny shakira",
];

export async function searchCatalog(filters: SearchFilters): Promise<Track[]> {
  const limit = Math.min(filters.limit || 24, 50);
  const offset = Math.max(0, filters.offset || 0);

  // 1. Owned Catalog First (strict verified-only filter across language, era, genre, mood, fullOnly)
  const ownedMatches = await catalogStore.queryVerifiedTracks({
    query: filters.query,
    decade: filters.decade,
    language: filters.language,
    genre: filters.genre,
    mood: filters.mood,
    fullOnly: filters.fullOnly,
    limit,
    offset,
  });

  // Indie is a discovery genre: combine the verified catalog with fresh provider results.
  // Rotate seed groups by page so users can keep discovering new artists without loosening genre quality.
  if (!filters.query?.trim() && filters.genre === "indie") {
    const indieSeeds = [
      "Bipul Chettri",
      "Anuv Jain",
      "Prateek Kuhad",
      "The Local Train",
      "When Chai Met Toast",
      "Sajjan Raj Vaidya",
      "Taba Chake",
      "Parekh and Singh",
      "Ritviz",
      "The Yellow Diary",
      "Lifafa",
      "Peter Cat Recording Co",
      "The F16s",
      "Parvaaz",
      "Swarathma",
      "Agam",
      "OAFF",
      "Ankur Tewari",
      "Nucleya",
      "The Doorbeen",
      "Cigarettes After Sex",
      "Tame Impala",
      "Arctic Monkeys",
      "The 1975",
      "Clairo",
      "beabadoobee",
      "Mitski",
      "Bon Iver",
      "Phoebe Bridgers",
      "Mac DeMarco",
      "Vampire Weekend",
      "The Strokes",
    ];
    const pageIndex = Math.floor(offset / limit);
    if (pageIndex >= Math.ceil(indieSeeds.length / 4)) return [];
    const seedStart = pageIndex * 4;
    const pageSeeds = indieSeeds.slice(seedStart, seedStart + 4);

    const [itunesBatches, spotifyBatches, audiusBatches] = await Promise.all([
      filters.fullOnly
        ? Promise.resolve([])
        : Promise.all(
            pageSeeds.map((seed) =>
              searchItunesTracks(seed, {
                country: "IN",
                limit: 18,
                languageHint: filters.language || undefined,
              })
            )
          ),
      filters.fullOnly
        ? Promise.resolve([])
        : Promise.all(
            pageSeeds.slice(0, 3).map((seed) =>
              searchSpotifyTracks(seed, 12, filters.language || undefined)
            )
          ),
      Promise.all(
        pageSeeds.slice(0, 2).map((seed) =>
          searchAudiusTracks(seed, {
            limit: 12,
            languageHint: filters.language || undefined,
          })
        )
      ),
    ]);

    const lowQualityMetadata =
      /\b(?:no copyright|playlist|podcast|interview|radio|top\s*\d+\s*picks|music blogs|full album|track\s*\d+|album\s*[:_]|bootleg|mashup|remix|edit)\b/i;
    const providerTracks = [
      ...itunesBatches.flat(),
      ...spotifyBatches.flat(),
      ...audiusBatches.flat(),
    ]
      .filter((track) => !lowQualityMetadata.test(track.title))
      .map((track) => {
        const artistNames = track.artistName
          .split(/\s*(?:,|&|\bfeat\.?\b|\bx\b)\s*/i)
          .filter(Boolean)
          .slice(0, 1)
          .map((name) => ({ name }));
        const genre = curateTrackGenre({
          title: track.title,
          albumTitle: track.albumTitle,
          genre: track.genre,
          artists: artistNames.length ? artistNames : [{ name: track.artistName }],
          independentPlatform: track.provider === "audius" && track.genre === "indie",
        });
        return {
          ...track,
          genre,
          moodTags: Array.from(new Set([...track.moodTags, genre])),
        };
      });

    let discovered = dedupeTracks([...ownedMatches, ...providerTracks]).filter(
      (track) => track.genre === "indie" && !lowQualityMetadata.test(track.title)
    );
    if (filters.language) {
      discovered = discovered.filter((track) => track.language === filters.language);
    }
    if (filters.fullOnly) {
      discovered = discovered.filter(
        (track) => track.isFullTrack || track.provider === "audius"
      );
    }

    discovered.sort((a, b) => {
      const fullA = a.isFullTrack || a.provider === "audius" ? 1 : 0;
      const fullB = b.isFullTrack || b.provider === "audius" ? 1 : 0;
      if (fullA !== fullB) return fullB - fullA;
      return Number(Boolean(b.previewUrl)) - Number(Boolean(a.previewUrl));
    });

    return discovered.slice(0, limit);
  }

  // For browse/filter pages (no free-text query), serve ONLY from our verified owned catalog
  if (!filters.query?.trim()) {
    if (filters.fullOnly && ownedMatches.length === 0) {
      // Supplement fullOnly browse with verified Audius tracks normalized into Track format
      const audiusRes = await searchAudiusTracks("bollywood indie pop", {
        limit,
        languageHint: filters.language || "english",
      });
      return dedupeTracks(
        audiusRes
          .map((r) => normalizeTrackToCatalog(r, { forceVerified: true }))
          .filter((x): x is NonNullable<typeof x> => Boolean(x && !x.track.hidden))
          .map((x) => catalogRecordToTrack(x.track))
      ).slice(0, limit);
    }
    return ownedMatches;
  }

  // When user runs an explicit search query and owned catalog already has a rich result page, return it cleanly
  if (ownedMatches.length >= Math.min(limit, 12) || offset > 0) {
    return ownedMatches;
  }

  const pageIdx = Math.floor(offset / limit);
  const terms: string[] = [];
  const langMeta = filters.language
    ? LANGUAGES.find((l) => l.slug === filters.language)
    : undefined;

  const moodMeta = filters.mood
    ? PARTY_MOODS.find((m) => m.slug === filters.mood)
    : undefined;
  const queryVariants = filters.query?.trim() ? expandSearchQueries(filters.query.trim()) : [];

  if (queryVariants.length > 0) {
    terms.push(queryVariants[queryVariants.length - 1]);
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
  if (moodMeta && !filters.query?.trim()) {
    terms.push(moodMeta.searchSeeds[pageIdx % moodMeta.searchSeeds.length]);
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

  const extraQueryVariant =
    queryVariants.length > 1 ? queryVariants[0] : null;

  const [itunesPrimary, itunesSecondarySeed, itunesTertiarySeed, itunesVariantSeed, spotifyTracks, audiusTracks] = await Promise.all([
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
    !filters.fullOnly && extraQueryVariant
      ? searchItunesTracks(extraQueryVariant, {
          country,
          limit: 15,
          offset: itunesOffset,
          languageHint: filters.language || undefined,
        })
      : Promise.resolve([]),
    filters.fullOnly
      ? Promise.resolve([])
      : searchSpotifyTracks(searchTerm, 15, filters.language || undefined),
    filters.fullOnly || !filters.language || filters.language === "english" || filters.language === "hindi" || filters.language === "punjabi"
      ? searchAudiusTracks(searchTerm, {
          limit: filters.fullOnly ? limit : 8,
          languageHint: filters.language || undefined,
        })
      : Promise.resolve([]),
  ]);

  let combined = dedupeTracks([
    ...ownedMatches,
    ...(filters.fullOnly
      ? audiusTracks
      : [
          ...itunesPrimary,
          ...itunesSecondarySeed,
          ...itunesTertiarySeed,
          ...itunesVariantSeed,
          ...spotifyTracks,
          ...audiusTracks,
        ])
      .map((raw) => normalizeTrackToCatalog(raw, { queryLanguageHint: filters.language || undefined }))
      .filter((x): x is NonNullable<typeof x> => Boolean(x && !x.track.hidden))
      .map((x) => catalogRecordToTrack(x.track)),
  ]);

  // Strict language filter: never leak another language when a language is explicitly chosen
  if (filters.language) {
    combined = combined.filter((t) => t.language === filters.language);
    if (combined.length < 6 && langMeta && !filters.query?.trim()) {
      const langBatches = await Promise.all(
        langMeta.searchSeeds.slice(0, 3).map((s) =>
          searchItunesTracks(s, {
            country,
            limit: 16,
            offset: itunesOffset,
            languageHint: filters.language || undefined,
          })
        )
      );
      combined = dedupeTracks([
        ...combined,
        ...langBatches.flat().filter((t) => t.language === filters.language),
      ]);
    }
  }

  // Genre filters must match the curated genre field only; mood tags are not genre metadata.
  if (filters.genre) {
    combined = combined.filter((track) => track.genre === filters.genre);
  }

  // Strict decade filter: never leak songs from another era (e.g. a 2009 song in 2020-2026)
  if (filters.decade && !filters.fullOnly) {
    const dec = DECADES.find((d) => d.slug === filters.decade);
    if (dec) {
      let strict = combined.filter(
        (t) => t.releaseYear >= dec.startYear && t.releaseYear <= dec.endYear
      );
      if (strict.length < 10) {
        const extraBatches = await Promise.all(
          dec.searchSeeds.slice(0, 4).map((seed) =>
            searchItunesTracks(
              filters.query?.trim()
                ? `${queryVariants[queryVariants.length - 1] || filters.query.trim()} ${seed}`
                : langMeta
                ? `${langMeta.name} ${seed}`
                : seed,
              { country, limit: 20, offset, languageHint: filters.language || undefined }
            )
          )
        );
        const extraStrict = extraBatches
          .flat()
          .filter(
            (t) =>
              t.releaseYear >= dec.startYear &&
              t.releaseYear <= dec.endYear &&
              (!filters.language || t.language === filters.language)
          );
        strict = dedupeTracks([...strict, ...extraStrict]);
      }
      combined = strict;
    }
  }

  if (filters.year) {
    combined = combined.filter((t) => t.releaseYear === filters.year);
  }

  // Hinglish / Indic match boost when searching by query
  if (filters.query?.trim()) {
    const qRaw = filters.query.trim();
    combined.sort((a, b) => {
      const aMatch = matchesHinglishQuery(`${a.title} ${a.artistName} ${a.albumTitle}`, qRaw) ? 1 : 0;
      const bMatch = matchesHinglishQuery(`${b.title} ${b.artistName} ${b.albumTitle}`, qRaw) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return Number(Boolean(b.previewUrl)) - Number(Boolean(a.previewUrl));
    });
  } else {
    // Prioritize tracks with playable audio streams
    combined.sort((a, b) => Number(Boolean(b.previewUrl)) - Number(Boolean(a.previewUrl)));
  }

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

export async function getHomeCollections(): Promise<HomeSection[]> {
  // Homepage rows read strictly from owned verified collections (never live API calls at render time)
  const collectionSpecs: Array<{
    slug: string;
    id: string;
    title: string;
    subtitle: string;
    badge: string;
    href: string;
  }> = [
    {
      slug: "editorial-hero-spotlight",
      id: "hero-spotlight",
      title: "Live Party Deck Preview",
      subtitle: "Verified party anthems queued in the interactive deck",
      badge: "NO-AUX DECK",
      href: "/party",
    },
    {
      slug: "editorial-trending",
      id: "trending",
      title: "Popular Right Now",
      subtitle: "High-rotation tracks across India & global charts",
      badge: "HOT",
      href: "/discover",
    },
    {
      slug: "editorial-india-languages",
      id: "india-regional",
      title: "Regional Cinema & Folk",
      subtitle: "Verified songs across Indian languages",
      badge: "INDIA",
      href: "/discover?language=marathi",
    },
  ];

  const globalSeenKeys = new Set<string>();
  const globalSeenTitles = new Set<string>();
  const sections: HomeSection[] = [];

  for (const spec of collectionSpecs) {
    const res = await catalogStore.getCollectionTracks(spec.slug, false);
    const deduped = dedupeTracksGlobal(res.tracks, globalSeenKeys, globalSeenTitles).slice(0, 8);
    // Strict minimum rule: never render homepage sections with fewer than 8 valid tracks
    if (deduped.length < 8) continue;
    sections.push({
      id: spec.id,
      title: res.collection?.title || spec.title,
      subtitle: res.collection?.subtitle || spec.subtitle,
      badge: res.collection?.badge || spec.badge,
      href: spec.href,
      tracks: deduped,
    });
  }

  return sections;
}

export async function generatePartyQueue(input: {
  mood: PartyMoodSlug;
  atmospherePrompt?: string;
  language?: LanguageSlug | "";
  decade?: DecadeSlug | "";
  fullOnly?: boolean;
  limit?: number;
}): Promise<Track[]> {
  // 1. Prefer verified owned catalog tracks matching mood/language/decade
  const owned = await catalogStore.queryVerifiedTracks({
    mood: input.atmospherePrompt ? undefined : input.mood,
    language: input.language,
    decade: input.decade,
    fullOnly: input.fullOnly,
    limit: Math.max(input.limit || 15, 18),
  });

  if (owned.length >= Math.min(input.limit || 12, 10)) {
    const head = owned.slice(0, 4);
    const rest = owned.slice(4).sort(() => Math.random() - 0.5);
    return [...head, ...rest].slice(0, input.limit || 15);
  }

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

  const normalizedLive = batches
    .flat()
    .map((r) => normalizeTrackToCatalog(r, { queryLanguageHint: input.language || undefined }))
    .filter((x): x is NonNullable<typeof x> => Boolean(x && !x.track.hidden))
    .map((x) => catalogRecordToTrack(x.track));

  let tracks = dedupeTracks([...owned, ...normalizedLive]).filter((t) => Boolean(t.previewUrl));
  if (tracks.length < 8) {
    tracks = dedupeTracks([...owned, ...normalizedLive]);
  }

  if (input.language) {
    const langFiltered = tracks.filter((t) => t.language === input.language);
    if (langFiltered.length > 0) tracks = langFiltered;
  }

  if (input.decade) {
    const dec = DECADES.find((d) => d.slug === input.decade);
    if (dec) {
      let filtered = tracks.filter(
        (t) => t.releaseYear >= dec.startYear && t.releaseYear <= dec.endYear
      );
      if (filtered.length < 6) {
        const extraDecade = await Promise.all(
          dec.searchSeeds.slice(0, 2).map((s) =>
            searchItunesTracks(s, {
              country: input.language === "english" ? "US" : "IN",
              limit: 12,
              languageHint: input.language || undefined,
            })
          )
        );
        filtered = dedupeTracks([
          ...filtered,
          ...extraDecade
            .flat()
            .filter((t) => t.releaseYear >= dec.startYear && t.releaseYear <= dec.endYear),
        ]);
      }
      tracks = filtered;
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
