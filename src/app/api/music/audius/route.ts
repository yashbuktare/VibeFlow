import { NextRequest, NextResponse } from "next/server";
import { searchAudiusTracks } from "@/lib/music/audius";
import { normalizeBaseTitle, splitIndividualArtists } from "@/lib/music/metadataUtils";
import { checkRateLimitAsync, getClientIp } from "@/lib/security/rate-limit";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = await checkRateLimitAsync(`audius-stream:${ip}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const title = req.nextUrl.searchParams.get("title") || "";
  const artist = req.nextUrl.searchParams.get("artist") || "";
  if (!title || !artist) {
    return NextResponse.json({ error: "title and artist required" }, { status: 400 });
  }

  const primaryArtist = splitIndividualArtists(artist)[0] || artist.split(",")[0].trim();
  const normalizedTitle = normalizeBaseTitle(title);
  const hits = await searchAudiusTracks(`${title} ${primaryArtist}`, { limit: 10 });
  const exact = hits.find((track) => {
    const sameTitle = normalizeBaseTitle(track.title) === normalizedTitle;
    const artistName = track.artistName.toLowerCase();
    const expectedArtist = primaryArtist.toLowerCase();
    const sameArtist =
      artistName === expectedArtist ||
      artistName.includes(expectedArtist) ||
      expectedArtist.includes(artistName);
    return sameTitle && sameArtist && track.isFullTrack && Boolean(track.previewUrl);
  });

  if (!exact) {
    return NextResponse.json({ streamUrl: null, matched: false });
  }

  return NextResponse.json({
    streamUrl: exact.previewUrl,
    matched: true,
    durationMs: exact.durationMs,
    provider: "audius",
  });
}
