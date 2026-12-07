import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import type { Track } from "@/types/music";

const historySchema = z.object({
  track: z.object({ id: z.string().min(1) }).passthrough(),
  completed: z.boolean().optional(),
  sourceContext: z.string().max(120).optional(),
});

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

  const body = await req.json().catch(() => null);
  const parsed = historySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Track is required" }, { status: 400 });
  }

  await db.recordHistory({
    userId: user.id,
    track: parsed.data.track as unknown as Track,
    completed: parsed.data.completed,
    sourceContext: parsed.data.sourceContext,
  });

  return NextResponse.json({ ok: true });
}
