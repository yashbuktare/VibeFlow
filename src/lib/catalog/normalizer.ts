import { getDecadeFromYear, inferGenre, LANGUAGES } from "@/lib/music/taxonomy";
import {
  cleanMetadataText,
  extractOriginalYear,
  isCompilationSpamTrack,
  normalizeBaseTitle,
  splitIndividualArtists,
} from "@/lib/music/metadataUtils";
import type {
  CatalogArtistRole,
  CatalogPlaybackType,
  LanguageSlug,
  Track,
  TrackArtistRef,
} from "@/types/music";

export interface CatalogArtistRecord {
  id: string;
  name: string;
  normalizedName: string;
  imageUrl: string;
  providerIds: Record<string, string>;
}

export interface CatalogTrackRecord {
  id: string;
  title: string;
  normalizedTitle: string;
  albumTitle: string;
  artworkUrl: string;
  previewUrl: string | null;
  externalUrl: string;
  durationMs: number;
  hookStartSec: number;
  decade: Track["decade"];
  language: LanguageSlug;
  languageSource: string;
  languageConfidence: number;
  originalYear: number;
  releaseYear: number;
  genre: Track["genre"];
  primaryArtistId: string | null;
  playbackType: CatalogPlaybackType;
  youtubeVideoId: string | null;
  youtubeResolvedAt: string | null;
  providerIds: Record<string, string>;
  verified: boolean;
  hidden: boolean;
  playCount: number;
  artists: TrackArtistRef[];
}

export interface CatalogTrackArtistRow {
  trackId: string;
  artistId: string;
  role: CatalogArtistRole;
  position: number;
}

const MUSIC_DIRECTORS = new Set([
  "pritam",
  "a.r. rahman",
  "ar rahman",
  "r.d. burman",
  "rd burman",
  "ajay-atul",
  "ajay atul",
  "laxmikant-pyarelal",
  "sachin-jigar",
  "vishal-shekhar",
  "shankar-ehsaan-loy",
  "mithoon",
  "devi sri prasad",
  "anirudh ravichander",
  "sushin shyam",
  "ilaiyaraaja",
  "tanishk bagchi",
  "amaal mallik",
  "o.p. nayyar",
  "s.d. burman",
  "kalyanji-anandji",
]);

const CURATED_TRACK_OVERRIDES: Array<{
  titleIncludes: string[];
  albumOrArtistIncludes?: string[];
  language: LanguageSlug;
  originalYear?: number;
}> = [
  { titleIncludes: ["tauba tauba"], albumOrArtistIncludes: ["karan aujla", "bad newz"], language: "punjabi", originalYear: 2024 },
  { titleIncludes: ["sauda khara khara"], albumOrArtistIncludes: ["diljit", "sukhbir", "good newwz"], language: "punjabi", originalYear: 2019 },
  { titleIncludes: ["antidote"], albumOrArtistIncludes: ["karan aujla"], language: "punjabi", originalYear: 2024 },
  { titleIncludes: ["chaleya"], albumOrArtistIncludes: ["jawan", "arijit"], language: "hindi", originalYear: 2023 },
  { titleIncludes: ["arabic kuthu"], albumOrArtistIncludes: ["anirudh", "beast"], language: "tamil", originalYear: 2022 },
  { titleIncludes: ["gulabi sadi"], albumOrArtistIncludes: ["sanju rathod"], language: "marathi", originalYear: 2024 },
  { titleIncludes: ["zingaat"], albumOrArtistIncludes: ["ajay", "sairat"], language: "marathi", originalYear: 2016 },
  { titleIncludes: ["lallati bhandar"], language: "marathi", originalYear: 2013 },
  { titleIncludes: ["aika dajiba"], language: "marathi" },
  { titleIncludes: ["apsara aali"], language: "marathi", originalYear: 2010 },
  { titleIncludes: ["wajle ki bara"], language: "marathi", originalYear: 2010 },
  { titleIncludes: ["kombadi palali"], language: "marathi", originalYear: 2006 },
  { titleIncludes: ["mala ved lagale"], language: "marathi", originalYear: 2013 },
  { titleIncludes: ["yad lagla"], language: "marathi", originalYear: 2016 },
  { titleIncludes: ["sairat zaala ji"], language: "marathi", originalYear: 2016 },
  { titleIncludes: ["deva shree ganesha"], albumOrArtistIncludes: ["ajay", "agneepath"], language: "hindi", originalYear: 2012 },
  { titleIncludes: ["mauli mauli"], language: "marathi", originalYear: 2014 },
  { titleIncludes: ["chandra"], albumOrArtistIncludes: ["ajay", "chandramukhi", "shreya"], language: "marathi", originalYear: 2022 },
  { titleIncludes: ["ved tuza"], albumOrArtistIncludes: ["ajay", "ved"], language: "marathi", originalYear: 2022 },
  { titleIncludes: ["khel mandala"], language: "marathi", originalYear: 2009 },
  { titleIncludes: ["rani majhya malyamandi"], language: "marathi", originalYear: 2014 },
  { titleIncludes: ["shitti wajali gaadi sutali"], language: "marathi", originalYear: 2014 },
];

// Only unmistakable single-industry or regional allowlist cues
const CURATED_ARTIST_ALLOWLIST: Array<{ match: string; language: LanguageSlug; confidence: number }> = [
  { match: "sanju rathod", language: "marathi", confidence: 0.94 },
  { match: "ajay-atul", language: "marathi", confidence: 0.88 },
  { match: "ajay gogavale", language: "marathi", confidence: 0.9 },
  { match: "atul gogavale", language: "marathi", confidence: 0.9 },
  { match: "swapnil bandodkar", language: "marathi", confidence: 0.94 },
  { match: "vaishali samant", language: "marathi", confidence: 0.9 },
  { match: "anand shinde", language: "marathi", confidence: 0.95 },
  { match: "belashekar", language: "marathi", confidence: 0.92 },
  { match: "diljit dosanjh", language: "punjabi", confidence: 0.88 },
  { match: "karan aujla", language: "punjabi", confidence: 0.94 },
  { match: "sidhu moose wala", language: "punjabi", confidence: 0.97 },
  { match: "ap dhillon", language: "punjabi", confidence: 0.95 },
  { match: "shubh", language: "punjabi", confidence: 0.92 },
  { match: "babbu maan", language: "punjabi", confidence: 0.96 },
  { match: "gurdas maan", language: "punjabi", confidence: 0.96 },
  { match: "devi sri prasad", language: "telugu", confidence: 0.93 },
  { match: "s. thaman", language: "telugu", confidence: 0.93 },
  { match: "mm keeravaani", language: "telugu", confidence: 0.92 },
  { match: "ilaiyaraaja", language: "tamil", confidence: 0.92 },
  { match: "yuvan shankar raja", language: "tamil", confidence: 0.94 },
  { match: "harris jayaraj", language: "tamil", confidence: 0.93 },
  { match: "sushin shyam", language: "malayalam", confidence: 0.95 },
  { match: "vineeth sreenivasan", language: "malayalam", confidence: 0.94 },
  { match: "vijay prakash", language: "kannada", confidence: 0.84 },
  { match: "ravi basrur", language: "kannada", confidence: 0.9 },
  { match: "kirtidan gadhvi", language: "gujarati", confidence: 0.96 },
  { match: "aditya gadhvi", language: "gujarati", confidence: 0.95 },
  { match: "falguni pathak", language: "gujarati", confidence: 0.88 },
  { match: "pawan singh", language: "bhojpuri", confidence: 0.95 },
  { match: "khesari lal yadav", language: "bhojpuri", confidence: 0.96 },
  { match: "sapna choudhary", language: "haryanvi", confidence: 0.94 },
  { match: "renuka panwar", language: "haryanvi", confidence: 0.95 },
  { match: "anupam roy", language: "bengali", confidence: 0.9 },
  { match: "humane sagar", language: "odia", confidence: 0.96 },
  { match: "zubeen garg", language: "assamese", confidence: 0.9 },
  { match: "mame khan", language: "rajasthani", confidence: 0.94 },
  { match: "bipul chettri", language: "nepali", confidence: 0.96 },
  { match: "rahat fateh ali khan", language: "urdu", confidence: 0.88 },
  { match: "nusrat fateh ali khan", language: "urdu", confidence: 0.94 },
  { match: "sharda sinha", language: "maithili", confidence: 0.9 },
  { match: "kishore kumar", language: "hindi", confidence: 0.92 },
  { match: "mohammed rafi", language: "hindi", confidence: 0.92 },
  { match: "bappi lahiri", language: "hindi", confidence: 0.92 },
  { match: "lata mangeshkar", language: "hindi", confidence: 0.9 },
  { match: "kumar sanu", language: "hindi", confidence: 0.93 },
  { match: "udit narayan", language: "hindi", confidence: 0.9 },
  { match: "asha bhosle", language: "hindi", confidence: 0.9 },
  { match: "mukesh", language: "hindi", confidence: 0.94 },
  { match: "k.l. saigal", language: "hindi", confidence: 0.96 },
  { match: "arijit singh", language: "hindi", confidence: 0.88 },
  { match: "the weeknd", language: "english", confidence: 0.97 },
  { match: "dua lipa", language: "english", confidence: 0.97 },
  { match: "sabrina carpenter", language: "english", confidence: 0.97 },
  { match: "taylor swift", language: "english", confidence: 0.97 },
  { match: "calvin harris", language: "english", confidence: 0.97 },
  { match: "bts", language: "korean", confidence: 0.96 },
  { match: "blackpink", language: "korean", confidence: 0.96 },
  { match: "bad bunny", language: "spanish", confidence: 0.96 },
];

export function slugifyArtistName(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `artist-${clean || "unknown"}`;
}

export function normalizeArtistNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanDisplayTitle(rawTitle: string): string {
  return cleanMetadataText(rawTitle)
    .replace(/\s*-\s*(?:single|ep)\s*$/i, "")
    .replace(/\((?:feat|ft)\.?\s+[^)]+\)/gi, "")
    .replace(/\[(?:feat|ft)\.?\s+[^\]]+\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFeaturedFromTitle(rawTitle: string): string[] {
  const matches = [
    ...rawTitle.matchAll(/[\[(](?:feat|ft)\.?\s+([^)\]]+)[\])]/gi),
  ];
  const out: string[] = [];
  for (const m of matches) {
    out.push(...splitIndividualArtists(m[1]));
  }
  return Array.from(new Set(out));
}

export function extractNormalizedArtists(input: {
  artistName?: string;
  collectionArtistName?: string;
  title: string;
  youtubeChannel?: string;
  artworkUrl?: string;
}): {
  artists: CatalogArtistRecord[];
  roles: Array<{ artistId: string; role: CatalogArtistRole; position: number }>;
  primaryArtistId: string | null;
  hiddenUnknown: boolean;
} {
  let rawArtist = cleanMetadataText(input.artistName || "");
  if (!rawArtist || /\b(?:various artists|unknown artist|soundtrack)\b/i.test(rawArtist)) {
    rawArtist = cleanMetadataText(input.collectionArtistName || "");
  }
  if (!rawArtist && input.title.includes(" - ")) {
    rawArtist = cleanMetadataText(input.title.split(" - ")[0]);
  }
  if (!rawArtist && input.youtubeChannel) {
    rawArtist = cleanMetadataText(input.youtubeChannel.replace(/\s*-\s*topic$/i, ""));
  }

  const parsedCredits = splitIndividualArtists(rawArtist);
  const titleFeatured = extractFeaturedFromTitle(input.title);
  const allNames = Array.from(new Set([...parsedCredits, ...titleFeatured]));

  if (
    allNames.length === 0 ||
    (allNames.length === 1 && /\b(?:unknown|various artists)\b/i.test(allNames[0]))
  ) {
    const unknownId = "artist-unknown";
    return {
      artists: [
        {
          id: unknownId,
          name: "Unknown Artist",
          normalizedName: "unknown artist",
          imageUrl: "",
          providerIds: {},
        },
      ],
      roles: [{ artistId: unknownId, role: "primary", position: 0 }],
      primaryArtistId: unknownId,
      hiddenUnknown: true,
    };
  }

  const artists: CatalogArtistRecord[] = [];
  const roles: Array<{ artistId: string; role: CatalogArtistRole; position: number }> = [];

  // Choose primary performer (prefer first non-music-director if singers exist, else first credit)
  const nonComposerIdx = parsedCredits.findIndex(
    (n) => !MUSIC_DIRECTORS.has(n.toLowerCase())
  );
  const primaryIdx = nonComposerIdx >= 0 ? nonComposerIdx : 0;

  allNames.forEach((name, idx) => {
    const norm = normalizeArtistNameKey(name);
    const id = slugifyArtistName(name);
    artists.push({
      id,
      name,
      normalizedName: norm,
      imageUrl: idx === primaryIdx ? input.artworkUrl || "" : "",
      providerIds: {},
    });

    let role: CatalogArtistRole = "featured";
    if (idx === primaryIdx) {
      role = "primary";
    } else if (MUSIC_DIRECTORS.has(name.toLowerCase())) {
      role = "music_director";
    }

    roles.push({ artistId: id, role, position: idx });
  });

  return {
    artists,
    roles,
    primaryArtistId: artists[primaryIdx]?.id || artists[0]?.id || null,
    hiddenUnknown: false,
  };
}

const MARATHI_LEXICAL_MARKERS = [
  "gulabi sadi",
  "zingaat",
  "sairat",
  "lallati",
  "aika dajiba",
  "apsara",
  "wajle ki bara",
  "kombadi",
  "mauli",
  "maza",
  "majhya",
  "tujhya",
  "aahe",
  "naay",
  "karaycha",
  "patil",
  "marathi",
  "natarang",
  "katyar",
  "झिंगाट",
  "गुलाबी",
  "सैराट",
  "माझी",
  "तुझ्या",
  "आहे",
  "पाटील",
];

function hasMarathiMarker(text: string): boolean {
  return MARATHI_LEXICAL_MARKERS.some((marker) => {
    const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(text);
  });
}

export function detectLanguageWithConfidence(input: {
  title: string;
  albumTitle: string;
  artistNames: string[];
  genre: string;
  queryLanguageHint?: LanguageSlug;
}): {
  language: LanguageSlug;
  source: string;
  confidence: number;
  overrideYear?: number;
} {
  const titleLower = input.title.toLowerCase();
  const albumLower = input.albumTitle.toLowerCase();
  const artistsJoined = input.artistNames.join(" ").toLowerCase();
  const combinedMeta = `${input.title} ${input.albumTitle} ${artistsJoined}`;
  const lowerMeta = combinedMeta.toLowerCase();

  // Explicit Sindhi/Hindi guard so Sindhi covers of Marathi songs never leak into Marathi
  if (lowerMeta.includes("sindhi")) {
    return { language: "international", source: "explicit_keyword", confidence: 0.9 };
  }
  if (lowerMeta.includes("bollywood") || lowerMeta.includes("hindi")) {
    // Unless title explicitly says Marathi version
    if (!titleLower.includes("marathi")) {
      return { language: "hindi", source: "explicit_keyword", confidence: 0.88 };
    }
  }

  // 1. Curated song/film allowlist (highest certainty)
  for (const rule of CURATED_TRACK_OVERRIDES) {
    const titleHit = rule.titleIncludes.some((p) => titleLower.includes(p));
    if (!titleHit) continue;
    if (
      !rule.albumOrArtistIncludes ||
      rule.albumOrArtistIncludes.some(
        (k) => albumLower.includes(k) || artistsJoined.includes(k)
      )
    ) {
      return {
        language: rule.language,
        source: "curated_allowlist",
        confidence: 0.98,
        overrideYear: rule.originalYear,
      };
    }
  }

  // 2. Native script detection
  if (/[\u0980-\u09FF]/.test(combinedMeta)) {
    return {
      language: lowerMeta.includes("assam") || lowerMeta.includes("bihu") ? "assamese" : "bengali",
      source: "script_unicode",
      confidence: 0.98,
    };
  }
  if (/[\u0A00-\u0A7F]/.test(combinedMeta)) return { language: "punjabi", source: "script_unicode", confidence: 0.99 };
  if (/[\u0A80-\u0AFF]/.test(combinedMeta)) return { language: "gujarati", source: "script_unicode", confidence: 0.99 };
  if (/[\u0B00-\u0B7F]/.test(combinedMeta)) return { language: "odia", source: "script_unicode", confidence: 0.99 };
  if (/[\u0B80-\u0BFF]/.test(combinedMeta)) return { language: "tamil", source: "script_unicode", confidence: 0.99 };
  if (/[\u0C00-\u0C7F]/.test(combinedMeta)) return { language: "telugu", source: "script_unicode", confidence: 0.99 };
  if (/[\u0C80-\u0CFF]/.test(combinedMeta)) return { language: "kannada", source: "script_unicode", confidence: 0.99 };
  if (/[\u0D00-\u0D7F]/.test(combinedMeta)) return { language: "malayalam", source: "script_unicode", confidence: 0.99 };
  if (/[\uAC00-\uD7A3]/.test(combinedMeta)) return { language: "korean", source: "script_unicode", confidence: 0.99 };
  if (/[\u3040-\u30FF]/.test(combinedMeta)) return { language: "japanese", source: "script_unicode", confidence: 0.99 };
  if (/[\u0900-\u097F]/.test(combinedMeta)) {
    const isMarathi = hasMarathiMarker(lowerMeta);
    return {
      language: isMarathi ? "marathi" : "hindi",
      source: isMarathi ? "script_devanagari_marathi" : "script_devanagari_hindi",
      confidence: isMarathi ? 0.95 : 0.88,
    };
  }

  // 3. Curated artist allowlist (note: avoid forcing Avadhoot Gupte Hindi tracks into Marathi)
  if (artistsJoined.includes("avadhoot gupte")) {
    const isMarathi = hasMarathiMarker(lowerMeta);
    return {
      language: isMarathi ? "marathi" : "hindi",
      source: isMarathi ? "artist_and_marker" : "artist_hindi_crossover",
      confidence: 0.88,
    };
  }
  for (const item of CURATED_ARTIST_ALLOWLIST) {
    if (artistsJoined.includes(item.match)) {
      return {
        language: item.language,
        source: "artist_allowlist",
        confidence: item.confidence,
      };
    }
  }

  // 4. Explicit language/industry markers in title/album/genre
  const genreLower = input.genre.toLowerCase();
  const tagText = `${titleLower} ${albumLower} ${genreLower}`;
  if (tagText.includes("marathi") || hasMarathiMarker(tagText)) {
    return { language: "marathi", source: "metadata_keyword", confidence: 0.86 };
  }
  for (const l of LANGUAGES) {
    if (l.slug === "arabic" && titleLower.includes("arabic kuthu")) continue;
    if (l.slug !== "international" && new RegExp(`\\b${l.slug}\\b`, "i").test(tagText)) {
      return { language: l.slug, source: "metadata_keyword", confidence: 0.82 };
    }
  }
  if (tagText.includes("garba") || tagText.includes("dandiya")) {
    return { language: "gujarati", source: "metadata_keyword", confidence: 0.86 };
  }
  if (tagText.includes("bhangra")) {
    return { language: "punjabi", source: "metadata_keyword", confidence: 0.86 };
  }
  if (tagText.includes("tulu version") || tagText.includes("tulu")) {
    return { language: "tulu", source: "metadata_keyword", confidence: 0.85 };
  }

  // 5. Query context only (below verification threshold unless curated)
  if (input.queryLanguageHint && input.queryLanguageHint !== "international") {
    return {
      language: input.queryLanguageHint,
      source: "query_context",
      confidence: 0.45,
    };
  }

  return {
    language: "english",
    source: "default_fallback",
    confidence: 0.4,
  };
}

export function normalizeTrackToCatalog(
  raw: Track,
  options: {
    queryLanguageHint?: LanguageSlug;
    forceVerified?: boolean;
    youtubeChannel?: string;
    collectionArtistName?: string;
  } = {}
): {
  track: CatalogTrackRecord;
  artists: CatalogArtistRecord[];
  trackArtists: CatalogTrackArtistRow[];
} | null {
  const cleanTitle = cleanDisplayTitle(raw.title);
  if (!cleanTitle || isCompilationSpamTrack(cleanTitle, raw.artistName)) {
    return null;
  }

  const normalizedTitle = normalizeBaseTitle(cleanTitle) || cleanTitle.toLowerCase();
  const { artists, roles, primaryArtistId, hiddenUnknown } = extractNormalizedArtists({
    artistName: raw.artistName,
    collectionArtistName: options.collectionArtistName,
    title: raw.title,
    youtubeChannel: options.youtubeChannel,
    artworkUrl: raw.artworkUrl,
  });

  const detected = detectLanguageWithConfidence({
    title: raw.title,
    albumTitle: raw.albumTitle,
    artistNames: artists.map((a) => a.name),
    genre: raw.genre,
    queryLanguageHint: options.queryLanguageHint,
  });

  const extractedYear =
    detected.overrideYear ||
    extractOriginalYear(raw.title, raw.albumTitle, raw.releaseYear, raw.artistName);
  const originalYear = Math.min(raw.releaseYear || extractedYear, extractedYear);
  const playbackType: CatalogPlaybackType = raw.youtubeVideoId
    ? "youtube_full"
    : raw.isFullTrack || raw.provider === "audius"
    ? "audius_full"
    : "preview_only";

  // Verify Audius tracks only when artist + clean title exist; external query-context tracks require >= 0.7
  const verified =
    !hiddenUnknown && (Boolean(options.forceVerified) || detected.confidence >= 0.7);

  const trackId = raw.id || `vf-${normalizedTitle.slice(0, 32)}-${primaryArtistId || "x"}`;
  const track: CatalogTrackRecord = {
    id: trackId,
    title: cleanTitle,
    normalizedTitle,
    albumTitle: cleanMetadataText(raw.albumTitle || "Single"),
    artworkUrl: raw.artworkUrl || "",
    previewUrl: raw.previewUrl || null,
    externalUrl: raw.externalUrl || "",
    durationMs: raw.durationMs || 210000,
    hookStartSec: raw.hookStartSec || 45,
    decade: getDecadeFromYear(originalYear),
    language: detected.language,
    languageSource: detected.source,
    languageConfidence: detected.confidence,
    originalYear,
    releaseYear: raw.releaseYear || originalYear,
    genre: inferGenre(`${raw.genre || ""} ${raw.albumTitle || ""}`),
    primaryArtistId,
    playbackType,
    youtubeVideoId: raw.youtubeVideoId || null,
    youtubeResolvedAt: raw.youtubeVideoId ? new Date().toISOString() : null,
    providerIds: { [raw.provider]: raw.externalId },
    verified,
    hidden: hiddenUnknown || Boolean(raw.hidden),
    playCount: 0,
    artists: roles.map((r) => {
      const a = artists.find((item) => item.id === r.artistId)!;
      return { id: a.id, name: a.name, role: r.role };
    }),
  };

  return {
    track,
    artists,
    trackArtists: roles.map((r) => ({
      trackId,
      artistId: r.artistId,
      role: r.role,
      position: r.position,
    })),
  };
}
