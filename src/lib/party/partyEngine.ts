import { hasNonLatinScript, transliterateToRoman } from "@/lib/music/transliterate";
import { DECADES } from "@/lib/music/taxonomy";
import type { DecadeSlug, GuessEraState, PartyQueueItem, Track } from "@/types/music";

/**
 * Extracts normalized Roman-alphabet letters from track titles
 * (transliterating Devanagari / regional scripts cleanly for Antakshari).
 */
function toComparableLatin(title: string): string {
  const cleaned = title
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .trim();
  const roman = hasNonLatinScript(cleaned) ? transliterateToRoman(cleaned) : cleaned;
  return roman.replace(/[^a-zA-Z]/g, "").toUpperCase();
}

export function extractFirstSongLetter(title: string): string {
  const chars = toComparableLatin(title);
  return chars[0] || "A";
}

export function extractNextAntakshariLetter(title: string): string {
  const chars = toComparableLatin(title);
  return chars[chars.length - 1] || "M";
}

/**
 * Fair-queue round-robin ordering: respects higher net votes while avoiding
 * back-to-back tracks from the same guest when multiple guests have queued songs.
 */
export function sortFairQueue(items: PartyQueueItem[]): PartyQueueItem[] {
  if (items.length <= 2) {
    return [...items].sort((a, b) => b.votesCount - a.votesCount || a.position - b.position);
  }
  const sorted = [...items].sort((a, b) => b.votesCount - a.votesCount || a.position - b.position);
  const result: PartyQueueItem[] = [];
  const pool = [...sorted];

  while (pool.length > 0) {
    const lastAuthor = result[result.length - 1]?.addedByName;
    const topVotes = pool[0].votesCount;
    const fairIdx = pool.findIndex(
      (item) => item.addedByName !== lastAuthor && item.votesCount >= topVotes - 1
    );
    const chosenIdx = fairIdx >= 0 ? fairIdx : 0;
    result.push(pool.splice(chosenIdx, 1)[0]);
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
    questionTitle: `${track.title} — ${track.artistName}`,
    correctDecade: correct,
    options,
    guesses: {},
    scores: prevScores,
    startedAt: new Date().toISOString(),
  };
}
