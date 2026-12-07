import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import type { AlbumSummary, Track } from "@/types/music";

const favoriteSchema = z.object({
  itemType: z.enum(["song", "album"]),
  track: z.record(z.string(), z.unknown()).optional(),
  album: z.record(z.string(), z.unknown()).optional(),
});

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

  const body = await req.json().catch(() => null);
  const parsed = favoriteSchema.safeParse(body);
  if (
    !parsed.success ||
    (parsed.data.itemType === "song" && !parsed.data.track) ||
    (parsed.data.itemType === "album" && !parsed.data.album)
  ) {
    return NextResponse.json({ error: "Invalid favorite payload" }, { status: 400 });
  }

  const result = await db.toggleFavorite({
    userId: user.id,
    itemType: parsed.data.itemType,
    track: parsed.data.track as Track | undefined,
    album: parsed.data.album as AlbumSummary | undefined,
  });

  const favorites = await db.listFavorites(user.id);
  return NextResponse.json({ ...result, favorites });
}
