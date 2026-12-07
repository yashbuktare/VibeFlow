import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { generatePartyQueue } from "@/lib/music/catalog";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import type { DecadeSlug, LanguageSlug, PartyMoodSlug } from "@/types/music";

export async function GET() {
  const parties = await db.listActiveParties();
  return NextResponse.json({ parties });
}

const createPartySchema = z.object({
  title: z.string().min(2).max(80),
  hostName: z.string().min(1).max(60).optional(),
  mood: z.string(),
  atmospherePrompt: z.string().max(200).optional(),
  language: z.string().optional(),
  decade: z.string().optional(),
  playbackMode: z.enum(["full", "hook_drop"]).optional(),
  timeToFirstRoomMs: z.number().optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`party-create:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Too many party requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createPartySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid party configuration" }, { status: 400 });
  }

  const user = await getCurrentUser();
  const moodMeta = PARTY_MOODS.find((m) => m.slug === parsed.data.mood) || PARTY_MOODS[0];

  const initialTracks = await generatePartyQueue({
    mood: moodMeta.slug as PartyMoodSlug,
    atmospherePrompt: parsed.data.atmospherePrompt,
    language: (parsed.data.language || "") as LanguageSlug | "",
    decade: (parsed.data.decade || "") as DecadeSlug | "",
    limit: 14,
  });

  const party = await db.createPartySession({
    title: parsed.data.title,
    hostUserId: user?.id || null,
    hostName: parsed.data.hostName?.trim() || user?.fullName || "DJ Host",
    mood: moodMeta.slug as PartyMoodSlug,
    atmospherePrompt: parsed.data.atmospherePrompt || moodMeta.description,
    playbackMode:
      parsed.data.playbackMode || (moodMeta.defaultHookMode ? "hook_drop" : "full"),
    initialTracks,
  });

  if (typeof parsed.data.timeToFirstRoomMs === "number") {
    void db.recordGrowthMetric({
      event: "time_to_first_room",
      valueMs: parsed.data.timeToFirstRoomMs,
    });
  }
  void db.recordGrowthMetric({
    event: "room_hosted",
    hostKey: user?.id || parsed.data.hostName?.trim() || ip,
  });

  return NextResponse.json({ party }, { status: 201 });
}
