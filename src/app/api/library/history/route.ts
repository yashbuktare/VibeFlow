import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import type { Track } from "@/types/music";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ history: [] });
  }
  const history = await db.listHistory(user.id, 50);
  return NextResponse.json({ history });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: true, anonymous: true });
  }

  const body = (await req.json().catch(() => null)) as {
    track?: Track;
    completed?: boolean;
    sourceContext?: string;
  } | null;

  if (!body?.track?.id) {
    return NextResponse.json({ error: "Track is required" }, { status: 400 });
  }

  await db.recordHistory({
    userId: user.id,
    track: body.track,
    completed: body.completed,
    sourceContext: body.sourceContext,
  });

  return NextResponse.json({ ok: true });
}
