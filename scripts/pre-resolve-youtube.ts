import fs from "fs";
import path from "path";

const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx > 0 && !line.trim().startsWith("#")) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}

// Share of the daily YouTube quota this batch job may use. The rest stays free
// for songs guests request live. Override with PRE_RESOLVE_MAX_RATIO (0.1-0.95).
const MAX_RATIO = (() => {
  const v = parseFloat(process.env.PRE_RESOLVE_MAX_RATIO || "");
  return Number.isFinite(v) && v >= 0.1 && v <= 0.95 ? v : 0.7;
})();
const MAX_PCT = Math.round(MAX_RATIO * 100);

async function main() {
  const { catalogStore } = await import("../src/lib/catalog/store");
  const { resolveYouTubeVideoId } = await import("../src/lib/music/youtube");
  const { getYoutubeQuotaStatus } = await import("../src/lib/catalog/quota");
  const { PARTY_MOODS } = await import("../src/lib/music/taxonomy");
  type Track = import("../src/types/music").Track;

  const targetSlugs = [
    "editorial-hero-spotlight",
    "editorial-trending",
    "editorial-india-languages",
    "editorial-marathi-classics",
    ...PARTY_MOODS.map((m) => `mood-${m.slug}`),
  ];

  const queue: Track[] = [];
  const seen = new Set<string>();

  for (const slug of targetSlugs) {
    const res = await catalogStore.getCollectionTracks(slug, false);
    for (const t of res.tracks) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        queue.push(t);
      }
    }
  }

  // Also add top 200 verified tracks by popularity
  const top200 = await catalogStore.queryVerifiedTracks({ limit: 200 });
  for (const t of top200) {
    if (!seen.has(t.id)) {
      seen.add(t.id);
      queue.push(t);
    }
  }

  console.log(`Pre-resolving YouTube IDs for ${queue.length} target tracks (stopping at ${MAX_PCT}% daily quota)...`);
  let resolvedCount = 0;
  let quotaStopped = false;

  for (const track of queue) {
    const status = await getYoutubeQuotaStatus();
    if (status.unitsUsed >= status.dailyLimit * MAX_RATIO) {
      console.log(
        `Stopping pre-resolution cleanly at ${MAX_PCT}% daily budget (${status.unitsUsed}/${status.dailyLimit}).`
      );
      quotaStopped = true;
      break;
    }

    if (track.playbackType !== "preview_only" || track.youtubeVideoId) {
      continue;
    }

    const res = await resolveYouTubeVideoId(track.title, track.artistName, {
      trackId: track.id,
      durationMs: track.durationMs,
      maxQuotaRatio: MAX_RATIO,
      writeSeed: true,
    });

    if (res.quotaExceeded) {
      console.log("YouTube quota exhausted — halting pre-resolution cleanly.");
      quotaStopped = true;
      break;
    }

    if (res.videoId) {
      resolvedCount += 1;
      console.log(`  Resolved [${track.title}] -> ${res.videoId}`);
    }
  }

  const finalStatus = await getYoutubeQuotaStatus();
  console.log("Pre-resolve summary:", {
    newlyResolved: resolvedCount,
    quotaUsed: finalStatus.unitsUsed,
    dailyLimit: finalStatus.dailyLimit,
    stoppedAtBudgetOrLimit: quotaStopped,
  });
}

void main();
