import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveYouTubeVideoId } from "@/lib/music/youtube";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const TRIAL_COOKIE = "vf_yt_trial";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`yt:${ip}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const title = req.nextUrl.searchParams.get("title") || "";
  const artist = req.nextUrl.searchParams.get("artist") || "";
  if (!title || !artist) {
    return NextResponse.json({ error: "title and artist required" }, { status: 400 });
  }

  const user = await getCurrentUser();
  const trackKey = `${title}::${artist}`.toLowerCase().slice(0, 120);
  const existingTrial = req.cookies.get(TRIAL_COOKIE)?.value;

  if (!user && existingTrial && existingTrial !== trackKey) {
    return NextResponse.json(
      {
        error: "Free 1-song preview used. Please sign in to continue listening.",
        requiresAuth: true,
      },
      { status: 401 }
    );
  }

  const result = await resolveYouTubeVideoId(title, artist);
  const res = NextResponse.json(result);

  if (!user && !existingTrial && result.videoId) {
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
