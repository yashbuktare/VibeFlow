"use client";

import type { PartyMoodSlug } from "@/types/music";

export interface SavedRoomTemplate {
  id: string;
  title: string;
  mood: PartyMoodSlug;
  atmospherePrompt: string;
  language: string;
  decade: string;
  playbackMode: "hook_drop" | "full";
  createdAt: string;
}

export interface PartyHistoryRecord {
  code: string;
  title: string;
  mood: PartyMoodSlug;
  hostName: string;
  language?: string;
  decade?: string;
  playedAt: string;
}

export interface BadgeInfo {
  id: "first-party" | "era-explorer" | "antakshari-champion" | "crowd-curator";
  title: string;
  description: string;
  unlockedAt?: string;
}

export const BADGE_CATALOG: BadgeInfo[] = [
  {
    id: "first-party",
    title: "First Party Host",
    description: "Started or joined your first No-Aux Party Room",
  },
  {
    id: "era-explorer",
    title: "Era Explorer",
    description: "Explored songs across 3+ cinema decades (1930s–2026)",
  },
  {
    id: "antakshari-champion",
    title: "Antakshari Champion",
    description: "Scored points in live Party Antakshari mode",
  },
  {
    id: "crowd-curator",
    title: "Crowd Curator",
    description: "Voted & queued tracks in a collaborative room",
  },
];

const TEMPLATES_KEY = "vibeflow_room_templates_v1";
const PARTY_HISTORY_KEY = "vibeflow_party_history_v1";
const BADGES_KEY = "vibeflow_badges_v1";
const ERAS_VISITED_KEY = "vibeflow_eras_visited_v1";
const STREAK_KEY = "vibeflow_streak_v1";

export function listRoomTemplates(): SavedRoomTemplate[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(TEMPLATES_KEY) || "[]") as SavedRoomTemplate[];
  } catch {
    return [];
  }
}

export function saveRoomTemplate(tpl: Omit<SavedRoomTemplate, "id" | "createdAt">): SavedRoomTemplate[] {
  const next: SavedRoomTemplate = {
    ...tpl,
    id: `tpl-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [next, ...listRoomTemplates()].slice(0, 12);
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function deleteRoomTemplate(id: string): SavedRoomTemplate[] {
  const updated = listRoomTemplates().filter((t) => t.id !== id);
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function listPartyHistory(): PartyHistoryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(PARTY_HISTORY_KEY) || "[]") as PartyHistoryRecord[];
  } catch {
    return [];
  }
}

export function recordPartyHistory(entry: Omit<PartyHistoryRecord, "playedAt">): void {
  if (typeof window === "undefined") return;
  try {
    const existing = listPartyHistory().filter((p) => p.code !== entry.code);
    const updated = [{ ...entry, playedAt: new Date().toISOString() }, ...existing].slice(0, 20);
    localStorage.setItem(PARTY_HISTORY_KEY, JSON.stringify(updated));
    unlockBadge("first-party");
    touchDailyStreak();
  } catch {
    // ignore
  }
}

export function getUnlockedBadges(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(BADGES_KEY) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function unlockBadge(id: BadgeInfo["id"]): void {
  if (typeof window === "undefined") return;
  try {
    const map = getUnlockedBadges();
    if (!map[id]) {
      map[id] = new Date().toISOString();
      localStorage.setItem(BADGES_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore
  }
}

export function recordEraExplored(decadeSlug: string): void {
  if (typeof window === "undefined" || !decadeSlug) return;
  try {
    const raw = JSON.parse(localStorage.getItem(ERAS_VISITED_KEY) || "[]") as string[];
    const set = new Set(raw);
    set.add(decadeSlug);
    localStorage.setItem(ERAS_VISITED_KEY, JSON.stringify([...set]));
    if (set.size >= 3) unlockBadge("era-explorer");
    touchDailyStreak();
  } catch {
    // ignore
  }
}

export function touchDailyStreak(): { days: number; lastDate: string } {
  if (typeof window === "undefined") return { days: 0, lastDate: "" };
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = JSON.parse(localStorage.getItem(STREAK_KEY) || "{}") as {
      days?: number;
      lastDate?: string;
    };
    if (raw.lastDate === today) {
      return { days: raw.days || 1, lastDate: today };
    }
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const nextDays = raw.lastDate === yesterday ? (raw.days || 1) + 1 : 1;
    const result = { days: nextDays, lastDate: today };
    localStorage.setItem(STREAK_KEY, JSON.stringify(result));
    return result;
  } catch {
    return { days: 1, lastDate: today };
  }
}

export function getDailyStreak(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = JSON.parse(localStorage.getItem(STREAK_KEY) || "{}") as { days?: number };
    return raw.days || 0;
  } catch {
    return 0;
  }
}
