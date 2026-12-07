import { hasNonLatinScript, transliterateToRoman } from "@/lib/music/transliterate";
import { DECADES } from "@/lib/music/taxonomy";
import { formatDisplayArtists } from "@/lib/music/metadataUtils";
import type { DecadeSlug, GuessEraState, PartyQueueItem, PartySession, Track } from "@/types/music";

/**
 * Extracts normalized Roman-alphabet letters from track titles
 * (Devanagari & regional scripts aware for Antakshari).
 */
function stripTitleNoise(title: string): string {
  return title
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s*-\s*(?:single|ep|remix|unplugged|lofi|reprise).*$/gi, "")
    .trim();
}

function stripTrailingIndicMatras(text: string): string {
  // Strip Devanagari vowel signs (093E..094F), anusvara/visarga (0901..0903), nukta (093C)
  // so e.g. "कबीरा" ends on base consonant "र" -> "R" instead of "AA" -> "A".
  return text.replace(/[\u0901-\u0903\u093C\u093E-\u094F\u0951-\u0957]+$/g, "");
}

function toComparableLatin(title: string, stripTrailingMatra = false): string {
  const cleaned = stripTitleNoise(title);
  const prepared = stripTrailingMatra ? stripTrailingIndicMatras(cleaned) : cleaned;
  const roman = hasNonLatinScript(prepared) ? transliterateToRoman(prepared) : prepared;
  return roman.replace(/[^a-zA-Z]/g, "").toUpperCase();
}

export function extractFirstSongLetter(title: string): string {
  const chars = toComparableLatin(title, false);
  return chars[0] || "A";
}

export function extractNextAntakshariLetter(title: string): string {
  const chars = toComparableLatin(title, true);
  return chars[chars.length - 1] || "M";
}

export function isAntakshariMatch(expectedLetter: string, candidateTitle: string): boolean {
  const expected = expectedLetter.trim().toUpperCase();
  if (!expected) return true;
  const firstRoman = extractFirstSongLetter(candidateTitle);
  if (firstRoman === expected) return true;
  // Also allow phonetic equivalences (e.g. C/K, J/Z, V/W, S/SH)
  if ((expected === "K" && firstRoman === "C") || (expected === "C" && firstRoman === "K")) return true;
  if ((expected === "J" && firstRoman === "Z") || (expected === "Z" && firstRoman === "J")) return true;
  if ((expected === "V" && firstRoman === "W") || (expected === "W" && firstRoman === "V")) return true;
  return false;
}

/**
 * Fair-queue round-robin ordering by guest:
 * Guarantees no guest has back-to-back songs while other guests are waiting,
 * while ordering each round by net vote count.
 */
export function sortFairQueue(items: PartyQueueItem[]): PartyQueueItem[] {
  if (items.length <= 1) return [...items];

  const byGuest = new Map<string, PartyQueueItem[]>();
  const sorted = [...items].sort((a, b) => b.votesCount - a.votesCount || a.position - b.position);

  for (const item of sorted) {
    const author = (item.addedByName || "Guest").trim().toLowerCase();
    const bucket = byGuest.get(author) || [];
    bucket.push(item);
    byGuest.set(author, bucket);
  }

  const result: PartyQueueItem[] = [];
  let hasRemaining = true;
  while (hasRemaining) {
    hasRemaining = false;
    const roundCandidates: PartyQueueItem[] = [];
    for (const bucket of byGuest.values()) {
      if (bucket.length > 0) {
        roundCandidates.push(bucket.shift()!);
        if (bucket.length > 0) hasRemaining = true;
      }
    }
    roundCandidates.sort((a, b) => b.votesCount - a.votesCount || a.position - b.position);
    result.push(...roundCandidates);
  }

  return result;
}

/**
 * Computes active-guest skip threshold (defaults to 40% of active non-banned guests, minimum 2 unless solo).
 */
export function getSkipThreshold(activeGuestCount: number, thresholdPct = 40): number {
  const clampedCount = Math.max(1, activeGuestCount);
  if (clampedCount === 1) return 1;
  const pct = Math.min(90, Math.max(20, thresholdPct || 40));
  return Math.max(2, Math.ceil((clampedCount * pct) / 100));
}

export function createGuessEraQuestion(
  track: Track,
  prevScores: Record<string, number> = {}
): GuessEraState {
  const allSlugs = DECADES.map((d) => d.slug);
  const correct: DecadeSlug = track.decade || "2010-2019";
  const distractors = allSlugs
    .filter((s) => s !== correct)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  const options = [correct, ...distractors].sort((a, b) => a.localeCompare(b));
  return {
    status: "active",
    questionTrackId: track.id,
    questionTitle: `${track.title} — ${formatDisplayArtists(track.artistName)}`,
    correctDecade: correct,
    options,
    guesses: {},
    scores: prevScores,
    startedAt: new Date().toISOString(),
  };
}

export interface PartyRecapStats {
  topSong: string;
  topSongVotes: number;
  mostSkippedSong: string;
  mvpGuest: string;
  mostPlayedEra: string;
  totalVotes: number;
  guestCount: number;
}

export function computePartyRecap(party: PartySession): PartyRecapStats {
  const candidates = [
    ...(party.currentTrack
      ? [
          {
            title: party.currentTrack.title,
            artist: formatDisplayArtists(party.currentTrack.artistName),
            votes: 1,
            decade: party.currentTrack.decade,
            addedBy: party.hostName,
          },
        ]
      : []),
    ...(party.playedTracks || []).map((pt) => ({
      title: pt.track.title,
      artist: formatDisplayArtists(pt.track.artistName),
      votes: pt.votes,
      decade: pt.track.decade,
      addedBy: pt.addedByName,
    })),
    ...party.queue.map((q) => ({
      title: q.track.title,
      artist: formatDisplayArtists(q.track.artistName),
      votes: q.votesCount,
      decade: q.track.decade,
      addedBy: q.addedByName,
    })),
  ];

  const top = [...candidates].sort((a, b) => b.votes - a.votes)[0];

  const guestPoints = new Map<string, number>();
  const eraCounts = new Map<string, number>();
  let totalVotes = 0;

  for (const c of candidates) {
    totalVotes += Math.max(0, c.votes);
    if (c.addedBy) {
      guestPoints.set(c.addedBy, (guestPoints.get(c.addedBy) || 0) + Math.max(1, c.votes));
    }
    if (c.decade) {
      eraCounts.set(c.decade, (eraCounts.get(c.decade) || 0) + 1);
    }
  }

  const mvpGuest =
    [...guestPoints.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || party.hostName || "DJ Crowd";
  const mostPlayedEra =
    [...eraCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "2020-2026";

  return {
    topSong: top ? `${top.title} — ${top.artist}` : "No tracks played yet",
    topSongVotes: top?.votes || 0,
    mostSkippedSong: party.mostSkippedTrack
      ? `${party.mostSkippedTrack.title} — ${formatDisplayArtists(party.mostSkippedTrack.artistName)}`
      : "Zero skips (Crowd loved all!)",
    mvpGuest,
    mostPlayedEra,
    totalVotes,
    guestCount: Math.max(1, party.participants.length),
  };
}
