import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { generatePartyQueue } from "@/lib/music/catalog";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import {
  extractFirstSongLetter,
  extractNextAntakshariLetter,
  getRoomOverlay,
  mergeOverlayIntoParty,
} from "@/lib/party/partyEngine";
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
  return NextResponse.json({ party: mergeOverlayIntoParty(party) });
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
      | "vote_skip"
      | "toggle_play"
      | "next"
      | "toggle_hook_mode"
      | "change_mood"
      | "remove_queue_item"
      | "react"
      | "toggle_antakshari"
      | "antakshari_pass"
      | "set_host_provider";
    displayName?: string;
    token?: string;
    track?: Track;
    queueItemId?: string;
    delta?: 1 | -1;
    mood?: string;
    atmospherePrompt?: string;
    emoji?: string;
    dedication?: string;
    hostMusicProvider?: "youtube" | "spotify" | "apple" | "preview";
  } | null;

  if (!body?.action) {
    return NextResponse.json({ error: "Missing action" }, { status: 400 });
  }

  const ov = getRoomOverlay(code);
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
      const existingParty = await db.getPartyByCode(code);
      if (!existingParty) {
        return NextResponse.json({ error: "Party session not found" }, { status: 404 });
      }
      const name = body.displayName?.trim() || user?.fullName || "Guest";

      if (ov.antakshariMode) {
        const expectedLetter = existingParty.currentTrack
          ? extractNextAntakshariLetter(existingParty.currentTrack.title)
          : ov.antakshariLetter;
        const candidateFirst = extractFirstSongLetter(body.track.title);
        if (candidateFirst !== expectedLetter) {
          return NextResponse.json(
            {
              error: `Antakshari rule: song must start with "${expectedLetter}" (got "${candidateFirst}" from ${body.track.title}).`,
              expectedLetter,
            },
            { status: 400 }
          );
        }
        ov.antakshariScores[name] = (ov.antakshariScores[name] || 0) + 10;
        ov.antakshariLetter = extractNextAntakshariLetter(body.track.title);
        ov.antakshariTurnStartedAt = new Date().toISOString();
        void db.recordGrowthMetric({ event: "antakshari_round" });
      }

      const cleanDedication = body.dedication?.trim().slice(0, 120);
      if (cleanDedication) {
        ov.queueDedications[body.track.id] = cleanDedication;
        void db.recordGrowthMetric({ event: "dedication" });
        if (!existingParty.currentTrack) {
          ov.currentDedication = {
            message: cleanDedication,
            fromName: name,
            trackTitle: body.track.title,
          };
        }
      }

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
      void db.recordGrowthMetric({ event: "vote" });
      break;
    }

    case "vote_skip": {
      const party = await db.getPartyByCode(code);
      if (!party) {
        return NextResponse.json({ error: "Party session not found" }, { status: 404 });
      }
      const voterToken = body.token || user?.id || "anon";
      if (!ov.skipVoters.includes(voterToken)) {
        ov.skipVoters.push(voterToken);
      }
      const threshold = Math.max(2, Math.ceil(Math.max(2, party.participants.length) / 2));
      if (ov.skipVoters.length >= threshold) {
        if (party.currentTrack) {
          ov.mostSkippedTrack = party.currentTrack;
          ov.mostSkippedCount += ov.skipVoters.length;
        }
        ov.skipVoters = [];
        const upcoming = party.queue[0];
        if (upcoming) {
          const msg = ov.queueDedications[upcoming.track.id];
          ov.currentDedication = msg
            ? { message: msg, fromName: upcoming.addedByName, trackTitle: upcoming.track.title }
            : null;
        } else {
          ov.currentDedication = null;
        }
        updated = await db.controlPartySession(code, { type: "next" });
      } else {
        updated = party;
      }
      break;
    }

    case "change_mood": {
      const moodMeta = PARTY_MOODS.find((m) => m.slug === body.mood) || PARTY_MOODS[0];
      const newTracks = await generatePartyQueue({
        mood: moodMeta.slug as PartyMoodSlug,
        atmospherePrompt: body.atmospherePrompt,
        limit: 12,
      });
      ov.skipVoters = [];
      ov.currentDedication = null;
      updated = await db.controlPartySession(code, {
        type: "change_mood",
        mood: moodMeta.slug as PartyMoodSlug,
        atmospherePrompt: body.atmospherePrompt,
        newTracks,
      });
      break;
    }

    case "next": {
      const before = await db.getPartyByCode(code);
      if (before?.currentTrack) {
        ov.playedTracks.push({
          track: before.currentTrack,
          votes: 1,
          addedByName: before.hostName,
        });
      }
      ov.skipVoters = [];
      const nextItem = before?.queue[0];
      if (nextItem) {
        const msg = ov.queueDedications[nextItem.track.id];
        ov.currentDedication = msg
          ? { message: msg, fromName: nextItem.addedByName, trackTitle: nextItem.track.title }
          : null;
        ov.playedTracks.push({
          track: nextItem.track,
          votes: nextItem.votesCount,
          addedByName: nextItem.addedByName,
        });
        if (ov.antakshariMode) {
          ov.antakshariLetter = extractNextAntakshariLetter(nextItem.track.title);
          ov.antakshariTurnStartedAt = new Date().toISOString();
        }
      } else {
        ov.currentDedication = null;
      }

      updated = await db.controlPartySession(code, { type: "next" });

      // Auto-fill mood tracks if queue is running empty
      if (updated && updated.queue.length === 0) {
        const autoTracks = await generatePartyQueue({
          mood: updated.mood,
          atmospherePrompt: updated.atmospherePrompt,
          limit: 6,
        });
        for (const t of autoTracks.slice(0, 5)) {
          await db.addSongToPartyQueue(code, t, "VibeFlow Auto-DJ", null);
        }
        updated = await db.getPartyByCode(code);
      }
      break;
    }

    case "toggle_play":
    case "toggle_hook_mode":
    case "remove_queue_item": {
      updated = await db.controlPartySession(code, {
        type: body.action,
        queueItemId: body.queueItemId,
      });
      break;
    }

    case "react": {
      const party = await db.getPartyByCode(code);
      if (party) {
        ov.reactions.push({
          id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          emoji: String(body.emoji || "🔥").slice(0, 8),
          senderName: body.displayName?.trim() || user?.fullName || "Guest",
          createdAt: new Date().toISOString(),
        });
        ov.reactions = ov.reactions.slice(-18);
        updated = party;
      }
      break;
    }

    case "toggle_antakshari": {
      const party = await db.getPartyByCode(code);
      if (party) {
        ov.antakshariMode = !ov.antakshariMode;
        ov.antakshariTurnStartedAt = new Date().toISOString();
        ov.antakshariLetter = party.currentTrack
          ? extractNextAntakshariLetter(party.currentTrack.title)
          : "S";
        updated = party;
      }
      break;
    }

    case "antakshari_pass": {
      const party = await db.getPartyByCode(code);
      if (party) {
        const letters = "AKMNPRSTBDGJLV";
        ov.antakshariLetter = letters[Math.floor(Math.random() * letters.length)];
        ov.antakshariTurnStartedAt = new Date().toISOString();
        ov.antakshariTurnName = body.displayName?.trim() || "Next Guest";
        void db.recordGrowthMetric({ event: "antakshari_round" });
        updated = party;
      }
      break;
    }

    case "set_host_provider": {
      const party = await db.getPartyByCode(code);
      if (party && body.hostMusicProvider) {
        ov.hostMusicProvider = body.hostMusicProvider;
        updated = party;
      }
      break;
    }
  }

  if (!updated) {
    return NextResponse.json({ error: "Party session not found" }, { status: 404 });
  }

  return NextResponse.json({ party: mergeOverlayIntoParty(updated) });
}
