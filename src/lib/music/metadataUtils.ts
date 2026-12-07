import type { Track } from "@/types/music";

const COMPILATION_CUES = [
  "best of",
  "greatest hits",
  "evergreen",
  "golden collection",
  "golden hits",
  "legends",
  "essential",
  "revisited",
  "tribute",
  "superhits",
  "classic",
  "retro",
  "anthology",
  "collection",
  "hits of",
  "hits,",
  "memorable",
  "immortal",
];

const CLASSIC_FILM_YEAR_MAP: Array<[string, number]> = [
  ["shahjehan", 1946],
  ["tansen", 1943],
  ["zindagi", 1940],
  ["awaara", 1951],
  ["awara", 1951],
  ["anarkali", 1953],
  ["shree 420", 1955],
  ["shri 420", 1955],
  ["chori chori", 1956],
  ["pyaasa", 1957],
  ["mother india", 1957],
  ["naya daur", 1957],
  ["madhumati", 1958],
  ["chalti ka naam gaadi", 1958],
  ["kaagaz ke phool", 1959],
  ["mughal-e-azam", 1960],
  ["mughal e azam", 1960],
  ["junglee", 1961],
  ["sahib bibi aur ghulam", 1962],
  ["bandini", 1963],
  ["sangam", 1964],
  ["guide", 1965],
  ["waqt", 1965],
  ["teesri manzil", 1966],
  ["jewel thief", 1967],
  ["padosan", 1968],
  ["aradhana", 1969],
  ["anand", 1971],
  ["kati patang", 1971],
  ["hare rama hare krishna", 1971],
  ["pakeezah", 1972],
  ["amar prem", 1972],
  ["yaadon ki baaraat", 1973],
  ["abhimaan", 1973],
  ["sholay", 1975],
  ["kabhi kabhie", 1976],
  ["amar akbar anthony", 1977],
  ["don", 1978],
  ["muqaddar ka sikandar", 1978],
  ["gol maal", 1979],
  ["karz", 1980],
  ["qurbani", 1980],
  ["silsila", 1981],
  ["disco dancer", 1982],
  ["masoom", 1983],
  ["mr. india", 1987],
  ["qayamat se qayamat tak", 1988],
  ["maine pyar kiya", 1989],
  ["aashiqui", 1990],
  ["saajan", 1991],
  ["roja", 1992],
  ["jo jeeta wohi sikandar", 1992],
  ["baazigar", 1993],
  ["hum aapke hain koun", 1994],
  ["1942: a love story", 1994],
  ["bombay", 1995],
  ["rangeela", 1995],
  ["dilwale dulhania le jayenge", 1995],
  ["raja hindustani", 1996],
  ["dil to pagal hai", 1997],
  ["border", 1997],
  ["dil se", 1998],
  ["kuch kuch hota hai", 1998],
  ["taal", 1999],
  ["hum dil de chuke sanam", 1999],
  ["kaho naa pyaar hai", 2000],
  ["mohabbatein", 2000],
  ["lagaan", 2001],
  ["dil chahta hai", 2001],
  ["kabhi khushi kabhie gham", 2001],
  ["devdas", 2002],
  ["kal ho naa ho", 2003],
  ["veer-zaara", 2004],
  ["rang de basanti", 2006],
  ["om shanti om", 2007],
  ["jab we met", 2007],
  ["rockstar", 2011],
  ["aashiqui 2", 2013],
  ["yeh jawaani hai deewani", 2013],
  ["tamasha", 2015],
  ["ae dil hai mushkil", 2016],
  ["sairat", 2016],
  ["kabir singh", 2019],
];

const CLASSIC_ARTIST_BASELINE_YEAR: Array<[string, number]> = [
  ["k.l. saigal", 1940],
  ["k.l.saigal", 1940],
  ["kl saigal", 1940],
  ["pankaj mullick", 1944],
  ["noor jehan", 1946],
  ["suraiya", 1949],
  ["shamshad begum", 1952],
  ["geeta dutt", 1956],
  ["talat mahmood", 1955],
  ["hemant kumar", 1958],
  ["manna dey", 1962],
  ["mukesh", 1964],
  ["mohammed rafi", 1965],
  ["kishore kumar", 1974],
  ["kumar sanu", 1994],
  ["udit narayan", 1996],
  ["alka yagnik", 1996],
];

/**
 * Resolves original song/film year instead of iTunes compilation re-upload year.
 */
export function extractOriginalYear(
  title: string,
  album: string,
  rawYear: number,
  artist: string
): number {
  const combined = `${title} ${album}`.toLowerCase();

  // 1. Check explicit original year tag e.g. "(1975)", "[1957]" earlier than digital release
  const yearMatch = combined.match(/[\[(](19[3-9]\d|20[0-2]\d)[\])]/);
  if (yearMatch) {
    const tagged = parseInt(yearMatch[1], 10);
    if (tagged >= 1930 && tagged <= rawYear) return tagged;
  }

  // 2. Match iconic soundtracks even on re-issued digital soundtracks
  for (const [filmCue, year] of CLASSIC_FILM_YEAR_MAP) {
    if (combined.includes(filmCue) && rawYear >= year) {
      return year;
    }
  }

  // 3. Only apply artist-era baselines when the album is clearly a later compilation/remaster
  const isCompilation = COMPILATION_CUES.some((cue) => combined.includes(cue));
  if (isCompilation && rawYear >= 1995) {
    const artistLower = artist.toLowerCase();
    for (const [artistCue, year] of CLASSIC_ARTIST_BASELINE_YEAR) {
      if (artistLower.includes(artistCue) && rawYear > year + 8) {
        return year;
      }
    }
  }

  return rawYear;
}

/**
 * Strips variant suffixes like (Encore), (Reprise), [From "..."], - Single so
 * duplicate versions of the same song collapse cleanly into one entry.
 */
export function normalizeBaseTitle(title: string): string {
  return title
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\((?:from|feat\.?|ft\.?|with|encore|reprise|unplugged|lofi|slowed|reverb|remix|acoustic|version|radio edit|title track|male|female|duet|remastered)[^)]*\)/gi, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s*-\s*(?:single|ep|from\b.*|remix\b.*|unplugged\b.*|encore\b.*)$/gi, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function splitIndividualArtists(artistName: string): string[] {
  const rawParts = artistName
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b|\/)\s*/i)
    .map((s) => s.trim())
    .filter((s) => {
      if (s.length < 2) return false;
      const low = s.toLowerCase();
      return low !== "various artists" && low !== "unknown artist" && low !== "soundtrack";
    });
  return Array.from(new Set(rawParts));
}

export function canonicalTrackKey(track: Pick<Track, "title" | "artistName">): string {
  const baseTitle = normalizeBaseTitle(track.title);
  const firstArtist = (splitIndividualArtists(track.artistName)[0] || track.artistName)
    .toLowerCase()
    .trim();
  return `${baseTitle}::${firstArtist}`;
}

export function dedupeTracksGlobal(
  tracks: Track[],
  seenKeys: Set<string> = new Set(),
  seenBaseTitles: Set<string> = new Set()
): Track[] {
  const out: Track[] = [];
  for (const t of tracks) {
    const baseTitle = normalizeBaseTitle(t.title);
    const key = canonicalTrackKey(t);
    // Collapse same song variants across slightly different artist credits (e.g. Kabira vs Kabira (Encore))
    if (seenKeys.has(key) || (baseTitle.length >= 4 && seenBaseTitles.has(baseTitle))) {
      continue;
    }
    seenKeys.add(key);
    if (baseTitle.length >= 4) seenBaseTitles.add(baseTitle);
    out.push(t);
  }
  return out;
}
