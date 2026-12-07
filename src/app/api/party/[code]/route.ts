import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { generatePartyQueue } from "@/lib/music/catalog";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import { sanitizePartyText } from "@/lib/security/profanity";
import { extractFirstSongLetter, extractNextAntakshariLetter } from "@/lib/party/partyEngine";
import { computePartyRecap } from "@/lib/party/recapExport";
import type { DecadeSlug, PartyMoodSlug, PartySession, Track } from "@/types/music";

function sanitizePartyForClient(party: PartySession) {
  return {
    ...party,
    hostToken: undefined,
    participants: party.participants.filter((p) => !p.isBanned),
  };
}

function isHostAuthorized(
  party: PartySession,
  userId: string | null,
  providedHostToken?: string
): boolean {
  if (!party.hostUserId && !party.hostToken) return true;
  if (userId && party.hostUserId && userId === party.hostUserId) return true;
  if (providedHostToken && party.hostToken && providedHostToken === party.hostToken) return true;
  return false;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const party = await db.getPartyByCode(code);
  if (!party) {
    return NextResponse.json({ error: "Party room not found" }, { status: 404 });
  }
  return NextResponse.json({ party: sanitizePartyForClient(party) });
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
      | "guess_era_start"
      | "guess_era_guess"
      | "guess_era_reveal"
      | "guess_era_stop"
      | "kick_guest"
      | "ban_guest"
      | "update_settings"
      | "end_party"
      | "set_host_provider";
    displayName?: string;
    token?: string;
    hostToken?: string;
    participantId?: string;
    track?: Track;
    queueItemId?: string;
    delta?: 1 | -1;
    mood?: string;
    atmospherePrompt?: string;
    emoji?: string;
    dedication?: string;
    decade?: DecadeSlug;
    hostMusicProvider?: "youtube" | "spotify" | "apple" | "preview";
    skipThresholdPct?: number;
    crossfadeSec?: number;
    allowGuestAdd?: boolean;
    allowGuestVote?: boolean;
    allowGuestSkip?: boolean;
  } | null;

  if (!body?.action) {
    return NextResponse.json({ error: "Missing action" }, { status: 400 });
  }

  const existingParty = await db.getPartyByCode(code);
  if (!existingParty) {
    return NextResponse.json({ error: "Party session not found" }, { status: 404 });
  }

  const actorToken = body.token || user?.id || "";
  const bannedGuest = actorToken
    ? existingParty.participants.find((p) => p.token === actorToken && p.isBanned)
    : undefined;
  if (bannedGuest) {
    return NextResponse.json(
      { error: "You were removed from this room by the host." },
      { status: 403 }
    );
  }

  const hostOnlyActions = new Set([
    "kick_guest",
    "ban_guest",
    "update_settings",
    "end_party",
    "set_host_provider",
    "remove_queue_item",
    "change_mood",
    "toggle_hook_mode",
    "toggle_antakshari",
    "guess_era_start",
    "guess_era_reveal",
    "guess_era_stop",
  ]);
  if (
    hostOnlyActions.has(body.action) &&
    !isHostAuthorized(existingParty, user?.id || null, body.hostToken)
  ) {
    return NextResponse.json({ error: "Host authorization required" }, { status: 403 });
  }

  let updated: PartySession | null = null;

  switch (body.action) {
    case "join": {
      const token = body.token || `guest-${Date.now()}`;
      const nameCheck = sanitizePartyText(body.displayName || user?.fullName || "Guest", {
        maxLength: 36,
        fallback: "Guest",
      });
      if (nameCheck.rejected) {
        return NextResponse.json(
          { error: "Please choose a clean nickname." },
          { status: 400 }
        );
      }
      try {
        updated = await db.joinParty(code, token, nameCheck.clean || "Guest");
      } catch (err) {
        if (err instanceof Error && err.message === "BANNED_FROM_ROOM") {
          return NextResponse.json(
            { error: "You were removed from this room by the host." },
            { status: 403 }
          );
        }
        throw err;
      }
      break;
    }

    case "add_song": {
      if (!existingParty.settings.allowGuestAdd && !isHostAuthorized(existingParty, user?.id || null, body.hostToken)) {
        return NextResponse.json(
          { error: "Host has paused guest song additions." },
          { status: 403 }
        );
      }
      if (!body.track?.id) {
        return NextResponse.json({ error: "Track is required" }, { status: 400 });
      }
      const nameCheck = sanitizePartyText(body.displayName || user?.fullName || "Guest", {
        maxLength: 36,
        fallback: "Guest",
      });
      const dedCheck = sanitizePartyText(body.dedication || "", { maxLength: 120 });
      if (nameCheck.rejected || dedCheck.rejected) {
        return NextResponse.json(
          { error: "Nickname or dedication note contains blocked language." },
          { status: 400 }
        );
      }
      const cleanName = nameCheck.clean || "Guest";

      if (existingParty.antakshariMode) {
        const expectedLetter = existingParty.currentTrack
          ? extractNextAntakshariLetter(existingParty.currentTrack.title)
          : existingParty.antakshariLetter || "A";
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
        await db.updatePartyGame(code, {
          game: "antakshari",
          op: "score",
          playerName: cleanName,
          nextLetter: extractNextAntakshariLetter(body.track.title),
        });
        void db.recordGrowthMetric({ event: "antakshari_round" });
      }

      if (dedCheck.clean) {
        void db.recordGrowthMetric({ event: "dedication" });
      }

      updated = await db.addSongToPartyQueue(
        code,
        body.track,
        cleanName,
        user?.id || null,
        dedCheck.clean || undefined
      );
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
      const voterToken = body.token || user?.id || "anon";
      const res = await db.voteSkipTrack(code, voterToken);
      updated = res.party;
      if (res.skipped && updated && updated.queue.length === 0) {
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

    case "change_mood": {
      const moodMeta = PARTY_MOODS.find((m) => m.slug === body.mood) || PARTY_MOODS[0];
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

    case "next": {
      updated = await db.controlPartySession(code, { type: "next" });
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
      const voterToken = body.token || user?.id || "anon";
      const nameCheck = sanitizePartyText(body.displayName || user?.fullName || "Guest", {
        maxLength: 36,
        fallback: "Guest",
      });
      updated = await db.addPartyReaction(
        code,
        String(body.emoji || "🔥"),
        nameCheck.clean || "Guest",
        voterToken
      );
      break;
    }

    case "toggle_antakshari": {
      updated = await db.updatePartyGame(code, { game: "antakshari", op: "toggle" });
      break;
    }

    case "antakshari_pass": {
      const nameCheck = sanitizePartyText(body.displayName || "Next Guest", {
        maxLength: 36,
        fallback: "Next Guest",
      });
      updated = await db.updatePartyGame(code, {
        game: "antakshari",
        op: "pass",
        playerName: nameCheck.clean || "Next Guest",
      });
      void db.recordGrowthMetric({ event: "antakshari_round" });
      break;
    }

    case "guess_era_start": {
      updated = await db.updatePartyGame(code, { game: "guess_era", op: "start" });
      break;
    }

    case "guess_era_guess": {
      if (!body.decade) {
        return NextResponse.json({ error: "decade choice is required" }, { status: 400 });
      }
      const nameCheck = sanitizePartyText(body.displayName || user?.fullName || "Guest", {
        maxLength: 36,
        fallback: "Guest",
      });
      updated = await db.updatePartyGame(code, {
        game: "guess_era",
        op: "guess",
        playerName: nameCheck.clean || "Guest",
        decade: body.decade,
      });
      break;
    }

    case "guess_era_reveal": {
      updated = await db.updatePartyGame(code, { game: "guess_era", op: "reveal" });
      break;
    }

    case "guess_era_stop": {
      updated = await db.updatePartyGame(code, { game: "guess_era", op: "stop" });
      break;
    }

    case "kick_guest":
    case "ban_guest": {
      if (!body.participantId) {
        return NextResponse.json({ error: "participantId required" }, { status: 400 });
      }
      updated = await db.moderateGuest(
        code,
        body.participantId,
        body.action === "ban_guest" ? "ban" : "kick"
      );
      break;
    }

    case "update_settings": {
      updated = await db.updatePartySettings(code, {
        hostMusicProvider: body.hostMusicProvider,
        skipThresholdPct: body.skipThresholdPct,
        crossfadeSec: body.crossfadeSec,
        allowGuestAdd: body.allowGuestAdd,
        allowGuestVote: body.allowGuestVote,
        allowGuestSkip: body.allowGuestSkip,
      });
      break;
    }

    case "set_host_provider": {
      if (body.hostMusicProvider) {
        updated = await db.updatePartySettings(code, {
          hostMusicProvider: body.hostMusicProvider,
        });
      } else {
        updated = existingParty;
      }
      break;
    }

    case "end_party": {
      const recap = computePartyRecap(existingParty);
      updated = await db.savePartyRecap(code, recap as unknown as Record<string, unknown>, true);
      void db.recordGrowthMetric({ event: "recap_share" });
      break;
    }
  }

  if (!updated) {
    return NextResponse.json({ error: "Party session not found" }, { status: 404 });
  }

  return NextResponse.json({ party: sanitizePartyForClient(updated) });
}
