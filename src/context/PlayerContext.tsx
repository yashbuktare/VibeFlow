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

export type RepeatMode = "off" | "all" | "one";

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
  playTrack: (track: Track, newQueue?: Track[], sourceContext?: string) => void;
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

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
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

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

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

  const loadAndPlayAudio = useCallback(async (track: Track, autoPlay: boolean) => {
    const audio = audioRef.current;
    if (!audio) return;

    setYoutubeVideoId(null);
    setYoutubeMode(false);
    setPlaybackNotice(null);
    setCurrentTime(0);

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
      setPlaybackNotice(
        "Direct 30s audio preview unavailable for this track. Open official provider link or enable YouTube API."
      );
    }
  }, [isMuted, volume]);

  const nextTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === "one" && currentTrack) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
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
    setCurrentIndex(nextIdx);
    if (target) {
      void loadAndPlayAudio(target, true);
      recordHistory(target, "queue");
    }
  }, [currentIndex, currentTrack, loadAndPlayAudio, queue, recordHistory, repeat, shuffle]);

  const prevTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 4) {
      audioRef.current.currentTime = 0;
      return;
    }
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
    const target = queue[prevIdx];
    setCurrentIndex(prevIdx);
    if (target) {
      void loadAndPlayAudio(target, true);
      recordHistory(target, "queue");
    }
  }, [currentIndex, loadAndPlayAudio, queue, recordHistory]);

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
    const onEnded = () => nextTrack();
    audio.addEventListener("ended", onEnded);
    return () => audio.removeEventListener("ended", onEnded);
  }, [nextTrack]);

  useEffect(() => {
    if (!playbackNotice) return;
    const t = setTimeout(() => setPlaybackNotice(null), 3500);
    return () => clearTimeout(t);
  }, [playbackNotice]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const playTrack = useCallback(
    (track: Track, newQueue?: Track[], sourceContext = "discover") => {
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

      setQueue(targetQueue);
      setCurrentIndex(targetIdx);
      void loadAndPlayAudio(track, true);
      recordHistory(track, sourceContext);
    },
    [loadAndPlayAudio, queue, recordHistory]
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
          void loadAndPlayAudio(track, false);
        }
        setPlaybackNotice(`Added "${track.title}" to queue`);
        return next;
      });
    },
    [currentIndex, loadAndPlayAudio]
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
            setIsPlaying(false);
          } else {
            const nextIdx = Math.min(index, updated.length - 1);
            setCurrentIndex(nextIdx);
            void loadAndPlayAudio(updated[nextIdx], isPlaying);
          }
        }
        return updated;
      });
    },
    [currentIndex, isPlaying, loadAndPlayAudio]
  );

  const clearQueue = useCallback(() => {
    audioRef.current?.pause();
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (!currentTrack.previewUrl && !youtubeMode) {
      setPlaybackNotice("No direct audio preview — try Official Video or external link.");
      return;
    }
    if (isPlaying) {
      audio.pause();
    } else {
      void audio.play().catch(() => {});
    }
  }, [currentTrack, isPlaying, youtubeMode]);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    setCurrentTime(seconds);
  }, []);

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

  const toggleYouTubeMode = useCallback(async () => {
    if (!currentTrack) return;
    if (youtubeMode) {
      setYoutubeMode(false);
      return;
    }
    try {
      const res = await fetch(
        `/api/music/youtube?title=${encodeURIComponent(currentTrack.title)}&artist=${encodeURIComponent(currentTrack.artistName)}`
      );
      const data = await res.json();
      if (data.videoId) {
        audioRef.current?.pause();
        setIsPlaying(false);
        setYoutubeVideoId(data.videoId);
        setYoutubeMode(true);
        setExpanded(true);
        setPlaybackNotice(null);
      } else if (!data.configured) {
        setPlaybackNotice(
          "YouTube full-video embed requires YOUTUBE_API_KEY in .env. Playing official 30s preview."
        );
      } else {
        setPlaybackNotice("No embeddable YouTube video found for this track.");
      }
    } catch {
      setPlaybackNotice("Could not reach YouTube resolver.");
    }
  }, [currentTrack, youtubeMode]);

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
