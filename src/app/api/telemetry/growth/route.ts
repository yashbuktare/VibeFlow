import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db/repository";

const growthSchema = z.object({
  event: z.enum([
    "time_to_first_room",
    "recap_share",
    "vote",
    "dedication",
    "antakshari_round",
    "room_hosted",
    "skip_passed",
    "game_started",
  ]),
  valueMs: z.number().min(0).max(600_000).optional(),
  hostKey: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = growthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid growth event payload" }, { status: 400 });
  }

  await db.recordGrowthMetric({
    event: parsed.data.event,
    valueMs: parsed.data.valueMs,
    hostKey: parsed.data.hostKey,
  });

  return NextResponse.json({ ok: true });
}
