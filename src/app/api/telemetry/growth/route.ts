import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/repository";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    event?:
      | "time_to_first_room"
      | "recap_share"
      | "vote"
      | "dedication"
      | "antakshari_round"
      | "room_hosted";
    valueMs?: number;
    hostKey?: string;
  } | null;

  if (!body?.event) {
    return NextResponse.json({ error: "Missing event" }, { status: 400 });
  }

  await db.recordGrowthMetric({
    event: body.event,
    valueMs: body.valueMs,
    hostKey: body.hostKey,
  });

  return NextResponse.json({ ok: true });
}
