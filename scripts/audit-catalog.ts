import fs from "fs";
import path from "path";
import { getHomeCollections, searchCatalog } from "../src/lib/music/catalog";
import { LANGUAGES } from "../src/lib/music/taxonomy";
import { detectLanguageWithConfidence } from "../src/lib/catalog/normalizer";
import { normalizeBaseTitle, splitIndividualArtists } from "../src/lib/music/metadataUtils";
import type { Track } from "../src/types/music";

interface AuditRow {
  surface: string;
  title: string;
  artists: string;
  splitArtists: string;
  year: number;
  languageTag: string;
  playbackType: "youtube_full" | "audius_full" | "preview_only";
  missingArtist: boolean;
  variousArtists: boolean;
  collabString: boolean;
  duplicateTitle: boolean;
  yearOutsideRange: boolean;
  languageMismatch: boolean;
  previewOnly: boolean;
  mismatchReason: string;
}

function csvEscape(value: string | number | boolean): string {
  const s = String(value ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getPlaybackType(track: Track): "youtube_full" | "audius_full" | "preview_only" {
  if (track.youtubeVideoId) return "youtube_full";
  if (track.isFullTrack || track.provider === "audius") return "audius_full";
  return "preview_only";
}

function analyzeTrack(
  surface: string,
  track: Track,
  seenTitlesOnPage: Set<string>,
  yearRange?: [number, number]
): AuditRow {
  const normalizedList =
    track.artists && track.artists.length > 0
      ? track.artists.map((a) => a.name)
      : [];
  const split = normalizedList.length > 0 ? normalizedList : splitIndividualArtists(track.artistName);
  const rawArtist = (track.artistName || "").trim();
  const missingArtist = rawArtist.length === 0 || split.length === 0;
  const variousArtists = /\bvarious artists\b/i.test(rawArtist);
  // Flag ONLY if raw collab string is NOT backed by normalized individual artist entities
  const collabString =
    normalizedList.length === 0 &&
    (split.length > 1 || /[,&/]|\bfeat\.?|\bft\.?|\bwith\b/i.test(rawArtist));

  const normTitle = normalizeBaseTitle(track.title) || track.title.toLowerCase().trim();
  const duplicateTitle = seenTitlesOnPage.has(normTitle);
  seenTitlesOnPage.add(normTitle);

  const trackYear = track.originalYear || track.releaseYear;
  const yearOutsideRange = yearRange
    ? trackYear < yearRange[0] || trackYear > yearRange[1]
    : trackYear < 1930 || trackYear > 2026;

  const independent = detectLanguageWithConfidence({
    title: track.title,
    albumTitle: track.albumTitle,
    artistNames: split,
    genre: track.genre,
  });
  let languageMismatch = false;
  let mismatchReason = "";
  if (
    independent.confidence >= 0.7 &&
    independent.language !== "international" &&
    independent.language !== track.language
  ) {
    languageMismatch = true;
    mismatchReason = `detected=${independent.language} (${independent.source}), tagged=${track.language}`;
  }

  const playbackType = getPlaybackType(track);
  const previewOnly = playbackType === "preview_only";

  return {
    surface,
    title: track.title,
    artists: rawArtist,
    splitArtists: split.join(" | "),
    year: track.releaseYear,
    languageTag: track.language,
    playbackType,
    missingArtist,
    variousArtists,
    collabString,
    duplicateTitle,
    yearOutsideRange,
    languageMismatch,
    previewOnly,
    mismatchReason,
  };
}

async function main() {
  const rows: AuditRow[] = [];

  console.log("Auditing homepage sections...");
  const homeSections = await getHomeCollections();
  const seenHomeTitles = new Set<string>();
  const sectionYearRanges: Record<string, [number, number]> = {
    "recent-2026": [2020, 2026],
    "2010s": [2010, 2019],
    "2000s": [2000, 2009],
    "90s": [1990, 1999],
    "golden-cinema": [1930, 1989],
  };

  for (const section of homeSections) {
    for (const track of section.tracks) {
      rows.push(
        analyzeTrack(
          `home:${section.id}`,
          track,
          seenHomeTitles,
          sectionYearRanges[section.id]
        )
      );
    }
  }

  console.log(`Auditing ${LANGUAGES.length} language filters on /discover...`);
  for (const lang of LANGUAGES) {
    try {
      const tracks = await searchCatalog({ language: lang.slug, limit: 24 });
      const seenLangTitles = new Set<string>();
      for (const track of tracks) {
        const row = analyzeTrack(`discover:language=${lang.slug}`, track, seenLangTitles);
        if (track.language !== lang.slug && !row.languageMismatch) {
          row.languageMismatch = true;
          row.mismatchReason = `filter=${lang.slug}, tagged=${track.language}`;
        }
        rows.push(row);
      }
    } catch (err) {
      console.error(`Failed language ${lang.slug}:`, err);
    }
  }

  const outPath = path.join(process.cwd(), "scripts", "catalog-audit.csv");
  const header = [
    "surface",
    "title",
    "artists",
    "split_artists",
    "year",
    "language_tag",
    "playback_type",
    "missing_artist",
    "various_artists",
    "collab_string",
    "duplicate_title",
    "year_outside_range",
    "language_mismatch",
    "preview_only",
    "mismatch_reason",
  ].join(",");

  const csvLines = [
    header,
    ...rows.map((r) =>
      [
        r.surface,
        r.title,
        r.artists,
        r.splitArtists,
        r.year,
        r.languageTag,
        r.playbackType,
        r.missingArtist,
        r.variousArtists,
        r.collabString,
        r.duplicateTitle,
        r.yearOutsideRange,
        r.languageMismatch,
        r.previewOnly,
        r.mismatchReason,
      ]
        .map(csvEscape)
        .join(",")
    ),
  ];

  fs.writeFileSync(outPath, csvLines.join("\n"), "utf8");

  const homeRows = rows.filter((r) => r.surface.startsWith("home:"));
  const langRows = rows.filter((r) => r.surface.startsWith("discover:"));

  const countFlags = (subset: AuditRow[]) => ({
    total: subset.length,
    missingArtist: subset.filter((r) => r.missingArtist).length,
    variousArtists: subset.filter((r) => r.variousArtists).length,
    collabString: subset.filter((r) => r.collabString).length,
    duplicateTitle: subset.filter((r) => r.duplicateTitle).length,
    yearOutsideRange: subset.filter((r) => r.yearOutsideRange).length,
    languageMismatch: subset.filter((r) => r.languageMismatch).length,
    previewOnly: subset.filter((r) => r.previewOnly).length,
  });

  console.log("\n=== CATALOG AUDIT SUMMARY ===");
  console.log("CSV exported to:", outPath);
  console.log("Home summary:", countFlags(homeRows));
  console.log("Discover language filters summary:", countFlags(langRows));
  console.log("Combined total summary:", countFlags(rows));

  const marathiRows = rows.filter((r) => r.surface === "discover:language=marathi");
  console.log("Marathi filter summary:", countFlags(marathiRows));
  console.log(
    "Sample language mismatches:",
    rows
      .filter((r) => r.languageMismatch)
      .slice(0, 10)
      .map((r) => `${r.surface} | ${r.title} (${r.artists}) -> ${r.mismatchReason}`)
  );
}

void main();
