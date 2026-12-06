import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { isSupabaseConfigured } from "@/lib/env";
import type { GenreSlug, LanguageSlug } from "@/types/music";

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({
    user,
    authMode: isSupabaseConfigured() ? "supabase" : "local",
    googleOAuthEnabled: isSupabaseConfigured(),
  });
}

const patchSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  preferredLanguages: z.array(z.string()).optional(),
  preferredGenres: z.array(z.string()).optional(),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile payload" }, { status: 400 });
  }

  const updated = await db.updateUserPreferences(user.id, {
    fullName: parsed.data.fullName,
    preferredLanguages: parsed.data.preferredLanguages as LanguageSlug[] | undefined,
    preferredGenres: parsed.data.preferredGenres as GenreSlug[] | undefined,
  });

  return NextResponse.json({ user: updated });
}
