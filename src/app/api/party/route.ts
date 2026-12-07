import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { generatePartyQueue } from "@/lib/music/catalog";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import { checkRateLimitAsync, getClientIp } from "@/lib/security/rate-limit";
import { sanitizePartyText } from "@/lib/security/profanity";
import type { DecadeSlug, LanguageSlug, PartyMoodSlug } from "@/types/music";

export async function GET() {
  const parties = await db.listActiveParties();
  const safeParties = parties.map((p) => ({ ...p, hostToken: undefined }));
  return NextResponse.json({ parties: safeParties });
}

const createPartySchema = z.object({
  title: z.string().min(2).max(80),
  hostName: z.string().min(1).max(60).optional(),
  mood: z.string(),
  occasion: z.string().max(40).optional(),
  atmospherePrompt: z.string().max(200).optional(),
  language: z.string().optional(),
  decade: z.string().optional(),
  playbackMode: z.enum(["full", "hook_drop"]).optional(),
  timeToFirstRoomMs: z.number().optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = await checkRateLimitAsync(`party-create:${ip}`, 12, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Too many room creation requests. Please wait a minute." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createPartySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid party configuration" }, { status: 400 });
  }

  const titleCheck = sanitizePartyText(parsed.data.title, { maxLength: 80 });
  const hostCheck = sanitizePartyText(parsed.data.hostName || "DJ Host", {
    maxLength: 50,
    fallback: "DJ Host",
  });
  if (titleCheck.rejected || hostCheck.rejected) {
    return NextResponse.json(
      { error: "Please keep room title and host name clean." },
      { status: 400 }
    );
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
    title: titleCheck.clean || "House Party",
    hostUserId: user?.id || null,
    hostName: hostCheck.clean || user?.fullName || "DJ Host",
    mood: moodMeta.slug as PartyMoodSlug,
    occasion: parsed.data.occasion || moodMeta.slug,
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
    hostKey: user?.id || hostCheck.clean || ip,
  });

  const hostToken = party.hostToken || null;
  const safeParty = { ...party, hostToken: undefined };
  return NextResponse.json({ party: safeParty, hostToken }, { status: 201 });
}
