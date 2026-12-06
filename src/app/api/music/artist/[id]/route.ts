import { NextRequest, NextResponse } from "next/server";
import { lookupItunesArtist } from "@/lib/music/itunes";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const artist = await lookupItunesArtist(id);
  if (!artist) {
    return NextResponse.json({ error: "Artist not found" }, { status: 404 });
  }
  return NextResponse.json({ artist });
}
