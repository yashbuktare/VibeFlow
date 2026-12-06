import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { generatePartyQueue } from "@/lib/music/catalog";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import type { PartyMoodSlug, Track } from "@/types/music";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const party = await db.getPartyByCode(code);
  if (!party) {
    return NextResponse.json({ error: "Party room not found" }, { status: 404 });
  }
  return NextResponse.json({ party });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const user = await getCurrentUser();
  const body = (await req.json().catch(() => null)) as {
    action?:
      | "join"
      | "add_song"
      | "vote"
      | "toggle_play"
      | "next"
      | "toggle_hook_mode"
      | "change_mood"
      | "remove_queue_item";
    displayName?: string;
    token?: string;
    track?: Track;
    queueItemId?: string;
    delta?: 1 | -1;
    mood?: string;
    atmospherePrompt?: string;
  } | null;

  if (!body?.action) {
    return NextResponse.json({ error: "Missing action" }, { status: 400 });
  }

  let updated = null;

  switch (body.action) {
    case "join": {
      const token = body.token || `guest-${Date.now()}`;
      const name = body.displayName?.trim() || user?.fullName || "Guest";
      updated = await db.joinParty(code, token, name);
      break;
    }
    case "add_song": {
      if (!body.track?.id) {
        return NextResponse.json({ error: "Track is required" }, { status: 400 });
      }
      const name = body.displayName?.trim() || user?.fullName || "Guest";
      updated = await db.addSongToPartyQueue(code, body.track, name, user?.id || null);
      break;
    }
    case "vote": {
      if (!body.queueItemId) {
        return NextResponse.json({ error: "queueItemId is required" }, { status: 400 });
      }
      const voterToken = body.token || user?.id || "anon";
      updated = await db.votePartyQueueItem(
        code,
        body.queueItemId,
        voterToken,
        body.delta === -1 ? -1 : 1
      );
      break;
    }
    case "change_mood": {
      const moodMeta =
        PARTY_MOODS.find((m) => m.slug === body.mood) || PARTY_MOODS[0];
      const newTracks = await generatePartyQueue({
        mood: moodMeta.slug as PartyMoodSlug,
        atmospherePrompt: body.atmospherePrompt,
        limit: 12,
      });
      updated = await db.controlPartySession(code, {
        type: "change_mood",
        mood: moodMeta.slug as PartyMoodSlug,
        atmospherePrompt: body.atmospherePrompt,
        newTracks,
      });
      break;
    }
    case "toggle_play":
    case "next":
    case "toggle_hook_mode":
    case "remove_queue_item": {
      updated = await db.controlPartySession(code, {
        type: body.action,
        queueItemId: body.queueItemId,
      });
      break;
    }
  }

  if (!updated) {
    return NextResponse.json({ error: "Party session not found" }, { status: 404 });
  }

  return NextResponse.json({ party: updated });
}
