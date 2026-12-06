import { NextRequest, NextResponse } from "next/server";
import { fetchTrackLyrics } from "@/lib/music/lyrics";

export async function GET(req: NextRequest) {
  const title = req.nextUrl.searchParams.get("title") || "";
  const artist = req.nextUrl.searchParams.get("artist") || "";
  const album = req.nextUrl.searchParams.get("album") || undefined;
  const rawDuration = req.nextUrl.searchParams.get("duration");
  const durationSec = rawDuration ? parseFloat(rawDuration) : undefined;

  if (!title || !artist) {
    return NextResponse.json(
      { error: "Both title and artist are required" },
      { status: 400 }
    );
  }

  const lyrics = await fetchTrackLyrics(
    title,
    artist,
    album,
    Number.isFinite(durationSec) ? durationSec : undefined
  );
  return NextResponse.json(lyrics);
}
