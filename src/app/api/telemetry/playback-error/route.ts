import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  const body = (await req.json().catch(() => null)) as {
    songExternalId?: string;
    provider?: string;
    errorMessage?: string;
  } | null;

  if (!body?.errorMessage) {
    return NextResponse.json({ error: "errorMessage required" }, { status: 400 });
  }

  await db.logPlaybackError({
    userId: user?.id || null,
    songExternalId: body.songExternalId || "unknown",
    provider: body.provider || "audio",
    errorMessage: body.errorMessage.slice(0, 300),
  });

  return NextResponse.json({ ok: true });
}
