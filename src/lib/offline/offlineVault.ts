"use client";

import type { Track } from "@/types/music";

export interface OfflineVaultItem {
  id: string;
  track: Track;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
  source: "local-file" | "saved-stream";
}

interface OfflineDbRecord extends OfflineVaultItem {
  blob: Blob;
}

const DB_NAME = "vibeflow_offline_vault_v1";
const STORE_NAME = "tracks";
const DB_VERSION = 1;
const VAULT_EVENT = "vibeflow-offline-vault-changed";

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Could not open Offline Vault"));
  });
}

function notifyVaultChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(VAULT_EVENT));
  }
}

export function subscribeOfflineVault(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(VAULT_EVENT, cb);
  return () => window.removeEventListener(VAULT_EVENT, cb);
}

export async function listOfflineTracks(): Promise<OfflineVaultItem[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as OfflineDbRecord[];
        resolve(
          rows
            .map(({ blob: _b, ...meta }) => meta)
            .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
        );
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getOfflineAudioObjectUrl(trackId: string): Promise<string | null> {
  try {
    const db = await openVaultDb();
    const record = await new Promise<OfflineDbRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(trackId);
      req.onsuccess = () => resolve(req.result as OfflineDbRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record?.blob) return null;
    return URL.createObjectURL(record.blob);
  } catch {
    return null;
  }
}

export async function isTrackSavedOffline(trackId: string): Promise<boolean> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getKey(trackId);
      req.onsuccess = () => resolve(Boolean(req.result));
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

function probeFileDurationSec(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const finish = (sec: number) => {
      URL.revokeObjectURL(url);
      resolve(sec);
    };
    const timer = setTimeout(() => finish(180), 2500);
    audio.onloadedmetadata = () => {
      clearTimeout(timer);
      finish(Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : 180);
    };
    audio.onerror = () => {
      clearTimeout(timer);
      finish(180);
    };
    audio.src = url;
  });
}

export async function importLocalAudioFile(file: File): Promise<OfflineVaultItem> {
  const durationSec = await probeFileDurationSec(file);
  const rawName = file.name.replace(/\.[^.]+$/, "");
  const parts = rawName.split(" - ");
  const artistName = parts.length > 1 ? parts[0].trim() : "Local File";
  const title = parts.length > 1 ? parts.slice(1).join(" - ").trim() : rawName.trim();
  const id = `offline-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const nowIso = new Date().toISOString();
  const track: Track = {
    id,
    externalId: id,
    provider: "local",
    title: title || "Untitled Track",
    artistId: "local-vault",
    artistName,
    albumId: "offline-vault",
    albumTitle: "Offline Vault",
    artworkUrl: "/icon.svg",
    previewUrl: null,
    externalUrl: "",
    durationMs: durationSec * 1000,
    isFullTrack: true,
    releaseDate: nowIso.slice(0, 10),
    releaseYear: new Date().getFullYear(),
    decade: "2020-2026",
    language: "english",
    genre: "indie",
    moodTags: ["offline"],
    hookStartSec: 0,
  };

  const record: OfflineDbRecord = {
    id,
    track,
    mimeType: file.type || "audio/mpeg",
    sizeBytes: file.size,
    addedAt: new Date().toISOString(),
    source: "local-file",
    blob: file,
  };

  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  notifyVaultChanged();
  const { blob: _b, ...meta } = record;
  return meta;
}

export async function saveStreamTrackOffline(track: Track): Promise<OfflineVaultItem> {
  if (!track.previewUrl) {
    throw new Error("Track has no downloadable direct audio stream.");
  }
  const res = await fetch(track.previewUrl);
  if (!res.ok) {
    throw new Error("Could not download audio stream.");
  }
  const blob = await res.blob();
  const record: OfflineDbRecord = {
    id: track.id,
    track: { ...track, isFullTrack: true },
    mimeType: blob.type || "audio/mpeg",
    sizeBytes: blob.size,
    addedAt: new Date().toISOString(),
    source: "saved-stream",
    blob,
  };

  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  notifyVaultChanged();
  const { blob: _b, ...meta } = record;
  return meta;
}

export async function removeOfflineTrack(trackId: string): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyVaultChanged();
}

const OFFLINE_LYRICS_KEY = "vibeflow_offline_lyrics_v1";

export function cacheOfflineLyrics(
  trackId: string,
  payload: { plainLyrics: string | null; syncedLyrics: string | null; source?: string }
) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(OFFLINE_LYRICS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    map[trackId] = payload;
    // Cap stored lyric entries cleanly
    const keys = Object.keys(map);
    if (keys.length > 80) {
      delete map[keys[0]];
    }
    localStorage.setItem(OFFLINE_LYRICS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getCachedOfflineLyrics(trackId: string): {
  plainLyrics: string | null;
  syncedLyrics: string | null;
  source?: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(OFFLINE_LYRICS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<
      string,
      { plainLyrics: string | null; syncedLyrics: string | null; source?: string }
    >;
    return map[trackId] || null;
  } catch {
    return null;
  }
}
