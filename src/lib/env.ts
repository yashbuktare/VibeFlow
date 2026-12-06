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
    "vibeflow-dev-fallback-secret-change-in-production-2026",
  adminEmails: (process.env.ADMIN_EMAILS || "admin@vibeflow.party")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  upstashUrl: process.env.UPSTASH_REDIS_REST_URL || "",
  upstashToken: process.env.UPSTASH_REDIS_REST_TOKEN || "",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

export function isYouTubeConfigured(): boolean {
  return Boolean(env.youtubeApiKey);
}

export function isSpotifyConfigured(): boolean {
  return Boolean(env.spotifyClientId && env.spotifyClientSecret);
}
