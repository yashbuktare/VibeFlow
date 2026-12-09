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
  const queries = Array.from(new Set([
    `${title} ${primaryArtist}`,
    title,
    `${primaryArtist} ${title}`,
  ]));
  const results = await Promise.all(
    queries.map((query) => searchAudiusTracks(query, { limit: 30 }))
  );
  const hits = Array.from(
    new Map(results.flat().map((track) => [track.id, track])).values()
  );
  const normalizeArtist = (value: string) =>
    value.toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();
  const expectedArtist = normalizeArtist(primaryArtist);
  const expectedTokens = expectedArtist.split(/\\s+/).filter((token) => token.length > 1);
  const exact = hits.find((track) => {
    const sameTitle = normalizeBaseTitle(track.title) === normalizedTitle;
    const artistName = normalizeArtist(track.artistName);
    const directMatch =
      artistName === expectedArtist ||
      artistName.includes(expectedArtist) ||
      expectedArtist.includes(artistName);
    const artistTokens = new Set(artistName.split(/\\s+/));
    const overlap = expectedTokens.filter((token) => artistTokens.has(token)).length;
    const strongTokenMatch =
      expectedTokens.length > 0 && overlap / expectedTokens.length >= 0.75;
    return sameTitle && (directMatch || strongTokenMatch) && track.isFullTrack && Boolean(track.previewUrl);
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
