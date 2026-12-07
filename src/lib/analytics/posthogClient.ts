"use client";

import posthog from "posthog-js";

let initialized = false;

export function initPostHog() {
  if (typeof window === "undefined" || initialized) return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    person_profiles: "identified_only",
    capture_pageview: true,
    autocapture: false,
  });
  initialized = true;
}

export function trackGrowthEvent(
  eventName:
    | "room_created"
    | "guest_joined"
    | "song_queued"
    | "vote_cast"
    | "skip_voted"
    | "dedication_sent"
    | "recap_shared"
    | "antakshari_round"
    | "guess_era_answered",
  properties: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === "undefined") return;
  initPostHog();
  if (process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    posthog.capture(eventName, properties);
  }
}
