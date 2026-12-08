import fs from "fs";
import path from "path";
import { assertProductionDatabase, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { catalogStore } from "@/lib/catalog/store";

const QUOTA_FILE = path.join(process.cwd(), ".vibeflow-data", "youtube-quota.json");
const RUNTIME_CATALOG_PATH = path.join(process.cwd(), ".vibeflow-data", "catalog.json");
const SEED_CATALOG_PATH = path.join(process.cwd(), "src", "data", "catalog-seed.json");

function todayIsoDate(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const localYoutubeMisses = new Map<string, string>();

export async function hasRecentYoutubeMiss(input: { trackId?: string; normalizedTitle: string }): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  if (isSupabaseConfigured() && admin) {
    let query = admin.from("tracks").select("youtube_miss_at");
    query = input.trackId ? query.eq("id", input.trackId) : query.eq("normalized_title", input.normalizedTitle);
    const { data } = await query.not("youtube_miss_at", "is", null).limit(1).maybeSingle();
    if (!data?.youtube_miss_at) return false;
    const age = Date.now() - new Date(String(data.youtube_miss_at)).getTime();
    return Number.isFinite(age) && age < 14 * 24 * 60 * 60 * 1000;
  }
  const key = input.trackId || input.normalizedTitle;
  const value = localYoutubeMisses.get(key);
  if (!value) return false;
  const age = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(age) || age >= 14 * 24 * 60 * 60 * 1000) { localYoutubeMisses.delete(key); return false; }
  return true;
}

export async function recordYoutubeMiss(input: { trackId?: string; normalizedTitle: string }): Promise<void> {
  const now = new Date().toISOString();
  const admin = createSupabaseAdminClient();
  if (isSupabaseConfigured() && admin) {
    let query = admin.from("tracks").update({ youtube_miss_at: now });
    query = input.trackId ? query.eq("id", input.trackId) : query.eq("normalized_title", input.normalizedTitle);
    await query;
    return;
  }
  localYoutubeMisses.set(input.trackId || input.normalizedTitle, now);
}

function getDailyLimit(): number {
  const parsed = parseInt(process.env.YOUTUBE_DAILY_QUOTA_BUDGET || "10000", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10000;
}

interface LocalQuotaState {
  usageDate: string;
  unitsUsed: number;
  dailyLimit: number;
}

function readLocalQuota(): LocalQuotaState {
  assertProductionDatabase();
  const today = todayIsoDate();
  const limit = getDailyLimit();
  if (fs.existsSync(QUOTA_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE, "utf8")) as LocalQuotaState;
      if (parsed.usageDate === today) {
        return { usageDate: today, unitsUsed: parsed.unitsUsed || 0, dailyLimit: limit };
      }
    } catch {
      // reset below
    }
  }
  return { usageDate: today, unitsUsed: 0, dailyLimit: limit };
}

function writeLocalQuota(state: LocalQuotaState): void {
  const dir = path.dirname(QUOTA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(QUOTA_FILE, JSON.stringify(state, null, 2), "utf8");
}

export async function getYoutubeQuotaStatus(): Promise<LocalQuotaState> {
  const today = todayIsoDate();
  const dailyLimit = getDailyLimit();
  const admin = createSupabaseAdminClient();
  if (isSupabaseConfigured() && admin) {
    const { data } = await admin
      .from("youtube_quota_daily")
      .select("units_used, daily_limit")
      .eq("usage_date", today)
      .maybeSingle();
    return {
      usageDate: today,
      unitsUsed: Number(data?.units_used || 0),
      dailyLimit: Number(data?.daily_limit || dailyLimit),
    };
  }
  return readLocalQuota();
}

export async function canSpendYoutubeQuota(units: number, maxRatio = 1.0): Promise<boolean> {
  const status = await getYoutubeQuotaStatus();
  const cap = Math.floor(status.dailyLimit * maxRatio);
  return status.unitsUsed + units <= cap;
}

export async function recordYoutubeQuotaSpend(units: number): Promise<void> {
  if (units <= 0) return;
  const today = todayIsoDate();
  const dailyLimit = getDailyLimit();
  const admin = createSupabaseAdminClient();

  if (isSupabaseConfigured() && admin) {
    const { data } = await admin
      .from("youtube_quota_daily")
      .select("units_used")
      .eq("usage_date", today)
      .maybeSingle();
    const nextUsed = Number(data?.units_used || 0) + units;
    await admin.from("youtube_quota_daily").upsert(
      {
        usage_date: today,
        units_used: nextUsed,
        daily_limit: dailyLimit,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "usage_date" }
    );
    return;
  }

  const state = readLocalQuota();
  state.unitsUsed += units;
  writeLocalQuota(state);
}

export async function markYoutubeQuotaExhaustedToday(): Promise<void> {
  const today = todayIsoDate();
  const dailyLimit = getDailyLimit();
  const admin = createSupabaseAdminClient();

  if (isSupabaseConfigured() && admin) {
    await admin.from("youtube_quota_daily").upsert(
      {
        usage_date: today,
        units_used: dailyLimit,
        daily_limit: dailyLimit,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "usage_date" }
    );
    return;
  }
  writeLocalQuota({ usageDate: today, unitsUsed: dailyLimit, dailyLimit });
}

export async function getPermanentTrackYoutubeId(input: {
  trackId?: string;
  normalizedTitle: string;
}): Promise<{ videoId: string; resolvedAt: string | null } | null> {
  const admin = createSupabaseAdminClient();
  if (isSupabaseConfigured() && admin) {
    if (input.trackId) {
      const { data } = await admin
        .from("tracks")
        .select("youtube_video_id, youtube_resolved_at")
        .eq("id", input.trackId)
        .not("youtube_video_id", "is", null)
        .maybeSingle();
      if (data?.youtube_video_id) {
        return {
          videoId: String(data.youtube_video_id),
          resolvedAt: (data.youtube_resolved_at as string | null) || null,
        };
      }
    }
    const { data } = await admin
      .from("tracks")
      .select("youtube_video_id, youtube_resolved_at")
      .eq("normalized_title", input.normalizedTitle)
      .not("youtube_video_id", "is", null)
      .limit(1)
      .maybeSingle();
    if (data?.youtube_video_id) {
      return {
        videoId: String(data.youtube_video_id),
        resolvedAt: (data.youtube_resolved_at as string | null) || null,
      };
    }
    return null;
  }

  // Local dev catalog check
  for (const filePath of [RUNTIME_CATALOG_PATH, SEED_CATALOG_PATH]) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
        tracks?: Record<
          string,
          { id?: string; normalizedTitle?: string; youtubeVideoId?: string | null; youtubeResolvedAt?: string | null }
        >;
      };
      const map = parsed.tracks || {};
      if (input.trackId && map[input.trackId]?.youtubeVideoId) {
        return {
          videoId: map[input.trackId].youtubeVideoId!,
          resolvedAt: map[input.trackId].youtubeResolvedAt || null,
        };
      }
      const match = Object.values(map).find(
        (t) => t.normalizedTitle === input.normalizedTitle && Boolean(t.youtubeVideoId)
      );
      if (match?.youtubeVideoId) {
        return { videoId: match.youtubeVideoId, resolvedAt: match.youtubeResolvedAt || null };
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function savePermanentTrackYoutubeId(input: {
  trackId?: string;
  normalizedTitle: string;
  videoId: string;
  writeSeed?: boolean;
}): Promise<void> {
  const now = new Date().toISOString();
  const admin = createSupabaseAdminClient();
  if (isSupabaseConfigured() && admin) {
    if (input.trackId) {
      await admin
        .from("tracks")
        .update({
          youtube_video_id: input.videoId,
          youtube_resolved_at: now,
          playback_type: "youtube_full",
          updated_at: now,
        })
        .eq("id", input.trackId);
    } else {
      await admin
        .from("tracks")
        .update({
          youtube_video_id: input.videoId,
          youtube_resolved_at: now,
          playback_type: "youtube_full",
          updated_at: now,
        })
        .eq("normalized_title", input.normalizedTitle);
    }
    return;
  }

  // Ensure runtime catalog file has latest tracks so permanent YouTube ID persists across reloads
  await catalogStore.listAdminTracks({ status: "all", limit: 1 });
  const targetPaths = input.writeSeed
    ? [RUNTIME_CATALOG_PATH, SEED_CATALOG_PATH]
    : [RUNTIME_CATALOG_PATH];

  for (const filePath of targetPaths) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
        tracks?: Record<
          string,
          {
            id?: string;
            normalizedTitle?: string;
            youtubeVideoId?: string | null;
            youtubeResolvedAt?: string | null;
            playbackType?: string;
          }
        >;
      };
      const tracks = parsed.tracks || {};
      let modified = false;
      for (const rec of Object.values(tracks)) {
        if (
          (input.trackId && rec.id === input.trackId) ||
          rec.normalizedTitle === input.normalizedTitle
        ) {
          rec.youtubeVideoId = input.videoId;
          rec.youtubeResolvedAt = now;
          rec.playbackType = "youtube_full";
          modified = true;
        }
      }
      if (modified) {
        fs.writeFileSync(filePath, JSON.stringify(parsed, null, 2), "utf8");
      }
    } catch {
      // ignore
    }
  }
}
