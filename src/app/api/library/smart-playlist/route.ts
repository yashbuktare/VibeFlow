import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { generatePartyQueue } from "@/lib/music/catalog";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import type { DecadeSlug, LanguageSlug, PartyMoodSlug } from "@/types/music";

const smartSchema = z.object({
  title: z.string().max(80).optional(),
  mood: z.string(),
  atmospherePrompt: z.string().max(200).optional(),
  language: z.string().optional(),
  decade: z.string().optional(),
  saveToLibrary: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = smartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid smart playlist options" }, { status: 400 });
  }

  const moodMeta = PARTY_MOODS.find((m) => m.slug === parsed.data.mood) || PARTY_MOODS[0];
  const tracks = await generatePartyQueue({
    mood: moodMeta.slug as PartyMoodSlug,
    atmospherePrompt: parsed.data.atmospherePrompt,
    language: (parsed.data.language || "") as LanguageSlug | "",
    decade: (parsed.data.decade || "") as DecadeSlug | "",
    limit: 16,
  });

  let savedPlaylist = null;
  if (parsed.data.saveToLibrary) {
    const user = await getCurrentUser();
    if (user) {
      savedPlaylist = await db.createPlaylist({
        userId: user.id,
        title: parsed.data.title || `${moodMeta.name} Mix`,
        description:
          parsed.data.atmospherePrompt ||
          `Smart-generated ${moodMeta.name} set (${parsed.data.decade || "1930–2026"})`,
        category: "smart",
        mood: moodMeta.slug,
        tracks,
      });
    }
  }

  return NextResponse.json({ tracks, playlist: savedPlaylist });
}
