import { describe, expect, it } from "vitest";
import {
  createGuessEraQuestion,
  extractFirstSongLetter,
  extractNextAntakshariLetter,
  getSkipThreshold,
  isAntakshariMatch,
  sortFairQueue,
} from "@/lib/party/partyEngine";
import type { PartyQueueItem, Track } from "@/types/music";

function makeTrack(id: string, title = `Track ${id}`, decade: Track["decade"] = "2020-2026"): Track {
  return {
    id,
    externalId: id,
    provider: "itunes",
    title,
    artistId: "art-1",
    artistName: "Arijit Singh",
    albumId: "alb-1",
    albumTitle: "Album",
    artworkUrl: "https://example.com/art.jpg",
    previewUrl: "https://example.com/preview.m4a",
    externalUrl: "https://music.apple.com",
    durationMs: 180000,
    releaseDate: "2023-01-01",
    releaseYear: 2023,
    decade,
    language: "hindi",
    genre: "bollywood",
    moodTags: ["bollywood"],
    hookStartSec: 45,
  };
}

function makeQueueItem(
  id: string,
  addedByName: string,
  votesCount: number,
  position: number
): PartyQueueItem {
  return {
    id,
    sessionId: "sess-1",
    track: makeTrack(id),
    addedByName,
    addedByUserId: null,
    status: "queued",
    votesCount,
    position,
    createdAt: new Date().toISOString(),
    voters: [],
  };
}

describe("partyEngine", () => {
  it("sortFairQueue interleaves guests round-robin so no one hogs consecutive slots", () => {
    const items = [
      makeQueueItem("a1", "Aarav", 10, 0),
      makeQueueItem("a2", "Aarav", 8, 1),
      makeQueueItem("a3", "Aarav", 6, 2),
      makeQueueItem("b1", "Diya", 2, 3),
      makeQueueItem("c1", "Rohan", 5, 4),
    ];

    const sorted = sortFairQueue(items);
    expect(sorted.map((x) => x.id)).toEqual(["a1", "c1", "b1", "a2", "a3"]);
  });

  it("sortFairQueue orders each round by net vote count", () => {
    const items = [
      makeQueueItem("a1", "Aarav", 3, 0),
      makeQueueItem("b1", "Diya", 7, 1),
      makeQueueItem("b2", "Diya", 1, 2),
      makeQueueItem("c1", "Rohan", 5, 3),
    ];

    const sorted = sortFairQueue(items);
    expect(sorted.map((x) => x.id)).toEqual(["b1", "c1", "a1", "b2"]);
  });

  it("getSkipThreshold computes 40% of active guests with min 2 unless solo", () => {
    expect(getSkipThreshold(1, 40)).toBe(1);
    expect(getSkipThreshold(2, 40)).toBe(2);
    expect(getSkipThreshold(5, 40)).toBe(2);
    expect(getSkipThreshold(10, 40)).toBe(4);
    expect(getSkipThreshold(10, 50)).toBe(5);
  });

  it("extracts Antakshari letters across Roman and Devanagari titles", () => {
    expect(extractFirstSongLetter("Kabira (Encore)")).toBe("K");
    expect(extractNextAntakshariLetter("Kabira (Encore)")).toBe("A");
    expect(extractFirstSongLetter("कबीरा")).toBe("K");
    // "कबीरा" stripped of trailing matra ends on "र" -> R
    expect(extractNextAntakshariLetter("कबीरा")).toBe("R");
    expect(isAntakshariMatch("R", "Raabta")).toBe(true);
    expect(isAntakshariMatch("K", "कबीरा")).toBe(true);
  });

  it("createGuessEraQuestion creates 4 sorted decade options including the correct decade", () => {
    const q = createGuessEraQuestion(makeTrack("t1", "Kesariya", "2020-2026"), { Diya: 15 });
    expect(q.status).toBe("active");
    expect(q.correctDecade).toBe("2020-2026");
    expect(q.options).toHaveLength(4);
    expect(q.options).toContain("2020-2026");
    expect(q.scores).toEqual({ Diya: 15 });
  });
});
