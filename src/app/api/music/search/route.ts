import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { searchCatalog } from "@/lib/music/catalog";
import { LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import { checkRateLimitAsync, getClientIp } from "@/lib/security/rate-limit";
import type { DecadeSlug, GenreSlug, LanguageSlug, PartyMoodSlug } from "@/types/music";

const VALID_LANGUAGE_SLUGS = LANGUAGES.map((l) => l.slug);
const VALID_MOOD_SLUGS = PARTY_MOODS.map((m) => m.slug);

const querySchema = z.object({
  q: z.string().max(120).optional(),
  decade: z
    .enum([
      "1930-1959",
      "1960-1969",
      "1970-1979",
      "1980-1989",
      "1990-1999",
      "2000-2009",
      "2010-2019",
      "2020-2026",
      "",
    ])
    .optional(),
  language: z
    .string()
    .refine((val) => val === "" || VALID_LANGUAGE_SLUGS.includes(val as LanguageSlug))
    .optional(),
  genre: z
    .enum([
      "bollywood",
      "pop",
      "hip-hop",
      "rap",
      "rock",
      "edm",
      "house",
      "punjabi-beats",
      "rnb",
      "indie",
      "folk",
      "soundtrack",
      "classical",
      "retro",
      "party-anthems",
      "romantic",
      "sad-songs",
      "",
    ])
    .optional(),
  mood: z
    .string()
    .refine((val) => val === "" || VALID_MOOD_SLUGS.includes(val as PartyMoodSlug))
    .optional(),
  year: z.string().optional(),
  limit: z.string().optional(),
  offset: z.string().optional(),
  fullOnly: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = await checkRateLimitAsync(`search:${ip}`, 90, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const sp = req.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    q: sp.get("q") || undefined,
    decade: sp.get("decade") || "",
    language: sp.get("language") || "",
    genre: sp.get("genre") || "",
    mood: sp.get("mood") || "",
    year: sp.get("year") || undefined,
    limit: sp.get("limit") || undefined,
    offset: sp.get("offset") || undefined,
    fullOnly: sp.get("fullOnly") || undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid search filters" }, { status: 400 });
  }

  const yearNum = parsed.data.year ? parseInt(parsed.data.year, 10) : null;
  const limitNum = parsed.data.limit ? parseInt(parsed.data.limit, 10) : 24;
  const offsetNum = parsed.data.offset ? parseInt(parsed.data.offset, 10) : 0;

  const tracks = await searchCatalog({
    query: parsed.data.q,
    decade: (parsed.data.decade || "") as DecadeSlug | "",
    language: (parsed.data.language || "") as LanguageSlug | "",
    genre: (parsed.data.genre || "") as GenreSlug | "",
    mood: (parsed.data.mood || "") as PartyMoodSlug | "",
    year: Number.isFinite(yearNum) ? yearNum : null,
    limit: Number.isFinite(limitNum) ? limitNum : 24,
    offset: Number.isFinite(offsetNum) ? offsetNum : 0,
    fullOnly: parsed.data.fullOnly === "1" || parsed.data.fullOnly === "true",
  });

  return NextResponse.json({ tracks, count: tracks.length });
}
