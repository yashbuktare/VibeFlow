"use client";

import posthog from "posthog-js";
import { track } from "@vercel/analytics";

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
    | "time_to_first_room"
    | "guest_joined"
    | "song_added"
    | "vote_cast"
    | "skip_passed"
    | "game_started"
    | "recap_shared",
  properties: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === "undefined") return;
  const cleanProps: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(properties)) {
    if (v !== undefined) cleanProps[k] = v;
  }
  track(eventName, cleanProps);
  initPostHog();
  if (process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    posthog.capture(eventName, cleanProps);
  }
}
