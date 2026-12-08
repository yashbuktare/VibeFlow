import { describe, expect, it } from "vitest";
import {
  dedupeTracksGlobal,
  extractOriginalYear,
  formatDisplayArtists,
  isCompilationSpamTrack,
  cleanMetadataText,
  splitIndividualArtists,
} from "@/lib/music/metadataUtils";
import { expandSearchQueries, matchesHinglishQuery } from "@/lib/music/transliterate";
import { sanitizePartyText } from "@/lib/security/profanity";
import { inferGenre, inferLanguage } from "@/lib/music/taxonomy";
import { curateTrackGenre } from "@/lib/music/genreCuration";
import {
  detectLanguageWithConfidence,
  normalizeTrackToCatalog,
} from "@/lib/catalog/normalizer";
import { parseIsoDurationSec } from "@/lib/music/youtube";
import type { Track } from "@/types/music";

function sampleTrack(overrides: Partial<Track>): Track {
  return {
    id: "t-1",
    externalId: "1",
    provider: "itunes",
    title: "Kabira",
    artistId: "a-1",
    artistName: "Pritam & Arijit Singh",
    albumId: "al-1",
    albumTitle: "Yeh Jawaani Hai Deewani",
    artworkUrl: "https://example.com/1.jpg",
    previewUrl: "https://example.com/1.m4a",
    externalUrl: "https://music.apple.com",
    durationMs: 200000,
    releaseDate: "2013-05-01",
    releaseYear: 2013,
    decade: "2010-2019",
    language: "hindi",
    genre: "bollywood",
    moodTags: ["bollywood"],
    hookStartSec: 45,
    ...overrides,
  };
}

describe("catalog metadata, transliteration, and security", () => {
  it("dedupeTracksGlobal collapses title variants like Kabira and Kabira (Encore)", () => {
    const list = [
      sampleTrack({ id: "1", title: "Kabira" }),
      sampleTrack({ id: "2", title: "Kabira (Encore)", artistName: "Harshdeep Kaur & Arijit Singh" }),
      sampleTrack({ id: "3", title: "Badtameez Dil" }),
    ];
    const deduped = dedupeTracksGlobal(list);
    expect(deduped.map((t) => t.id)).toEqual(["1", "3"]);
  });

  it("splitIndividualArtists & formatDisplayArtists clean collabs and HTML entities", () => {
    expect(splitIndividualArtists("Pritam, Arijit Singh & Harshdeep Kaur feat. Rekha Bhardwaj")).toEqual([
      "Pritam",
      "Arijit Singh",
      "Harshdeep Kaur",
      "Rekha Bhardwaj",
    ]);
    expect(cleanMetadataText("Rock &amp; Roll&#39;s Best")).toBe("Rock & Roll's Best");
    expect(
      formatDisplayArtists("Pritam, Arijit Singh, Harshdeep Kaur, Shreya Ghoshal, KK", 3)
    ).toBe("Pritam, Arijit Singh, Harshdeep Kaur +2");
    expect(isCompilationSpamTrack("Party Mix 2024", "Various", "")).toBe(true);
    expect(isCompilationSpamTrack("Kesariya", "Pritam & Arijit Singh", "")).toBe(false);
  });

  it("extractOriginalYear uses strict word boundaries and preserves modern Don'u / Aashiqui 2", () => {
    expect(extractOriginalYear("Awaara Hoon", "Awaara (Original Motion Picture Soundtrack)", 2020, "Mukesh")).toBe(1951);
    expect(extractOriginalYear("Lag Ja Gale", "Best of Lata Mangeshkar (1964)", 2018, "Lata Mangeshkar")).toBe(1964);
    expect(extractOriginalYear("Don'u Don'u Don'u", "Maari (Original Motion Picture Soundtrack)", 2015, "Anirudh Ravichander")).toBe(2015);
    expect(extractOriginalYear("Tum Hi Ho", "Aashiqui 2", 2013, "Arijit Singh")).toBe(2013);
  });

  it("normalizeTrackToCatalog splits featured artists and avoids Marathi false positives on Saaheb", () => {
    const langRes = detectLanguageWithConfidence({
      title: "Yaar Bina Chain Kanha Ray",
      albumTitle: "Saaheb (Original Motion Picture Soundtrack)",
      artistNames: ["Bappi Lahiri", "S. Janaki"],
      genre: "bollywood",
    });
    expect(langRes.language).toBe("hindi");

    const norm = normalizeTrackToCatalog(
      sampleTrack({
        title: "Intezaar (feat. Arijit Singh & Asees Kaur)",
        artistName: "Mithoon",
      })
    );
    expect(norm?.track.artists.map((a) => a.name)).toEqual([
      "Mithoon",
      "Arijit Singh",
      "Asees Kaur",
    ]);
    expect(parseIsoDurationSec("PT4M12S")).toBe(252);
  });

  it("expandSearchQueries & matchesHinglishQuery match कबीरा <-> Kabira", () => {
    const expanded = expandSearchQueries("कबीरा");
    expect(expanded.some((q) => q.includes("kabira"))).toBe(true);
    expect(matchesHinglishQuery("कबीरा", "kabira")).toBe(true);
    expect(matchesHinglishQuery("Kabira", "कबीरा")).toBe(true);
  });

  it("inferLanguage identifies Devanagari and regional Indian languages accurately", () => {
    expect(inferLanguage("गुलाबी साड़ी", "english", "Sanju Rathod Marathi")).toBe("marathi");
    expect(inferLanguage("कबीरा", "english", "Pritam")).toBe("hindi");
    expect(inferLanguage("Rowdy Baby", "english", "Dhanush Tamil")).toBe("tamil");
  });

  it("keeps folk and film soundtracks out of Indie and requires independent-release evidence", () => {
    expect(
      curateTrackGenre({
        title: "Ae Maanpuru Mangaiyae",
        albumTitle: "Guru (Original Motion Picture Soundtrack) [Tamil Version]",
        genre: "indie",
        artists: [{ name: "A.R. Rahman" }],
      })
    ).toBe("soundtrack");

    expect(
      curateTrackGenre({
        title: "Khadi Neem Ke Niche",
        albumTitle: "Chudi Chamke (Rajasthani Folk Songs)",
        genre: "indie",
        artists: [{ name: "Seema Mishra" }],
      })
    ).toBe("folk");

    expect(
      curateTrackGenre({
        title: "Dhairya",
        albumTitle: "Dhairya - Single",
        genre: "indie",
        artists: [{ name: "Sajjan Raj Vaidya" }],
      })
    ).toBe("indie");

    expect(
      curateTrackGenre({
        title: "Manipuri",
        albumTitle: "The Sound Of India",
        genre: "indie",
        artists: [{ name: "Nizam Kharda" }],
      })
    ).toBe("pop");

    expect(inferGenre("Folk")).toBe("folk");
    expect(inferGenre("Original Motion Picture Soundtrack")).toBe("soundtrack");
    expect(inferGenre("Singer/Songwriter")).toBe("pop");
  });

  it("sanitizePartyText blocks profanity including obfuscated terms", () => {
    expect(sanitizePartyText("Happy Birthday Aarav!").rejected).toBe(false);
    expect(sanitizePartyText("What the fuck").rejected).toBe(true);
    expect(sanitizePartyText("bhench0d").rejected).toBe(true);
  });

  it("isProductionMissingSupabase detects missing Supabase in production runtime", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      const { isProductionMissingSupabase } = await import("@/lib/env");
      expect(isProductionMissingSupabase()).toBe(true);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    }
  });
});
