import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { resolveYouTubeVideoId } from "@/lib/music/youtube";
import { checkRateLimitAsync, getClientIp } from "@/lib/security/rate-limit";

const TRIAL_COOKIE = "vf_yt_trial";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = await checkRateLimitAsync(`yt:${ip}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const title = req.nextUrl.searchParams.get("title") || "";
  const artist = req.nextUrl.searchParams.get("artist") || "";
  const trackId = req.nextUrl.searchParams.get("trackId") || undefined;
  const durationMsRaw = parseInt(req.nextUrl.searchParams.get("durationMs") || "", 10);
  const durationMs = Number.isFinite(durationMsRaw) && durationMsRaw > 0 ? durationMsRaw : undefined;

  if (!title || !artist) {
    return NextResponse.json({ error: "title and artist required" }, { status: 400 });
  }

  const user = await getCurrentUser();
  const partyCode = req.nextUrl.searchParams.get("partyCode") || "";
  const isActivePartyPlayback = partyCode
    ? Boolean(await db.getPartyByCode(partyCode))
    : false;
  const trackKey = `${title}::${artist}`.toLowerCase().slice(0, 120);
  const existingTrial = req.cookies.get(TRIAL_COOKIE)?.value;

  const result = await resolveYouTubeVideoId(title, artist, { trackId, durationMs });
  if (result.quotaExceeded) {
    void db.logPlaybackError({
      userId: user?.id || null,
      songExternalId: trackId || trackKey,
      provider: "youtube",
      errorMessage: "YouTube Data API daily quota exhausted — fell back cleanly",
    });
  }
  const res = NextResponse.json(result);

  if (!user && !isActivePartyPlayback && !existingTrial && result.videoId) {
    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";
    res.cookies.set(TRIAL_COOKIE, trackKey, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return res;
}
