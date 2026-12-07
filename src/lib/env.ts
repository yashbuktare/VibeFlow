export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  appName: process.env.NEXT_PUBLIC_APP_NAME || "VibeFlow",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  youtubeApiKey: process.env.YOUTUBE_API_KEY || "",
  spotifyClientId: process.env.SPOTIFY_CLIENT_ID || "",
  spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || "",
  authJwtSecret:
    process.env.AUTH_JWT_SECRET ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "vibeflow-dev-fallback-secret-change-in-production-2026"),
  adminEmails: (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  upstashUrl: process.env.UPSTASH_REDIS_REST_URL || "",
  upstashToken: process.env.UPSTASH_REDIS_REST_TOKEN || "",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

export function isProductionMissingSupabase(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    (!env.supabaseUrl || !env.supabaseAnonKey || !env.supabaseServiceRoleKey)
  );
}

export function assertProductionDatabase(): void {
  if (isProductionMissingSupabase()) {
    console.error(
      "[VibeFlow CRITICAL] Production deployment is missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY. Local file-store fallback is disabled in production."
    );
    throw new Error("SUPABASE_CONFIGURATION_MISSING_IN_PRODUCTION");
  }
}

export function isYouTubeConfigured(): boolean {
  return Boolean(env.youtubeApiKey);
}

export function isSpotifyConfigured(): boolean {
  return Boolean(env.spotifyClientId && env.spotifyClientSecret);
}
