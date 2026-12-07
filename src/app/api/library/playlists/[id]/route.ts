import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import type { Track } from "@/types/music";

const playlistActionSchema = z.object({
  action: z.enum(["add", "remove"]).optional(),
  track: z.record(z.string(), z.unknown()).optional(),
  trackId: z.string().max(120).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = playlistActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid playlist action payload" }, { status: 400 });
  }

  if (parsed.data.action === "remove" && parsed.data.trackId) {
    const playlist = await db.removeTrackFromPlaylist(id, user.id, parsed.data.trackId);
    if (!playlist) return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    return NextResponse.json({ playlist });
  }

  if (!parsed.data.track) {
    return NextResponse.json({ error: "Track is required" }, { status: 400 });
  }

  const playlist = await db.addTrackToPlaylist(id, user.id, parsed.data.track as unknown as Track);
  if (!playlist) return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
  return NextResponse.json({ playlist });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const deleted = await db.deletePlaylist(id, user.id, user.role === "admin");
  if (!deleted) {
    return NextResponse.json({ error: "Playlist not found or forbidden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
