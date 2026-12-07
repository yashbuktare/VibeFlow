import fs from "fs";
import path from "path";
import crypto from "crypto";
import type {
  ApiUsageLog,
  FavoriteItem,
  ListeningHistoryEntry,
  PartySession,
  PlaybackErrorLog,
  Track,
  UserPlaylist,
  UserProfile,
} from "@/types/music";

export interface StoredLocalUser extends UserProfile {
  passwordHash: string;
}

export interface LocalStoreData {
  users: StoredLocalUser[];
  playlists: UserPlaylist[];
  favorites: FavoriteItem[];
  history: ListeningHistoryEntry[];
  parties: PartySession[];
  cachedTracks: Record<string, Track>;
  youtubeVideoCache: Record<string, string[]>;
  apiUsageLogs: ApiUsageLog[];
  playbackErrors: PlaybackErrorLog[];
  growthMetrics: {
    timeToFirstRoomMsSamples: number[];
    recapShares: number;
    votesCast: number;
    dedicationsSent: number;
    antakshariRounds: number;
    roomsHostedByUser: Record<string, number>;
  };
  platformSettings: {
    defaultPlaybackMode: "hook_drop" | "full";
    maxQueueSize: number;
    featuredHeadline: string;
    partyModeEnabled: boolean;
  };
}

function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function createInitialData(): LocalStoreData {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: "user-admin-1",
        email: "admin@vibeflow.party",
        fullName: "VibeFlow Admin",
        avatarUrl: null,
        role: "admin",
        preferredLanguages: ["hindi", "punjabi", "english"],
        preferredGenres: ["bollywood", "party-anthems", "edm"],
        createdAt: now,
        passwordHash: hashPasswordSync("Admin@VibeFlow2026"),
      },
      {
        id: "user-demo-1",
        email: "demo@vibeflow.party",
        fullName: "DJ Aarav",
        avatarUrl: null,
        role: "user",
        preferredLanguages: ["hindi", "punjabi", "english"],
        preferredGenres: ["bollywood", "punjabi-beats", "pop", "retro"],
        createdAt: now,
        passwordHash: hashPasswordSync("Demo@VibeFlow2026"),
      },
    ],
    playlists: [],
    favorites: [],
    history: [],
    parties: [],
    cachedTracks: {},
    youtubeVideoCache: {},
    apiUsageLogs: [],
    playbackErrors: [],
    growthMetrics: {
      timeToFirstRoomMsSamples: [],
      recapShares: 0,
      votesCast: 0,
      dedicationsSent: 0,
      antakshariRounds: 0,
      roomsHostedByUser: {},
    },
    platformSettings: {
      defaultPlaybackMode: "hook_drop",
      maxQueueSize: 100,
      featuredHeadline: "Turn Any Room Into The Main Stage",
      partyModeEnabled: true,
    },
  };
}

function resolveStorePath(): string {
  try {
    const dir = path.join(process.cwd(), ".vibeflow-data");
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, "store.json");
  } catch {
    return "/tmp/vibeflow-store.json";
  }
}

declare global {
  var __vibeflowLocalStore: LocalStoreData | undefined;
}

export function readLocalStore(): LocalStoreData {
  if (global.__vibeflowLocalStore) {
    return global.__vibeflowLocalStore;
  }

  const filePath = resolveStorePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(raw) as LocalStoreData;
      global.__vibeflowLocalStore = {
        ...createInitialData(),
        ...parsed,
        growthMetrics: {
          ...createInitialData().growthMetrics,
          ...(parsed.growthMetrics || {}),
        },
      };
      return global.__vibeflowLocalStore;
    }
  } catch {
    // Fall back to fresh initial store
  }

  const fresh = createInitialData();
  global.__vibeflowLocalStore = fresh;
  writeLocalStore(fresh);
  return fresh;
}

export function writeLocalStore(data: LocalStoreData): void {
  global.__vibeflowLocalStore = data;
  const filePath = resolveStorePath();
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Read-only filesystem in serverless fallback
  }
}
