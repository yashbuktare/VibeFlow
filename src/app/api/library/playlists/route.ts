import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import type { Track } from "@/types/music";

export async function GET() {
  const user = await getCurrentUser();
  const playlists = await db.listPlaylists(user?.id);
  return NextResponse.json({ playlists });
}

const createSchema = z.object({
  title: z.string().min(1).max(80),
  description: z.string().max(300).optional(),
  isPublic: z.boolean().optional(),
  tracks: z.array(z.any()).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to create playlists" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid playlist payload" }, { status: 400 });
  }

  const playlist = await db.createPlaylist({
    userId: user.id,
    title: parsed.data.title,
    description: parsed.data.description,
    isPublic: parsed.data.isPublic,
    tracks: (parsed.data.tracks || []) as Track[],
  });

  return NextResponse.json({ playlist }, { status: 201 });
}
