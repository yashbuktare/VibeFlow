import { NextRequest } from "next/server";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

interface BucketEntry {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, BucketEntry>();

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = memoryBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    memoryBuckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: limit - 1, resetAt };
  }

  if (existing.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

export async function checkRateLimitAsync(
  key: string,
  limit = 60,
  windowMs = 60_000
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  // 1. Upstash Redis REST when configured
  if (env.upstashUrl && env.upstashToken) {
    try {
      const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
      const redisKey = `vf:rl:${key}`;
      const res = await fetch(`${env.upstashUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.upstashToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", redisKey],
          ["EXPIRE", redisKey, windowSec, "NX"],
        ]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data[0]?.result || 1);
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAt: Date.now() + windowMs,
        };
      }
    } catch {
      // Fall through to Supabase or dev fallback
    }
  }

  // 2. Supabase PostgreSQL atomic RPC fallback for serverless deployments
  const admin = createSupabaseAdminClient();
  if (isSupabaseConfigured() && admin) {
    try {
      const { data, error } = await admin.rpc("check_rate_limit", {
        p_key: key,
        p_limit: limit,
        p_window_ms: windowMs,
      });
      const row = Array.isArray(data) ? data[0] : data;
      if (!error && row && typeof row.allowed === "boolean") {
        return {
          allowed: row.allowed,
          remaining: Number(row.remaining ?? 0),
          resetAt: row.reset_at ? new Date(row.reset_at).getTime() : Date.now() + windowMs,
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 3. In-memory fallback (local development only)
  return checkRateLimit(key, limit, windowMs);
}
