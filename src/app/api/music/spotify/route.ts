import { NextRequest, NextResponse } from "next/server";
import { lookupSpotifyTrackUri } from "@/lib/music/spotify";
import { isSpotifyConfigured } from "@/lib/env";

export async function GET(req: NextRequest) {
  const title = req.nextUrl.searchParams.get("title") || "";
  const artist = req.nextUrl.searchParams.get("artist") || "";
  if (!title || !artist) {
    return NextResponse.json({ error: "title and artist required" }, { status: 400 });
  }
  if (!isSpotifyConfigured()) {
    return NextResponse.json({ uri: null, configured: false });
  }
  const uri = await lookupSpotifyTrackUri(title, artist);
  return NextResponse.json({ uri, configured: true });
}
