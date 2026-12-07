import { NextRequest, NextResponse } from "next/server";
import { catalogStore } from "@/lib/catalog/store";
import { lookupItunesArtist } from "@/lib/music/itunes";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const owned = await catalogStore.findArtistInCatalog(id);
  if (owned.artist && owned.tracks.length > 0) {
    const genreSet = Array.from(new Set(owned.tracks.map((t) => t.genre))).slice(0, 4);
    return NextResponse.json({
      artist: {
        id: owned.artist.id,
        externalId: owned.artist.id,
        provider: "itunes" as const,
        name: owned.artist.name,
        imageUrl: owned.artist.imageUrl || owned.tracks[0]?.artworkUrl || "",
        genres: genreSet,
        externalUrl: owned.tracks[0]?.externalUrl || "https://music.apple.com",
        topTracks: owned.tracks,
        albums: [],
      },
    });
  }

  const artist = await lookupItunesArtist(id);
  if (!artist) {
    return NextResponse.json({ error: "Artist not found" }, { status: 404 });
  }
  return NextResponse.json({ artist });
}
