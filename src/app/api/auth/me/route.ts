import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { env, isSupabaseConfigured } from "@/lib/env";
import type { GenreSlug, LanguageSlug } from "@/types/music";

const TRACKED_OAUTH_PROVIDERS = [
  "google",
  "apple",
  "x",
  "twitter",
  "github",
  "discord",
  "spotify",
];

async function fetchEnabledOAuthProviders(): Promise<string[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const res = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: env.supabaseAnonKey },
      next: { revalidate: 15 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { external?: Record<string, boolean> };
    const ext = data.external || {};
    return TRACKED_OAUTH_PROVIDERS.filter((p) => ext[p] === true);
  } catch {
    return [];
  }
}

export async function GET() {
  const [user, enabledOAuthProviders] = await Promise.all([
    getCurrentUser(),
    fetchEnabledOAuthProviders(),
  ]);

  return NextResponse.json({
    user,
    authMode: isSupabaseConfigured() ? "supabase" : "local",
    googleOAuthEnabled: enabledOAuthProviders.includes("google"),
    enabledOAuthProviders,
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
