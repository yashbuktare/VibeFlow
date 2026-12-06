import { NextResponse } from "next/server";
import { isSpotifyConfigured, isSupabaseConfigured, isYouTubeConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: "VibeFlow",
    timestamp: new Date().toISOString(),
    integrations: {
      supabase: isSupabaseConfigured(),
      youtube: isYouTubeConfigured(),
      spotify: isSpotifyConfigured(),
      itunes: true,
      lrclib: true,
    },
  });
}
