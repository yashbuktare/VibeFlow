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
  youtubeVideoId: string | null;
  youtubeMode: boolean;
  youtubeAvailable: boolean;
  authGateOpen: boolean;
  setAuthGateOpen: (open: boolean) => void;
  registerYtContainer: (el: HTMLDivElement | null) => void;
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
  const nextTrackRef = useRef<() => void>(() => {});
  const currentTrackRef = useRef<Track | null>(null);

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
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);
  const [youtubeMode, setYoutubeMode] = useState(false);
  const [youtubeAvailable, setYoutubeAvailable] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);

  useEffect(() => {
    if (user) {
      setAuthGateOpen(false);
    }
  }, [user]);

  const checkGuestPlaybackAllowed = useCallback(
    (trackId: string): boolean => {
      if (user) return true;
      try {
        const firstId = localStorage.getItem("vibeflow_guest_song_id");
        if (!firstId) {
          localStorage.setItem("vibeflow_guest_song_id", trackId);
          return true;
        }
        if (firstId === trackId) {
          return true;
        }
      } catch {
        return true;
      }

      audioRef.current?.pause();
      try {
        ytPlayerRef.current?.pauseVideo();
      } catch {
        // ignore
      }
      setIsPlaying(false);
      setAuthGateOpen(true);
      return false;
    },
    [user]
  );

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  currentTrackRef.current = currentTrack;

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setYoutubeAvailable(Boolean(d?.integrations?.youtube)))
      .catch(() => {});
  }, []);

  // Hydrate persisted queue
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { queue?: Track[]; currentIndex?: number; volume?: number };
        if (Array.isArray(parsed.queue) && parsed.queue.length > 0) {
          setQueue(parsed.queue);
          setCurrentIndex(
            typeof parsed.currentIndex === "number" && parsed.currentIndex < parsed.queue.length
              ? parsed.currentIndex
              : 0
          );
        }
        if (typeof parsed.volume === "number") setVolumeState(parsed.volume);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Persist queue & volume
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ queue: queue.slice(0, 60), currentIndex, volume })
      );
    } catch {
      // Ignore
    }
  }, [queue, currentIndex, volume]);

  const recordHistory = useCallback((track: Track, sourceContext = "player") => {
    void fetch("/api/library/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ track, completed: false, sourceContext }),
    }).catch(() => {});
  }, []);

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

      if (track.previewUrl) {
        audio.src = track.previewUrl;
        audio.volume = isMuted ? 0 : volume;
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
    [isMuted, volume]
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
      setCurrentTime(0);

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
              if (loadAppSettings().autoplayQueue || repeat === "one") {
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
      setCurrentTime(0);

      // Audius full-length MP3s play natively in <audio>
      if (track.isFullTrack || !autoPlay) {
        await playHtmlAudioFallback(track, autoPlay);
        return;
      }

      const settings = loadAppSettings();
      // If YouTube Data API v3 is configured and user wants full-track streams, play full track
      if (youtubeAvailable && settings.preferFullTracks && settings.streamingQuality !== "data-saver") {
        try {
          const res = await fetch(
            `/api/music/youtube?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artistName)}`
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
          };
          if (data.videoId) {
            await startYouTubeVideo(data.videoId, data.candidateIds || [data.videoId], track);
            return;
          }
        } catch {
          // Fall back to audio preview cleanly
        }
      }

      await playHtmlAudioFallback(track, autoPlay);
    },
    [playHtmlAudioFallback, startYouTubeVideo, youtubeAvailable]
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
      if (!checkGuestPlaybackAllowed(target.id)) return;
      setCurrentIndex(nextIdx);
      void loadAndPlayTrack(target, true);
      recordHistory(target, "queue");
    }
  }, [checkGuestPlaybackAllowed, currentIndex, currentTrack, loadAndPlayTrack, queue, recordHistory, repeat, shuffle, youtubeMode]);

  nextTrackRef.current = nextTrack;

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
      if (!checkGuestPlaybackAllowed(target.id)) return;
      setCurrentIndex(prevIdx);
      void loadAndPlayTrack(target, true);
      recordHistory(target, "queue");
    }
  }, [checkGuestPlaybackAllowed, currentIndex, currentTime, loadAndPlayTrack, queue, recordHistory, youtubeMode]);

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
      if (loadAppSettings().autoplayQueue || repeat === "one") {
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
    }, 450);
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

  const playTrack = useCallback(
    (track: Track, newQueue?: Track[], sourceContext = "discover", startAtSec = 0) => {
      if (!checkGuestPlaybackAllowed(track.id)) {
        return;
      }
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
    [checkGuestPlaybackAllowed, loadAndPlayTrack, queue, recordHistory]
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
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setYoutubeMode(false);
    setYoutubeVideoId(null);
  }, []);

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (!isPlaying && !checkGuestPlaybackAllowed(currentTrack.id)) return;
    if (youtubeMode && ytPlayerRef.current) {
      if (isPlaying) ytPlayerRef.current.pauseVideo();
      else ytPlayerRef.current.playVideo();
      return;
    }

    if (youtubeAvailable && !currentTrack.isFullTrack && !isPlaying && !audioRef.current?.currentTime) {
      void loadAndPlayTrack(currentTrack, true);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    if (!currentTrack.previewUrl) {
      setPlaybackNotice("No direct audio preview — use YT Music or Full Video.");
      return;
    }
    if (isPlaying) {
      audio.pause();
    } else {
      void audio.play().catch(() => {});
    }
  }, [checkGuestPlaybackAllowed, currentTrack, isPlaying, loadAndPlayTrack, youtubeAvailable, youtubeMode]);

  const seekTo = useCallback(
    (seconds: number) => {
      if (youtubeMode && ytPlayerRef.current) {
        ytPlayerRef.current.seekTo(seconds, true);
        setCurrentTime(seconds);
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      audio.currentTime = seconds;
      setCurrentTime(seconds);
    },
    [youtubeMode]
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
        youtubeVideoId,
        youtubeMode,
        youtubeAvailable,
        authGateOpen,
        setAuthGateOpen,
        registerYtContainer,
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
