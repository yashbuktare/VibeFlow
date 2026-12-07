import { hasNonLatinScript, transliterateToRoman } from "@/lib/music/transliterate";
import type { PartyQueueItem, PartyReaction, PartySession, Track } from "@/types/music";

export interface RoomRuntimeOverlay {
  reactions: PartyReaction[];
  currentDedication: { message: string; fromName: string; trackTitle: string } | null;
  queueDedications: Record<string, string>;
  skipVoters: string[];
  antakshariMode: boolean;
  antakshariLetter: string;
  antakshariTurnName: string;
  antakshariTurnStartedAt: string;
  antakshariScores: Record<string, number>;
  hostMusicProvider: "youtube" | "spotify" | "apple" | "preview";
  mostSkippedTrack: Track | null;
  mostSkippedCount: number;
  playedTracks: Array<{ track: Track; votes: number; addedByName: string }>;
}

const roomOverlays = new Map<string, RoomRuntimeOverlay>();

export function getRoomOverlay(code: string): RoomRuntimeOverlay {
  const key = code.toUpperCase();
  let ov = roomOverlays.get(key);
  if (!ov) {
    ov = {
      reactions: [],
      currentDedication: null,
      queueDedications: {},
      skipVoters: [],
      antakshariMode: false,
      antakshariLetter: "A",
      antakshariTurnName: "Anyone",
      antakshariTurnStartedAt: new Date().toISOString(),
      antakshariScores: {},
      hostMusicProvider: "youtube",
      mostSkippedTrack: null,
      mostSkippedCount: 0,
      playedTracks: [],
    };
    roomOverlays.set(key, ov);
  }
  const cutoff = Date.now() - 12_000;
  ov.reactions = ov.reactions.filter((r) => new Date(r.createdAt).getTime() >= cutoff);
  return ov;
}

/**
 * Extracts starting/ending letter in Roman form (transliterating Devanagari/Indic titles cleanly).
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
 * Fair-queue round-robin ordering: prioritizes higher net votes while avoiding
 * back-to-back tracks from the same guest when other guests have queued songs.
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
    // Prefer an item from a different contributor if votes are within 1 of top remaining
    const topVotes = pool[0].votesCount;
    const fairIdx = pool.findIndex(
      (item) => item.addedByName !== lastAuthor && item.votesCount >= topVotes - 1
    );
    const chosenIdx = fairIdx >= 0 ? fairIdx : 0;
    result.push(pool.splice(chosenIdx, 1)[0]);
  }
  return result;
}

export function mergeOverlayIntoParty(party: PartySession): PartySession & {
  currentDedication: RoomRuntimeOverlay["currentDedication"];
  skipVotesCount: number;
} {
  const ov = getRoomOverlay(party.code);
  const currentLetter = party.currentTrack
    ? extractNextAntakshariLetter(party.currentTrack.title)
    : ov.antakshariLetter;
  const fairQueue = sortFairQueue(party.queue).map((item) => ({
    ...item,
    dedication: item.dedication || ov.queueDedications[item.track.id],
  }));

  return {
    ...party,
    queue: fairQueue,
    reactions: ov.reactions,
    antakshariMode: ov.antakshariMode,
    antakshariLetter: currentLetter,
    antakshariTurnName: ov.antakshariTurnName,
    antakshariTurnStartedAt: ov.antakshariTurnStartedAt,
    antakshariScores: ov.antakshariScores,
    hostMusicProvider: ov.hostMusicProvider,
    mostSkippedTrack: ov.mostSkippedTrack,
    mostSkippedCount: ov.mostSkippedCount,
    playedTracks: ov.playedTracks,
    currentDedication: ov.currentDedication,
    skipVotesCount: ov.skipVoters.length,
  };
}
