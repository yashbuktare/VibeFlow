"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Track } from "@/types/music";
import { useAuth } from "@/context/AuthContext";
import { loadAppSettings } from "@/lib/settings/appSettings";
import { getOfflineAudioObjectUrl } from "@/lib/offline/offlineVault";
import {
  ambientEngine,
  DEFAULT_SOUND_LAB_STATE,
  SOUND_LAB_PRESETS,
  type SoundLabPreset,
  type SoundLabState,
} from "@/lib/audio/soundLabEngine";
import {
  beginSpotifyPkceAuth,
  clearSpotifyToken,
  getStoredSpotifyToken,
  loadSpotifyWebPlaybackSdk,
} from "@/lib/music/spotifySdk";

export type RepeatMode = "off" | "all" | "one";

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  loadVideoById: (videoId: string) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface PlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  isExpanded: boolean;
  isQueueOpen: boolean;
  playbackNotice: string | null;
  quotaExceeded: boolean;
  youtubeVideoId: string | null;
  youtubeMode: boolean;
  youtubeAvailable: boolean;
  spotifyConnected: boolean;
  isPreviewFallback: boolean;
  crossfadeSec: number;
  setCrossfadeSec: (sec: number) => void;
  connectSpotify: () => Promise<void>;
  disconnectSpotify: () => void;
  authGateOpen: boolean;
  setAuthGateOpen: (open: boolean) => void;
  registerYtContainer: (el: HTMLDivElement | null) => void;
  registerTrackEndedHandler: (handler: (() => void) | null) => void;
  playTrack: (
    track: Track,
    newQueue?: Track[],
    sourceContext?: string,
    startAtSec?: number
  ) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setExpanded: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  toggleYouTubeMode: () => Promise<void>;
  retryFullTrack: () => Promise<void>;
  soundLab: SoundLabState;
  updateSoundLab: (patch: Partial<SoundLabState>) => void;
  applySoundLabPreset: (preset: SoundLabPreset) => void;
}

const STORAGE_KEY = "vibeflow_player_queue_v1";

const PlayerContext = createContext<PlayerContextValue | null>(null);

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      resolve();
    };
    if (!existing) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    }
  });
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytCandidatesRef = useRef<string[]>([]);
  const ytCandidateIdxRef = useRef<number>(0);
  const pendingStartSecRef = useRef<number>(0);
  const lastSavedTimeRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(30);
  const nextTrackRef = useRef<() => void>(() => {});
  const partyTrackEndedRef = useRef<(() => void) | null>(null);
  const currentSourceContextRef = useRef<string>("discover");
  const currentTrackRef = useRef<Track | null>(null);
  const offlineBlobUrlRef = useRef<string | null>(null);

  const [hydrated, setHydrated] = useState(false);
  const [soundLab, setSoundLab] = useState<SoundLabState>(DEFAULT_SOUND_LAB_STATE);

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const [isExpanded, setExpanded] = useState(false);
  const [isQueueOpen, setQueueOpen] = useState(false);
  const [playbackNotice, setPlaybackNotice] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);
  const [youtubeMode, setYoutubeMode] = useState(false);
  const [youtubeAvailable, setYoutubeAvailable] = useState(false);
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [spotifyDeviceId, setSpotifyDeviceId] = useState<string | null>(null);
  const [spotifyPlaying, setSpotifyPlaying] = useState(false);
  const [crossfadeSec, setCrossfadeSec] = useState<number>(4);
  const [isPreviewFallback, setIsPreviewFallback] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);

  useEffect(() => {
    if (user) {
      const t = setTimeout(() => setAuthGateOpen(false), 0);
      return () => clearTimeout(t);
    }
  }, [user]);


  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  useEffect(() => {
    currentTrackRef.current = currentTrack;
    currentTimeRef.current = currentTime;
    durationRef.current = duration;
  }, [currentTrack, currentTime, duration]);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setYoutubeAvailable(Boolean(d?.integrations?.youtube)))
      .catch(() => {});

    const spToken = getStoredSpotifyToken();
    if (spToken) {
      const spTimer = setTimeout(() => setSpotifyConnected(true), 0);
      void loadSpotifyWebPlaybackSdk().then(() => {
        const SpotifyGlobal = (window as unknown as {
          Spotify?: {
            Player: new (opts: {
              name: string;
              getOAuthToken: (cb: (t: string) => void) => void;
              volume: number;
            }) => {
              addListener: (ev: string, cb: (payload: { device_id?: string }) => void) => void;
              connect: () => Promise<boolean>;
            };
          };
        }).Spotify;
        if (!SpotifyGlobal?.Player) return;
        const player = new SpotifyGlobal.Player({
          name: "VibeFlow Host Speaker",
          getOAuthToken: (cb) => {
            const latest = getStoredSpotifyToken();
            if (latest) cb(latest.accessToken);
          },
          volume: 0.85,
        });
        player.addListener("ready", ({ device_id }) => {
          if (device_id) setSpotifyDeviceId(device_id);
        });
        void player.connect();
      });
      return () => clearTimeout(spTimer);
    }
  }, []);

  const connectSpotify = useCallback(async () => {
    const res = await beginSpotifyPkceAuth();
    if (!res.ok && res.error) {
      setPlaybackNotice(res.error);
    }
  }, []);

  const disconnectSpotify = useCallback(() => {
    clearSpotifyToken();
    setSpotifyConnected(false);
    setSpotifyDeviceId(null);
    setSpotifyPlaying(false);
  }, []);

  const fadeOutCurrentAudio = useCallback(async () => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const ms = prefersReduced ? 0 : Math.min(2500, Math.max(0, crossfadeSec * 250));
    if (ms < 150 || isMuted) return;
    const steps = 6;
    const stepMs = Math.floor(ms / steps);
    for (let i = steps - 1; i >= 0; i--) {
      const ratio = i / steps;
      if (audioRef.current) audioRef.current.volume = Math.max(0, volume * ratio);
      try {
        ytPlayerRef.current?.setVolume(Math.round(volume * ratio * 100));
      } catch {
        // ignore
      }
      await new Promise((r) => setTimeout(r, stepMs));
    }
  }, [crossfadeSec, isMuted, volume]);

  const fadeInCurrentAudio = useCallback(async () => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const ms = prefersReduced ? 0 : Math.min(2200, Math.max(0, crossfadeSec * 220));
    if (ms < 150 || isMuted) {
      if (audioRef.current) audioRef.current.volume = isMuted ? 0 : volume;
      try {
        ytPlayerRef.current?.setVolume(isMuted ? 0 : Math.round(volume * 100));
      } catch {
        // ignore
      }
      return;
    }
    const steps = 6;
    const stepMs = Math.floor(ms / steps);
    for (let i = 1; i <= steps; i++) {
      const ratio = i / steps;
      if (audioRef.current) audioRef.current.volume = Math.max(0, volume * ratio);
      try {
        ytPlayerRef.current?.setVolume(Math.round(volume * ratio * 100));
      } catch {
        // ignore
      }
      await new Promise((r) => setTimeout(r, stepMs));
    }
  }, [crossfadeSec, isMuted, volume]);

  const persistPlayerSnapshot = useCallback(
    (overrideTime?: number) => {
      if (!hydrated) return;
      try {
        const timeToSave =
          typeof overrideTime === "number" ? overrideTime : currentTimeRef.current;
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            queue: queue.slice(0, 60),
            currentIndex,
            volume,
            currentTime: Number.isFinite(timeToSave) ? timeToSave : 0,
            duration: Number.isFinite(durationRef.current) ? durationRef.current : 30,
            youtubeVideoId,
          })
        );
        lastSavedTimeRef.current = Date.now();
      } catch {
        // Ignore storage quota errors
      }
    },
    [currentIndex, hydrated, queue, volume, youtubeVideoId]
  );

  // Hydrate persisted queue, track, and exact playback position
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            queue?: Track[];
            currentIndex?: number;
            volume?: number;
            currentTime?: number;
            duration?: number;
            youtubeVideoId?: string | null;
          };
          if (Array.isArray(parsed.queue) && parsed.queue.length > 0) {
            const validIdx =
              typeof parsed.currentIndex === "number" &&
              parsed.currentIndex >= 0 &&
              parsed.currentIndex < parsed.queue.length
                ? parsed.currentIndex
                : 0;
            const resumedTrack = parsed.queue[validIdx];
            setQueue(parsed.queue);
            setCurrentIndex(validIdx);

            const savedDuration =
              typeof parsed.duration === "number" && parsed.duration > 0
                ? parsed.duration
                : resumedTrack?.durationMs
                ? Math.round(resumedTrack.durationMs / 1000)
                : 30;
            setDuration(savedDuration);

            if (typeof parsed.currentTime === "number" && parsed.currentTime > 0) {
              const clampedTime = Math.min(parsed.currentTime, savedDuration);
              setCurrentTime(clampedTime);
              pendingStartSecRef.current = clampedTime;
            }
            if (parsed.youtubeVideoId) {
              setYoutubeVideoId(parsed.youtubeVideoId);
            }
          }
          if (typeof parsed.volume === "number") setVolumeState(parsed.volume);
        }
      } catch {
        // Ignore storage errors
      } finally {
        setHydrated(true);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Cross-device fallback: when logged in with no local queue, load most recent track from history
  useEffect(() => {
    if (!user || !hydrated || queue.length > 0) return;
    let cancelled = false;
    fetch("/api/library/history")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { history?: Array<{ track?: Track }> } | null) => {
        if (cancelled || !data?.history?.length) return;
        const tracks = data.history
          .map((h) => h.track)
          .filter((t): t is Track => Boolean(t?.id));
        if (tracks.length > 0) {
          setQueue((prev) => (prev.length > 0 ? prev : tracks));
          setCurrentIndex((prev) => (prev >= 0 ? prev : 0));
          if (tracks[0].durationMs) setDuration(Math.round(tracks[0].durationMs / 1000));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hydrated, user, queue.length]);

  // Persist queue, index, volume, duration immediately
  useEffect(() => {
    persistPlayerSnapshot();
  }, [persistPlayerSnapshot, duration]);

  // Persist playback position every ~1.5s while playing and immediately on pause
  useEffect(() => {
    if (!hydrated) return;
    if (!isPlaying) {
      const t = setTimeout(() => persistPlayerSnapshot(currentTime), 0);
      return () => clearTimeout(t);
    }
    if (Date.now() - lastSavedTimeRef.current >= 1500) {
      const t = setTimeout(() => persistPlayerSnapshot(currentTime), 0);
      return () => clearTimeout(t);
    }
  }, [currentTime, hydrated, isPlaying, persistPlayerSnapshot]);

  // Ensure exact timestamp is flushed before leaving/closing/hiding the tab
  useEffect(() => {
    const flush = () => persistPlayerSnapshot(currentTimeRef.current);
    const onVisChange = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, [persistPlayerSnapshot]);

  const recordHistory = useCallback((track: Track, sourceContext = "player") => {
    void fetch("/api/library/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ track, completed: false, sourceContext }),
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem("vibeflow_sound_lab_v1");
        if (raw) {
          setSoundLab((prev) => ({ ...prev, ...(JSON.parse(raw) as Partial<SoundLabState>) }));
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => {
      clearTimeout(t);
      ambientEngine.stop();
      if (offlineBlobUrlRef.current) {
        URL.revokeObjectURL(offlineBlobUrlRef.current);
      }
    };
  }, []);

  const updateSoundLab = useCallback((patch: Partial<SoundLabState>) => {
    setSoundLab((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem("vibeflow_sound_lab_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const applySoundLabPreset = useCallback(
    (presetId: SoundLabPreset) => {
      const found = SOUND_LAB_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      updateSoundLab({ preset: presetId, ...found.patch });
    },
    [updateSoundLab]
  );

  // Sync Sound Lab parameters with <audio>, YouTube, and Ambient Noise Engine
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.playbackRate = soundLab.playbackRate;
        if ("preservesPitch" in audio) {
          (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch =
            soundLab.preservesPitch;
        }
      } catch {
        // ignore
      }
    }
    if (ytPlayerRef.current) {
      try {
        const yt = ytPlayerRef.current as YTPlayerInstance & {
          setPlaybackRate?: (r: number) => void;
        };
        if (typeof yt.setPlaybackRate === "function") {
          yt.setPlaybackRate(soundLab.playbackRate >= 1.12 ? 1.25 : soundLab.playbackRate <= 0.9 ? 0.75 : 1);
        }
      } catch {
        // ignore
      }
    }
    if (isPlaying || soundLab.ambientScene !== "off") {
      ambientEngine.setScene(soundLab.ambientScene, soundLab.ambientVolume);
    }
  }, [isPlaying, soundLab]);

  const playHtmlAudioFallback = useCallback(
    async (track: Track, autoPlay: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;

      setYoutubeMode(false);
      setYoutubeVideoId(null);
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }

      if (offlineBlobUrlRef.current) {
        URL.revokeObjectURL(offlineBlobUrlRef.current);
        offlineBlobUrlRef.current = null;
      }

      const offlineUrl = await getOfflineAudioObjectUrl(track.id);
      if (offlineUrl) {
        offlineBlobUrlRef.current = offlineUrl;
      }
      const playableSrc = offlineUrl || track.previewUrl;

      if (playableSrc) {
        const resumeAt = pendingStartSecRef.current > 0 ? pendingStartSecRef.current : 0;
        pendingStartSecRef.current = 0;

        audio.src = playableSrc;
        audio.volume = isMuted ? 0 : volume;
        try {
          audio.playbackRate = soundLab.playbackRate;
          if ("preservesPitch" in audio) {
            (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch =
              soundLab.preservesPitch;
          }
        } catch {
          // ignore
        }
        if (resumeAt > 0) {
          const applySeek = () => {
            try {
              const target =
                Number.isFinite(audio.duration) && audio.duration > 0
                  ? Math.min(resumeAt, Math.max(0, audio.duration - 0.5))
                  : resumeAt;
              audio.currentTime = target;
              setCurrentTime(target);
            } catch {
              // ignore
            }
          };
          if (audio.readyState >= 1) {
            applySeek();
          } else {
            audio.addEventListener("loadedmetadata", applySeek, { once: true });
          }
        }
        if (autoPlay) {
          try {
            await audio.play();
            setIsPlaying(true);
          } catch (err) {
            setIsPlaying(false);
            setPlaybackNotice("Click Play to start audio (browser autoplay policy).");
            void fetch("/api/telemetry/playback-error", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                songExternalId: track.externalId,
                provider: track.provider,
                errorMessage: err instanceof Error ? err.message : "Autoplay blocked",
              }),
            }).catch(() => {});
          }
        }
      } else {
        audio.removeAttribute("src");
        setIsPlaying(false);
        setPlaybackNotice("Direct audio preview unavailable — use YT Music or Source link.");
      }
    },
    [isMuted, soundLab.playbackRate, soundLab.preservesPitch, volume]
  );

  const startYouTubeVideo = useCallback(
    async (videoId: string, candidateIds: string[], track: Track) => {
      await loadYouTubeIframeApi();
      const host = ytContainerRef.current;
      if (!host || !window.YT?.Player) {
        await playHtmlAudioFallback(track, true);
        return;
      }

      audioRef.current?.pause();
      ytCandidatesRef.current = candidateIds.length ? candidateIds : [videoId];
      ytCandidateIdxRef.current = 0;
      setYoutubeVideoId(videoId);
      setYoutubeMode(true);
      if (pendingStartSecRef.current > 0) {
        setCurrentTime(pendingStartSecRef.current);
      } else {
        setCurrentTime(0);
      }

      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.loadVideoById(videoId);
          ytPlayerRef.current.setVolume(isMuted ? 0 : Math.round(volume * 100));
          if (pendingStartSecRef.current > 0) {
            ytPlayerRef.current.seekTo(pendingStartSecRef.current, true);
            pendingStartSecRef.current = 0;
          }
          ytPlayerRef.current.playVideo();
          return;
        } catch {
          try {
            ytPlayerRef.current.destroy();
          } catch {
            // ignore
          }
          ytPlayerRef.current = null;
        }
      }

      host.innerHTML = "";
      const inner = document.createElement("div");
      host.appendChild(inner);

      ytPlayerRef.current = new window.YT.Player(inner, {
        videoId,
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: (e) => {
            e.target.setVolume(isMuted ? 0 : Math.round(volume * 100));
            if (pendingStartSecRef.current > 0) {
              e.target.seekTo(pendingStartSecRef.current, true);
              pendingStartSecRef.current = 0;
            }
            e.target.playVideo();
            const d = e.target.getDuration();
            if (Number.isFinite(d) && d > 0) setDuration(d);
          },
          onStateChange: (e) => {
            const PS = window.YT?.PlayerState;
            if (!PS) return;
            if (e.data === PS.PLAYING) {
              setIsPlaying(true);
              const d = e.target.getDuration();
              if (Number.isFinite(d) && d > 0) setDuration(d);
            } else if (e.data === PS.PAUSED) {
              setIsPlaying(false);
            } else if (e.data === PS.ENDED) {
              if (partyTrackEndedRef.current && currentSourceContextRef.current.startsWith("party:")) {
                partyTrackEndedRef.current();
              } else if (loadAppSettings().autoplayQueue || repeat === "one") {
                nextTrackRef.current();
              } else {
                setIsPlaying(false);
              }
            }
          },
          onError: () => {
            const nextCandIdx = ytCandidateIdxRef.current + 1;
            const cands = ytCandidatesRef.current;
            if (nextCandIdx < cands.length) {
              ytCandidateIdxRef.current = nextCandIdx;
              const nextVid = cands[nextCandIdx];
              setYoutubeVideoId(nextVid);
              try {
                ytPlayerRef.current?.loadVideoById(nextVid);
              } catch {
                if (currentTrackRef.current) {
                  void playHtmlAudioFallback(currentTrackRef.current, true);
                }
              }
            } else if (currentTrackRef.current) {
              setPlaybackNotice("YouTube embed restricted by label — playing preview.");
              void playHtmlAudioFallback(currentTrackRef.current, true);
            }
          },
        },
      });
    },
    [isMuted, playHtmlAudioFallback, volume]
  );

  const loadAndPlayTrack = useCallback(
    async (track: Track, autoPlay: boolean) => {
      setPlaybackNotice(null);
      setQuotaExceeded(false);
      setIsPreviewFallback(false);
      setSpotifyPlaying(false);
      setCurrentTime(pendingStartSecRef.current > 0 ? pendingStartSecRef.current : 0);

      if (autoPlay && (isPlaying || spotifyPlaying)) {
        await fadeOutCurrentAudio();
      }

      // 1. Optional Spotify Web Playback SDK for authenticated Spotify Premium host
      const spToken = getStoredSpotifyToken();
      if (autoPlay && spToken && spotifyDeviceId) {
        let resolvedUri = track.spotifyUri || null;
        if (!resolvedUri) {
          try {
            const uriRes = await fetch(
              `/api/music/spotify?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artistName)}`
            );
            if (uriRes.ok) {
              const uriJson = (await uriRes.json()) as { uri?: string | null };
              resolvedUri = uriJson.uri || null;
            }
          } catch {
            // ignore
          }
        }
        if (resolvedUri) {
          try {
            const spRes = await fetch(
              `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(spotifyDeviceId)}`,
              {
                method: "PUT",
                headers: {
                  Authorization: `Bearer ${spToken.accessToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ uris: [resolvedUri] }),
              }
            );
            if (spRes.ok) {
              setYoutubeMode(false);
              setSpotifyPlaying(true);
              setIsPlaying(true);
              setDuration(Math.round((track.durationMs || 210000) / 1000));
              return;
            }
          } catch {
            // fall through to YouTube or preview cleanly
          }
        }
      }

      // 2. Directly play already-resolved permanent YouTube video ID (zero quota spent)
      if (autoPlay && track.youtubeVideoId) {
        await startYouTubeVideo(track.youtubeVideoId, [track.youtubeVideoId], track);
        void fadeInCurrentAudio();
        return;
      }

      // 3. Local offline tracks or Audius full-length MP3s play natively in <audio>
      if (track.provider === "local" || track.isFullTrack || !autoPlay) {
        if (
          !autoPlay &&
          !track.isFullTrack &&
          !track.youtubeVideoId &&
          track.playbackType !== "audius_full" &&
          track.playbackType !== "youtube_full"
        ) {
          setIsPreviewFallback(true);
        }
        await playHtmlAudioFallback(track, autoPlay);
        if (autoPlay) void fadeInCurrentAudio();
        return;
      }

      // 3. Play saved offline copy if available before calling YouTube
      const offlineUrl = await getOfflineAudioObjectUrl(track.id);
      if (offlineUrl) {
        URL.revokeObjectURL(offlineUrl);
        await playHtmlAudioFallback(track, autoPlay);
        if (autoPlay) void fadeInCurrentAudio();
        return;
      }

      const settings = loadAppSettings();
      // 4. YouTube Data API v3 + IFrame Player (Primary full-track speaker)
      if (youtubeAvailable && settings.preferFullTracks && settings.streamingQuality !== "data-saver") {
        try {
          const partyCodeParam = currentSourceContextRef.current.startsWith("party:")
            ? `&partyCode=${encodeURIComponent(currentSourceContextRef.current.slice(6))}`
            : "";
          const res = await fetch(
            `/api/music/youtube?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artistName)}&trackId=${encodeURIComponent(track.id)}&durationMs=${encodeURIComponent(String(track.durationMs || 0))}${partyCodeParam}`
          );
          if (res.status === 401) {
            setIsPlaying(false);
            setAuthGateOpen(true);
            return;
          }
          const data = (await res.json()) as {
            videoId?: string | null;
            candidateIds?: string[];
            configured?: boolean;
            quotaExceeded?: boolean;
            audiusFallbackUrl?: string | null;
          };
          if (data.videoId) {
            await startYouTubeVideo(data.videoId, data.candidateIds || [data.videoId], track);
            void fadeInCurrentAudio();
            return;
          }
          if (data.audiusFallbackUrl) {
            setIsPreviewFallback(false);
            await playHtmlAudioFallback({ ...track, previewUrl: data.audiusFallbackUrl, isFullTrack: true }, autoPlay);
            if (autoPlay) void fadeInCurrentAudio();
            return;
          }
          if (data.quotaExceeded) {
            setQuotaExceeded(true);
            setPlaybackNotice(
              "YouTube daily quota exhausted — playing 30s preview."
            );
            void fetch("/api/telemetry/playback-error", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                songExternalId: track.id,
                provider: "youtube",
                errorMessage: "YouTube daily quota exhausted — fell back to preview",
              }),
            }).catch(() => {});
          }
        } catch {
          // Fall back to labelled 30s preview cleanly
        }
      }

      // 5. Explicit 30s preview fallback
      setIsPreviewFallback(true);
      await playHtmlAudioFallback(track, autoPlay);
      if (autoPlay) void fadeInCurrentAudio();
    },
    [
      fadeInCurrentAudio,
      fadeOutCurrentAudio,
      isPlaying,
      playHtmlAudioFallback,
      spotifyDeviceId,
      spotifyPlaying,
      startYouTubeVideo,
      youtubeAvailable,
    ]
  );

  const nextTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === "one" && currentTrack) {
      if (youtubeMode && ytPlayerRef.current) {
        ytPlayerRef.current.seekTo(0, true);
        ytPlayerRef.current.playVideo();
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play().catch(() => {});
      }
      setIsPlaying(true);
      return;
    }

    let nextIdx = currentIndex + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === currentIndex);
    } else if (nextIdx >= queue.length) {
      if (repeat === "all") {
        nextIdx = 0;
      } else {
        setIsPlaying(false);
        return;
      }
    }

    const target = queue[nextIdx];
    if (target) {
      pendingStartSecRef.current = 0;
      setCurrentIndex(nextIdx);
      void loadAndPlayTrack(target, true);
      recordHistory(target, "queue");
    }
  }, [currentIndex, currentTrack, loadAndPlayTrack, queue, recordHistory, repeat, shuffle, youtubeMode]);

  useEffect(() => {
    nextTrackRef.current = nextTrack;
  }, [nextTrack]);

  const prevTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (currentTime > 4) {
      if (youtubeMode && ytPlayerRef.current) {
        ytPlayerRef.current.seekTo(0, true);
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      setCurrentTime(0);
      return;
    }
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
    const target = queue[prevIdx];
    if (target) {
      pendingStartSecRef.current = 0;
      setCurrentIndex(prevIdx);
      void loadAndPlayTrack(target, true);
      recordHistory(target, "queue");
    }
  }, [currentIndex, currentTime, loadAndPlayTrack, queue, recordHistory, youtubeMode]);

  // Bind HTMLAudioElement listeners
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onDurationChange = () =>
      setDuration(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      setPlaybackNotice("Stream failed to load — open official source link or skip.");
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onDurationChange);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onDurationChange);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (partyTrackEndedRef.current && currentSourceContextRef.current.startsWith("party:")) {
        partyTrackEndedRef.current();
      } else if (loadAppSettings().autoplayQueue || repeat === "one") {
        nextTrack();
      } else {
        setIsPlaying(false);
      }
    };
    audio.addEventListener("ended", onEnded);
    return () => audio.removeEventListener("ended", onEnded);
  }, [nextTrack, repeat]);

  // Poll YouTube player progress smoothly
  useEffect(() => {
    if (!youtubeMode || !isPlaying) return;
    const timer = setInterval(() => {
      const yt = ytPlayerRef.current;
      if (!yt) return;
      try {
        const t = yt.getCurrentTime();
        const d = yt.getDuration();
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch {
        // ignore
      }
    }, 120);
    return () => clearInterval(timer);
  }, [youtubeMode, isPlaying]);

  useEffect(() => {
    if (!playbackNotice) return;
    const t = setTimeout(() => setPlaybackNotice(null), 3500);
    return () => clearTimeout(t);
  }, [playbackNotice]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
    if (ytPlayerRef.current) {
      try {
        if (isMuted) ytPlayerRef.current.mute();
        else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(Math.round(volume * 100));
        }
      } catch {
        // ignore
      }
    }
  }, [volume, isMuted]);

  const registerYtContainer = useCallback((el: HTMLDivElement | null) => {
    ytContainerRef.current = el;
  }, []);

  const registerTrackEndedHandler = useCallback((handler: (() => void) | null) => {
    partyTrackEndedRef.current = handler;
  }, []);

  const playTrack = useCallback(
    (track: Track, newQueue?: Track[], sourceContext = "discover", startAtSec = 0) => {
      currentSourceContextRef.current = sourceContext;
      let targetQueue = queue;
      let targetIdx = queue.findIndex((t) => t.id === track.id);

      if (newQueue && newQueue.length > 0) {
        targetQueue = newQueue;
        targetIdx = newQueue.findIndex((t) => t.id === track.id);
        if (targetIdx === -1) {
          targetQueue = [track, ...newQueue];
          targetIdx = 0;
        }
      } else if (targetIdx === -1) {
        targetQueue = [track, ...queue];
        targetIdx = 0;
      }

      pendingStartSecRef.current = startAtSec > 0 ? startAtSec : 0;
      setQueue(targetQueue);
      setCurrentIndex(targetIdx);
      void loadAndPlayTrack(track, true);
      recordHistory(track, sourceContext);
    },
    [loadAndPlayTrack, queue, recordHistory]
  );

  const addToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.some((t) => t.id === track.id)) {
          setPlaybackNotice(`"${track.title}" is already in queue`);
          return prev;
        }
        const next = [...prev, track];
        if (currentIndex === -1 || prev.length === 0) {
          setCurrentIndex(0);
          void playHtmlAudioFallback(track, false);
        }
        setPlaybackNotice(`Added "${track.title}" to queue`);
        return next;
      });
    },
    [currentIndex, playHtmlAudioFallback]
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      setQueue((prev) => {
        const updated = prev.filter((_, i) => i !== index);
        if (index < currentIndex) {
          setCurrentIndex((c) => Math.max(0, c - 1));
        } else if (index === currentIndex) {
          if (updated.length === 0) {
            setCurrentIndex(-1);
            audioRef.current?.pause();
            ytPlayerRef.current?.pauseVideo();
            setIsPlaying(false);
          } else {
            const nextIdx = Math.min(index, updated.length - 1);
            setCurrentIndex(nextIdx);
            void loadAndPlayTrack(updated[nextIdx], isPlaying);
          }
        }
        return updated;
      });
    },
    [currentIndex, isPlaying, loadAndPlayTrack]
  );

  const clearQueue = useCallback(() => {
    audioRef.current?.pause();
    try {
      ytPlayerRef.current?.stopVideo();
    } catch {
      // ignore
    }
    pendingStartSecRef.current = 0;
    setQueue([]);
    setCurrentIndex(-1);
    setCurrentTime(0);
    setIsPlaying(false);
    setYoutubeMode(false);
    setYoutubeVideoId(null);
  }, []);

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (youtubeMode && ytPlayerRef.current) {
      if (isPlaying) ytPlayerRef.current.pauseVideo();
      else ytPlayerRef.current.playVideo();
      return;
    }

    const audio = audioRef.current;
    // After page reload / re-login, hydrated tracks have no active stream loaded yet; resume from saved time
    if (!isPlaying && (!audio?.src || (youtubeAvailable && !currentTrack.isFullTrack && !audio?.currentTime))) {
      if (currentTime > 0 && pendingStartSecRef.current === 0) {
        pendingStartSecRef.current = currentTime;
      }
      void loadAndPlayTrack(currentTrack, true);
      return;
    }

    if (!audio) return;
    if (!audio.src && !currentTrack.previewUrl) {
      setPlaybackNotice("No direct audio preview — use YT Music or Source link.");
      return;
    }
    if (isPlaying) {
      audio.pause();
    } else {
      void audio.play().catch(() => {});
    }
  }, [currentTime, currentTrack, isPlaying, loadAndPlayTrack, youtubeAvailable, youtubeMode]);

  const seekTo = useCallback(
    (seconds: number) => {
      if (youtubeMode && ytPlayerRef.current) {
        ytPlayerRef.current.seekTo(seconds, true);
        setCurrentTime(seconds);
        persistPlayerSnapshot(seconds);
        return;
      }
      const audio = audioRef.current;
      if (audio?.src) {
        audio.currentTime = seconds;
      } else {
        pendingStartSecRef.current = seconds;
      }
      setCurrentTime(seconds);
      persistPlayerSnapshot(seconds);
    },
    [persistPlayerSnapshot, youtubeMode]
  );

  const setVolume = useCallback((vol: number) => {
    setVolumeState(Math.max(0, Math.min(1, vol)));
    if (vol > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => setIsMuted((m) => !m), []);
  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(
    () => setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off")),
    []
  );

  // Media Session API for Lock Screen / Media Keys / Bluetooth Controls
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !currentTrack) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artistName,
        album: currentTrack.albumTitle,
        artwork: currentTrack.artworkUrl
          ? [{ src: currentTrack.artworkUrl, sizes: "512x512", type: "image/jpeg" }]
          : [],
      });
      navigator.mediaSession.setActionHandler("play", () => togglePlay());
      navigator.mediaSession.setActionHandler("pause", () => togglePlay());
      navigator.mediaSession.setActionHandler("previoustrack", () => prevTrack());
      navigator.mediaSession.setActionHandler("nexttrack", () => nextTrack());
      navigator.mediaSession.setActionHandler("seekto", (d) => {
        if (typeof d.seekTime === "number") seekTo(d.seekTime);
      });
    } catch {
      // Ignore browser mediaSession restrictions
    }
  }, [currentTrack, nextTrack, prevTrack, seekTo, togglePlay]);

  // Global keyboard shortcuts (Space, ArrowLeft/Right, N, P, M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!currentTrack) return;

      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        seekTo(Math.min(duration || 30, currentTime + 5));
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        seekTo(Math.max(0, currentTime - 5));
      } else if (e.key === "n" || e.key === "N") {
        nextTrack();
      } else if (e.key === "p" || e.key === "P") {
        prevTrack();
      } else if (e.key === "m" || e.key === "M") {
        toggleMute();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentTime, currentTrack, duration, nextTrack, prevTrack, seekTo, toggleMute, togglePlay]);

  const toggleYouTubeMode = useCallback(async () => {
    if (!currentTrack) return;
    if (youtubeMode) {
      await playHtmlAudioFallback(currentTrack, true);
      return;
    }
    try {
      const res = await fetch(
        `/api/music/youtube?title=${encodeURIComponent(currentTrack.title)}&artist=${encodeURIComponent(currentTrack.artistName)}`
      );
      const data = await res.json();
      if (data.videoId) {
        await startYouTubeVideo(data.videoId, data.candidateIds || [data.videoId], currentTrack);
      } else if (!data.configured) {
        setPlaybackNotice(
          "YouTube full-track playback requires YOUTUBE_API_KEY in .env.local."
        );
      } else {
        setPlaybackNotice("No embeddable YouTube video found for this track.");
      }
    } catch {
      setPlaybackNotice("Could not reach YouTube resolver.");
    }
  }, [currentTrack, playHtmlAudioFallback, startYouTubeVideo, youtubeMode]);

  const retryFullTrack = useCallback(async () => {
    if (!currentTrack) return;
    setQuotaExceeded(false);
    setPlaybackNotice("Retrying full-track lookup...");
    await loadAndPlayTrack(currentTrack, true);
  }, [currentTrack, loadAndPlayTrack]);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        currentIndex,
        isPlaying,
        currentTime,
        duration,
        volume,
        isMuted,
        shuffle,
        repeat,
        isExpanded,
        isQueueOpen,
        playbackNotice,
        quotaExceeded,
        youtubeVideoId,
        youtubeMode,
        youtubeAvailable,
        spotifyConnected,
        isPreviewFallback,
        crossfadeSec,
        setCrossfadeSec,
        connectSpotify,
        disconnectSpotify,
        authGateOpen,
        setAuthGateOpen,
        registerYtContainer,
        registerTrackEndedHandler,
        playTrack,
        addToQueue,
        removeFromQueue,
        clearQueue,
        togglePlay,
        nextTrack,
        prevTrack,
        seekTo,
        setVolume,
        toggleMute,
        toggleShuffle,
        cycleRepeat,
        setExpanded,
        setQueueOpen,
        toggleYouTubeMode,
        retryFullTrack,
        soundLab,
        updateSoundLab,
        applySoundLabPreset,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}
