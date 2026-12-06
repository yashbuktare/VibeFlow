import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import type { Track } from "@/types/music";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const body = (await req.json().catch(() => null)) as {
    action?: "add" | "remove";
    track?: Track;
    trackId?: string;
  } | null;

  if (body?.action === "remove" && body.trackId) {
    const playlist = await db.removeTrackFromPlaylist(id, user.id, body.trackId);
    if (!playlist) return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    return NextResponse.json({ playlist });
  }

  if (!body?.track) {
    return NextResponse.json({ error: "Track is required" }, { status: 400 });
  }

  const playlist = await db.addTrackToPlaylist(id, user.id, body.track);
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
