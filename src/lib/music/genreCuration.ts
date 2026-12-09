import type { GenreSlug } from "@/types/music";

interface GenreCurationInput {
  title: string;
  albumTitle: string;
  genre: GenreSlug;
  artists: Array<{ name: string }>;
  independentPlatform?: boolean;
}

const INDIE_ARTISTS = new Set([
  "sajjan raj vaidya",
  "bipul chettri",
  "anuv jain",
  "ali saffudin",
  "nachiketa chakraborty",
  "prateek kuhad",
  "when chai met toast",
  "the local train",
  "taba chake",
  "lifafa",
  "parekh and singh",
  "the yellow diary",
  "peter cat recording co",
  "swoopna suman",
  "albatross",
  "ritviz",
  "nucleya",
  "ankur tewari",
  "the f16s",
  "parvaaz",
  "aswekeepsearching",
  "swarathma",
  "thermal and a quarter",
  "agam",
  "avial",
  "motherjane",
  "skyharbor",
  "the doorbeen",
  "oaff",
  "savera",
  "cigarettes after sex",
  "tame impala",
  "the 1975",
  "arctic monkeys",
  "bon iver",
  "phoebe bridgers",
  "mitski",
  "mac demarco",
  "clairo",
  "beabadoobee",
  "lorde",
  "vampire weekend",
  "the strokes",
  "florence and the machine",
]);

const FOLK_ARTISTS = new Set([
  "sharda sinha",
  "maithili thakur",
  "seema mishra",
  "bhupen hazarika",
  "mame khan",
  "swaroop khan",
  "aditya gadhvi",
  "jigardan gadhavi",
  "gyanu rana",
  "narayan gopal",
  "prajagbhakt",
]);

const SOUNDTRACK_CONTEXT = /\b(?:soundtrack|original motion picture|film score|ost)\b|\(from\s+["“]|\bfrom\s+["“][^"”]+["”]/i;
const FOLK_CONTEXT = /\b(?:folk|lok geet|lok geeth|bhajan|devotional|kirtan|marriage songs|wedding songs)\b/i;
const INDEPENDENT_RELEASE_CONTEXT = /\b(?:indie|independent release|independent artist)\b/i;

function normalizeArtist(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
}

/**
 * Correct legacy broad "indie" tags using explicit album/track metadata and a
 * small, reviewable artist allowlist. Unknown Singer/Songwriter metadata is not
 * enough evidence to call a release independent.
 */
export function curateTrackGenre(track: GenreCurationInput): GenreSlug {
  const context = `${track.title} ${track.albumTitle}`;
  const artistNames = track.artists.map((artist) => normalizeArtist(artist.name));

  if (SOUNDTRACK_CONTEXT.test(context)) return "soundtrack";
  if (FOLK_CONTEXT.test(context) || artistNames.some((name) => FOLK_ARTISTS.has(name))) {
    return "folk";
  }

  const hasIndependentArtist = artistNames.some((name) => INDIE_ARTISTS.has(name));
  if (hasIndependentArtist) return "indie";

  if (track.independentPlatform) return "indie";
  if (track.genre !== "indie") return track.genre;

  const hasIndependentRelease = INDEPENDENT_RELEASE_CONTEXT.test(context);
  return hasIndependentRelease ? "indie" : "pop";
}
