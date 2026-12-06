import { NextRequest, NextResponse } from "next/server";
import { lookupItunesAlbum } from "@/lib/music/itunes";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const album = await lookupItunesAlbum(id);
  if (!album) {
    return NextResponse.json({ error: "Album not found" }, { status: 404 });
  }
  return NextResponse.json({ album });
}
