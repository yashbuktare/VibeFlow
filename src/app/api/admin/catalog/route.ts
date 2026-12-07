import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { catalogStore } from "@/lib/catalog/store";
import { LANGUAGES } from "@/lib/music/taxonomy";
import type { LanguageSlug } from "@/types/music";

const VALID_LANGUAGES = LANGUAGES.map((l) => l.slug) as [LanguageSlug, ...LanguageSlug[]];

const patchSchema = z.object({
  trackId: z.string().min(1),
  verified: z.boolean().optional(),
  hidden: z.boolean().optional(),
  language: z.enum(VALID_LANGUAGES).optional(),
  originalYear: z.number().int().min(1930).max(2026).optional(),
  artistName: z.string().min(1).max(200).optional(),
  title: z.string().min(1).max(200).optional(),
});

const importSchema = z.object({
  csv: z.string().min(10).max(100_000),
});

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return null;
  return user;
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const status = (sp.get("status") || "unverified") as "unverified" | "hidden" | "verified" | "all";
  const query = sp.get("q") || "";
  const limit = Math.min(parseInt(sp.get("limit") || "100", 10) || 100, 200);

  const data = await catalogStore.listAdminTracks({ status, query, limit });
  return NextResponse.json(data);
}

export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const { trackId, ...patch } = parsed.data;
  const updated = await catalogStore.updateAdminTrack(trackId, patch);
  if (!updated) {
    return NextResponse.json({ error: "Track not found" }, { status: 404 });
  }
  return NextResponse.json({ track: updated });
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid CSV text is required" }, { status: 400 });
  }

  const result = await catalogStore.importEditorialCsv(parsed.data.csv);
  return NextResponse.json(result, { status: 201 });
}
