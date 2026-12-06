import { NextRequest, NextResponse } from "next/server";
import { resolveYouTubeVideoId } from "@/lib/music/youtube";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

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

  const result = await resolveYouTubeVideoId(title, artist);
  return NextResponse.json(result);
}
