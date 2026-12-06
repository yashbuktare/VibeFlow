import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import type { AlbumSummary, Track } from "@/types/music";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ favorites: [] });
  }
  const favorites = await db.listFavorites(user.id);
  return NextResponse.json({ favorites });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to save favorites" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    itemType?: "song" | "album";
    track?: Track;
    album?: AlbumSummary;
  } | null;

  if (!body?.itemType || (body.itemType === "song" && !body.track) || (body.itemType === "album" && !body.album)) {
    return NextResponse.json({ error: "Invalid favorite payload" }, { status: 400 });
  }

  const result = await db.toggleFavorite({
    userId: user.id,
    itemType: body.itemType,
    track: body.track,
    album: body.album,
  });

  const favorites = await db.listFavorites(user.id);
  return NextResponse.json({ ...result, favorites });
}
