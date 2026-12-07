import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";

const playbackErrorSchema = z.object({
  songExternalId: z.string().max(120).optional(),
  provider: z.string().max(40).optional(),
  errorMessage: z.string().min(1).max(300),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  const body = await req.json().catch(() => null);
  const parsed = playbackErrorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "errorMessage required" }, { status: 400 });
  }

  await db.logPlaybackError({
    userId: user?.id || null,
    songExternalId: parsed.data.songExternalId || "unknown",
    provider: parsed.data.provider || "audio",
    errorMessage: parsed.data.errorMessage,
  });

  return NextResponse.json({ ok: true });
}
