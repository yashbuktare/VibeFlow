export type StreamingQuality = "high" | "balanced" | "data-saver";

export interface VibeFlowAppSettings {
  streamingQuality: StreamingQuality;
  preferFullTracks: boolean;
  autoplayQueue: boolean;
  normalizeVolume: boolean;
  autoShowLyrics: boolean;
  explicitFilter: boolean;
}

export const DEFAULT_APP_SETTINGS: VibeFlowAppSettings = {
  streamingQuality: "high",
  preferFullTracks: true,
  autoplayQueue: true,
  normalizeVolume: true,
  autoShowLyrics: false,
  explicitFilter: false,
};

const SETTINGS_KEY = "vibeflow_app_settings_v1";
const SETTINGS_EVENT = "vibeflow-settings-changed";

export function loadAppSettings(): VibeFlowAppSettings {
  if (typeof window === "undefined") return DEFAULT_APP_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<VibeFlowAppSettings>;
    return { ...DEFAULT_APP_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(next: Partial<VibeFlowAppSettings>): VibeFlowAppSettings {
  const merged = { ...loadAppSettings(), ...next };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: merged }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return merged;
}

export function subscribeAppSettings(
  cb: (settings: VibeFlowAppSettings) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<VibeFlowAppSettings>;
    cb(custom.detail || loadAppSettings());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === SETTINGS_KEY) cb(loadAppSettings());
  };
  window.addEventListener(SETTINGS_EVENT, handler);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, handler);
    window.removeEventListener("storage", onStorage);
  };
}
