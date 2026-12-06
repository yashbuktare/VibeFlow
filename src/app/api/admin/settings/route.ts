import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";

const settingsSchema = z.object({
  defaultPlaybackMode: z.enum(["hook_drop", "full"]).optional(),
  maxQueueSize: z.number().int().min(10).max(500).optional(),
  featuredHeadline: z.string().min(4).max(140).optional(),
  partyModeEnabled: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }

  const updated = await db.updatePlatformSettings(parsed.data);
  return NextResponse.json({ platformSettings: updated });
}
