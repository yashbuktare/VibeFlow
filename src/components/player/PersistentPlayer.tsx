"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronDown,
  CloudRain,
  Download,
  ExternalLink,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { getActiveOAuthProviders } from "@/lib/auth/oauthProviders";
import { useOAuthPopup } from "@/lib/auth/useOAuthPopup";
import { OAuthBrandButton, OAuthBrandLogo } from "@/components/auth/OAuthBrandButton";
import { loadAppSettings } from "@/lib/settings/appSettings";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import { formatDisplayArtists } from "@/lib/music/metadataUtils";
import { hasNonLatinScript, transliterateToRoman } from "@/lib/music/transliterate";
import {
  SOUND_LAB_PRESETS,
  type AmbientScene,
} from "@/lib/audio/soundLabEngine";
import {
  extractAlbumAura,
  fallbackAuraFromSeed,
  type AlbumAura,
} from "@/lib/ui/albumAura";
import {
  cacheOfflineLyrics,
  getCachedOfflineLyrics,
  isTrackSavedOffline,
  saveStreamTrackOffline,
} from "@/lib/offline/offlineVault";

interface SyncedVariant {
  id: string;
  label: string;
  durationSec: number;
  syncedLyrics: string;
  plainLyrics: string | null;
}

function parseLrcLines(synced: string | null): Array<{ time: number; text: string }> {
  if (!synced) return [];
  const lines: Array<{ time: number; text: string }> = [];
  let headerOffsetSec = 0;

  for (const raw of synced.split("\n")) {
    const offsetMatch = raw.match(/\[offset:\s*([+-]?\d+)\]/i);
    if (offsetMatch) {
      headerOffsetSec = -parseInt(offsetMatch[1], 10) / 1000;
      continue;
    }

    const timestamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (timestamps.length === 0) continue;

    const text = raw.replace(/\[(\d+):(\d+(?:\.\d+)?)\]/g, "").trim();
    if (!text) continue;

    for (const match of timestamps) {
      const min = parseInt(match[1], 10);
      const sec = parseFloat(match[2]);
      const time = Math.max(0, min * 60 + sec + headerOffsetSec);
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

const LYRIC_OFFSET_STORAGE_KEY = "vibeflow_lyric_offsets_v1";

function loadSavedLyricOffset(trackId: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(LYRIC_OFFSET_STORAGE_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    const val = map[trackId];
    return typeof val === "number" && Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function saveLyricOffset(trackId: string, offsetSec: number): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LYRIC_OFFSET_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    if (Math.abs(offsetSec) < 0.05) {
      delete map[trackId];
    } else {
      map[trackId] = Number(offsetSec.toFixed(1));
    }
    localStorage.setItem(LYRIC_OFFSET_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function PersistentPlayer() {
  const {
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
    youtubeMode,
    spotifyConnected,
    authGateOpen,
    setAuthGateOpen,
    registerYtContainer,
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
    playTrack,
    removeFromQueue,
    clearQueue,
    toggleYouTubeMode,
    retryFullTrack,
    soundLab,
    updateSoundLab,
    applySoundLabPreset,
    isPreviewFallback,
  } = usePlayer();

  const { isSongFavorited, toggleFavoriteSong, enabledOAuthProviders, refreshAuth, refreshLibrary } =
    useAuth();
  const activeSocials = getActiveOAuthProviders(enabledOAuthProviders);
  const [oauthModalError, setOauthModalError] = useState<string | null>(null);
  const { pendingProvider, startOAuth, cancelOAuth } = useOAuthPopup({
    onSuccess: async () => {
      await refreshAuth();
      await refreshLibrary();
      setOauthModalError(null);
      setAuthGateOpen(false);
    },
    onError: (msg) => setOauthModalError(msg),
  });
  const [activeTab, setActiveTab] = useState<"artwork" | "lyrics" | "sound" | "queue">("artwork");
  const [showVideoInFullscreen, setShowVideoInFullscreen] = useState(true);
  const [lyricScriptMode, setLyricScriptMode] = useState<"original" | "romanized" | "both">("both");
  const [aura, setAura] = useState<AlbumAura>(() => fallbackAuraFromSeed("VibeFlow"));
  const [offlineSaved, setOfflineSaved] = useState(false);
  const [savingOffline, setSavingOffline] = useState(false);

  useEffect(() => {
    if (isExpanded && loadAppSettings().autoShowLyrics) {
      const t = setTimeout(() => setActiveTab("lyrics"), 0);
      return () => clearTimeout(t);
    }
  }, [isExpanded]);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const [lyricOffsetSec, setLyricOffsetSec] = useState(0);
  const [lyrics, setLyrics] = useState<{
    loading: boolean;
    plain: string | null;
    synced: string | null;
    syncedVariants?: SyncedVariant[];
    source?: string;
  }>({ loading: false, plain: null, synced: null, syncedVariants: [] });

  useEffect(() => {
    const t = setTimeout(() => {
      if (currentTrack?.id) {
        setLyricOffsetSec(loadSavedLyricOffset(currentTrack.id));
      } else {
        setLyricOffsetSec(0);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [currentTrack?.id]);

  const adjustLyricOffset = (deltaSec: number | "reset") => {
    if (!currentTrack?.id) return;
    const next = deltaSec === "reset" ? 0 : Math.max(-30, Math.min(30, lyricOffsetSec + deltaSec));
    const rounded = Number(next.toFixed(1));
    setLyricOffsetSec(rounded);
    saveLyricOffset(currentTrack.id, rounded);
  };

  const syncedLines = useMemo(() => parseLrcLines(lyrics.synced), [lyrics.synced]);
  const activeLyricIndex = useMemo(() => {
    if (!syncedLines.length) return -1;
    let idx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (syncedLines[i].time + lyricOffsetSec <= currentTime + 0.08) idx = i;
      else break;
    }
    return idx;
  }, [syncedLines, currentTime, lyricOffsetSec]);

  useEffect(() => {
    activeLyricRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeLyricIndex]);

  const targetLyricsDuration =
    duration > 35
      ? Math.round(duration)
      : currentTrack?.durationMs
      ? Math.round(currentTrack.durationMs / 1000)
      : 0;

  useEffect(() => {
    if (!currentTrack) return;
    let cancelled = false;
    void extractAlbumAura(currentTrack.artworkUrl, `${currentTrack.title}-${currentTrack.artistName}`).then(
      (extracted) => {
        if (!cancelled) setAura(extracted);
      }
    );
    void isTrackSavedOffline(currentTrack.id).then((saved) => {
      if (!cancelled) setOfflineSaved(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack]);

  useEffect(() => {
    if (!currentTrack || !isExpanded || activeTab !== "lyrics") return;
    let cancelled = false;
    const initTimer = setTimeout(
      () => setLyrics({ loading: true, plain: null, synced: null, syncedVariants: [] }),
      0
    );
    const params = new URLSearchParams({
      title: currentTrack.title,
      artist: currentTrack.artistName,
      album: currentTrack.albumTitle || "",
    });
    if (targetLyricsDuration > 35) {
      params.set("duration", String(targetLyricsDuration));
    }
    fetch(`/api/music/lyrics?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) {
          const payload = {
            plain: data.plainLyrics || null,
            synced: data.syncedLyrics || null,
            syncedVariants: data.syncedVariants || [],
            source: data.source,
          };
          setLyrics({ loading: false, ...payload });
          if (payload.plain || payload.synced) {
            cacheOfflineLyrics(currentTrack.id, {
              plainLyrics: payload.plain,
              syncedLyrics: payload.synced,
              source: payload.source,
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          const cached = getCachedOfflineLyrics(currentTrack.id);
          setLyrics({
            loading: false,
            plain: cached?.plainLyrics || null,
            synced: cached?.syncedLyrics || null,
            syncedVariants: [],
            source: cached ? `${cached.source || "Offline Cache"} (Offline)` : undefined,
          });
        }
      });
    return () => {
      cancelled = true;
      clearTimeout(initTimer);
    };
  }, [currentTrack, isExpanded, activeTab, targetLyricsDuration]);

  const ytHostClass = youtubeMode
    ? isExpanded && showVideoInFullscreen
      ? "fixed z-[60] top-24 left-4 right-4 lg:left-[max(2rem,calc(50%-34rem))] lg:right-[51%] aspect-video max-h-[380px] rounded-2xl overflow-hidden border border-[#ff6b2b]/40 shadow-2xl bg-black [&>iframe]:w-full [&>iframe]:h-full"
      : "fixed z-40 bottom-24 right-4 w-[260px] h-[200px] rounded-xl overflow-hidden border border-[#ff6b2b]/40 shadow-2xl bg-black [&>iframe]:w-full [&>iframe]:h-full"
    : "hidden";

  const authGateModal = authGateOpen ? (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl p-7 max-w-md w-full space-y-5 neon-glow relative">
        <button
          type="button"
          onClick={() => setAuthGateOpen(false)}
          className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 text-zinc-300 hover:text-white"
          aria-label="Close sign in prompt"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-2 text-center">
          <h3 className="text-2xl font-extrabold text-white">
            Sign in to Keep Listening
          </h3>
          <p className="text-xs text-zinc-400">
            Create a free account or sign in to stream unlimited full-length songs, save favorites,
            and host live Party Rooms.
          </p>
        </div>

        {oauthModalError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 text-center">
            {oauthModalError}
          </div>
        )}

        {pendingProvider ? (
          <div className="rounded-2xl bg-white/[0.04] border border-white/15 p-5 text-center space-y-3.5">
            <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center mx-auto">
              <OAuthBrandLogo id={pendingProvider.id} className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">
                Waiting for {pendingProvider.label} sign-in...
              </p>
              <p className="text-xs text-zinc-400">
                Choose your account in the {pendingProvider.label} window, or go back anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={cancelOAuth}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          </div>
        ) : (
          activeSocials.length > 0 && (
            <div className="space-y-2.5 pt-1">
              {activeSocials.length <= 3 ? (
                activeSocials.map((p) => (
                  <OAuthBrandButton
                    key={p.id}
                    provider={p}
                    variant="full"
                    onSelectProvider={(prov) => {
                      setOauthModalError(null);
                      startOAuth(prov);
                    }}
                  />
                ))
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {activeSocials.map((p) => (
                    <OAuthBrandButton
                      key={p.id}
                      provider={p}
                      variant="compact"
                      onSelectProvider={(prov) => {
                        setOauthModalError(null);
                        startOAuth(prov);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        )}

        <Link
          href="/auth"
          onClick={() => setAuthGateOpen(false)}
          className="w-full py-3 rounded-full bg-[#1ED760] hover:bg-[#1fdf64] text-sm font-extrabold text-black flex items-center justify-center transition"
        >
          Sign In / Create Account
        </Link>
      </div>
    </div>
  ) : null;

  if (!currentTrack) {
    return (
      <>
        <div ref={registerYtContainer} className={ytHostClass} aria-hidden="true" />
        {authGateModal}
      </>
    );
  }

  const favorited = isSongFavorited(currentTrack.id);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <>
      {/* Persistent YouTube IFrame Player Host (never unmounted between Mini & Fullscreen) */}
      <div ref={registerYtContainer} className={ytHostClass} />
      {authGateModal}

      {/* Full-Screen Expanded Player Modal */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 bg-[#06060b]/95 backdrop-blur-2xl flex flex-col overflow-y-auto"
          >
            {/* Dynamic Album-Art Living Aura backdrop */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden transition-colors duration-700">
              <div
                className="absolute -top-40 left-1/4 h-[28rem] w-[28rem] rounded-full blur-[150px] transition-colors duration-700"
                style={{ backgroundColor: aura.primary }}
              />
              <div
                className="absolute bottom-0 right-1/4 h-[26rem] w-[26rem] rounded-full blur-[150px] transition-colors duration-700"
                style={{ backgroundColor: aura.secondary }}
              />
            </div>

            <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 flex-1 flex flex-col">
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <button
                  onClick={() => setExpanded(false)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-white/5 hover:bg-white/10 text-sm text-zinc-200 transition"
                >
                  <ChevronDown className="w-4 h-4" />
                  Minimize
                </button>

                <div className="flex items-center gap-1 rounded-full bg-white/5 p-1">
                  {(["artwork", "lyrics", "sound", "queue"] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize transition ${
                        activeTab === tab
                          ? "bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-black"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {tab === "queue"
                        ? `Queue (${queue.length})`
                        : tab === "sound"
                        ? "Sound Lab"
                        : tab}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {youtubeMode ? (
                    <button
                      onClick={() => setShowVideoInFullscreen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                        showVideoInFullscreen
                          ? "bg-purple-600/25 border-purple-400 text-purple-200"
                          : "bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10"
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      {showVideoInFullscreen ? "Show Artwork" : "Show Video"}
                    </button>
                  ) : (
                    <button
                      onClick={() => void toggleYouTubeMode()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10 transition"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Full Track (YT)
                    </button>
                  )}
                  <a
                    href={`https://music.youtube.com/search?q=${encodeURIComponent(`${currentTrack.title} ${currentTrack.artistName}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    YT Music
                  </a>
                  <a
                    href={currentTrack.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Source
                  </a>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                {/* Left Artwork / Optional Video */}
                <div className="lg:col-span-6 flex flex-col items-center">
                  {youtubeMode && showVideoInFullscreen ? (
                    <div className="w-full aspect-video max-h-[380px] rounded-2xl border border-white/10 bg-black/40 flex items-center justify-center text-xs text-zinc-500">
                      Loading Video...
                    </div>
                  ) : (
                    <motion.div
                      animate={{ scale: isPlaying ? 1 : 0.96 }}
                      transition={{ duration: 0.4 }}
                      className="relative w-72 h-72 sm:w-96 sm:h-96 rounded-full overflow-hidden shadow-2xl neon-glow border-4 border-[#ff6b2b]/40 p-2 bg-[#14110f]"
                    >
                      {currentTrack.artworkUrl ? (
                        <img
                          src={currentTrack.artworkUrl}
                          alt={currentTrack.title}
                          className={`w-full h-full rounded-full object-cover ${
                            isPlaying ? "motion-safe:animate-[spin_18s_linear_infinite]" : ""
                          }`}
                        />
                      ) : (
                        <div className="w-full h-full rounded-full bg-gradient-to-br from-[#ff6b2b] to-amber-600" />
                      )}
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-[#0b0908] border-2 border-[#ff6b2b]/60" />
                      </div>
                    </motion.div>
                  )}

                  <div className="w-full max-w-md mt-6">
                    <AudioVisualizer isPlaying={isPlaying} bars={40} height={48} />
                  </div>
                </div>

                {/* Right Info / Lyrics / Queue */}
                <div className="lg:col-span-6 flex flex-col h-full justify-center">
                  {activeTab === "artwork" && (
                    <div className="space-y-6">
                      <div>
                        <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-purple-400 font-semibold mb-2">
                          <span>{currentTrack.decade}</span>
                          <span>•</span>
                          <span>{currentTrack.language}</span>
                          <span>•</span>
                          <span>{currentTrack.genre}</span>
                        </div>
                        <h2 className="text-3xl sm:text-4xl font-bold text-white leading-tight">
                          {currentTrack.title}
                        </h2>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-zinc-300 text-lg">
                          <Link
                            href={`/artist/${encodeURIComponent(currentTrack.artistId)}`}
                            onClick={() => setExpanded(false)}
                            className="hover:text-[#ff6b2b] transition font-medium"
                          >
                            {formatDisplayArtists(currentTrack.artistName)}
                          </Link>
                          <span className="text-zinc-600">—</span>
                          <Link
                            href={`/album/${encodeURIComponent(currentTrack.albumId)}`}
                            onClick={() => setExpanded(false)}
                            className="text-zinc-400 hover:text-white transition text-base"
                          >
                            {currentTrack.albumTitle} ({currentTrack.releaseYear})
                          </Link>
                        </div>
                      </div>

                      {playbackNotice && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-3">
                          <span>{playbackNotice}</span>
                          {quotaExceeded && (
                            <button
                              type="button"
                              onClick={() => void retryFullTrack()}
                              className="px-3 py-1 rounded-full bg-[#ff6b2b] text-black font-bold text-[11px] shrink-0"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      )}

                      {/* Progress & Controls */}
                      <div className="space-y-3">
                        <input
                          type="range"
                          min={0}
                          max={duration || 30}
                          step={0.1}
                          value={currentTime}
                          onChange={(e) => seekTo(Number(e.target.value))}
                          className="w-full accent-[#ff6b2b] cursor-pointer"
                          aria-label="Seek audio position"
                        />
                        <div className="flex justify-between text-xs text-zinc-400 font-mono">
                          <span>{formatTime(currentTime)}</span>
                          <span>
                            {formatTime(duration)} (
                            {youtubeMode
                              ? "Full Track (YouTube)"
                              : currentTrack.isFullTrack
                              ? "Full Track"
                              : currentTrack.previewUrl
                              ? "30s Licensed Preview"
                              : "Metadata"}
                            )
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <button
                          onClick={toggleShuffle}
                          className={`p-2.5 rounded-full transition ${
                            shuffle ? "text-purple-400 bg-purple-500/15" : "text-zinc-400 hover:text-white"
                          }`}
                          aria-label="Shuffle"
                        >
                          <Shuffle className="w-5 h-5" />
                        </button>

                        <div className="flex items-center gap-4">
                          <button
                            onClick={prevTrack}
                            className="p-3 rounded-full bg-white/5 hover:bg-white/15 text-white transition"
                            aria-label="Previous track"
                          >
                            <SkipBack className="w-6 h-6" />
                          </button>
                          <button
                            onClick={togglePlay}
                            className="p-5 rounded-full bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-black shadow-lg shadow-orange-600/30 hover:scale-105 transition"
                            aria-label={isPlaying ? "Pause" : "Play"}
                          >
                            {isPlaying ? (
                              <Pause className="w-7 h-7 fill-current" />
                            ) : (
                              <Play className="w-7 h-7 fill-current ml-0.5" />
                            )}
                          </button>
                          <button
                            onClick={nextTrack}
                            className="p-3 rounded-full bg-white/5 hover:bg-white/15 text-white transition"
                            aria-label="Next track"
                          >
                            <SkipForward className="w-6 h-6" />
                          </button>
                        </div>

                        <button
                          onClick={cycleRepeat}
                          className={`p-2.5 rounded-full transition ${
                            repeat !== "off"
                              ? "text-pink-400 bg-pink-500/15"
                              : "text-zinc-400 hover:text-white"
                          }`}
                          aria-label="Cycle repeat mode"
                        >
                          {repeat === "one" ? (
                            <Repeat1 className="w-5 h-5" />
                          ) : (
                            <Repeat className="w-5 h-5" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
                        <button
                          onClick={() => void toggleFavoriteSong(currentTrack)}
                          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm transition ${
                            favorited
                              ? "bg-pink-500/20 text-pink-300 border border-pink-500/40"
                              : "bg-white/5 text-zinc-300 hover:bg-white/10"
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${favorited ? "fill-current" : ""}`} />
                          {favorited ? "Saved to Favorites" : "Favorite"}
                        </button>

                        <div className="flex items-center gap-2 w-40">
                          <button onClick={toggleMute} className="text-zinc-400 hover:text-white">
                            {isMuted || volume === 0 ? (
                              <VolumeX className="w-4 h-4" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={isMuted ? 0 : volume}
                            onChange={(e) => setVolume(Number(e.target.value))}
                            className="w-full accent-purple-500"
                            aria-label="Volume"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === "lyrics" && (
                    <div className="glass-panel rounded-2xl p-6 max-h-[460px] overflow-y-auto">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-purple-300">
                          <Mic2 className="w-4 h-4" />
                          Lyrics
                        </div>
                        {lyrics.source && (
                          <span className="text-xs text-zinc-500">Source: {lyrics.source}</span>
                        )}
                      </div>
                      {lyrics.loading ? (
                        <p className="text-sm text-zinc-400 animate-pulse">
                          Fetching duration-matched lyrics...
                        </p>
                      ) : syncedLines.length > 0 ? (
                        <div className="space-y-3">
                          {/* Preview vs Full Audio notice */}
                          {!youtubeMode && !currentTrack.isFullTrack && duration <= 35 && (
                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
                              <span>
                                30s preview snippet playing — full lyrics start from 0:00 of the full track.
                              </span>
                              <button
                                type="button"
                                onClick={() => void toggleYouTubeMode()}
                                className="px-2.5 py-1 rounded-full bg-amber-400 text-black font-bold hover:opacity-90"
                              >
                                Play Full Song
                              </button>
                            </div>
                          )}

                          {/* Live Sync Controls + Script Switcher + Version Switcher */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                            <span className="text-[11px] text-purple-300">
                              Synced Karaoke — tap any line to seek
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {syncedLines.some((l) => hasNonLatinScript(l.text)) && (
                                <select
                                  aria-label="Lyrics script mode"
                                  value={lyricScriptMode}
                                  onChange={(e) =>
                                    setLyricScriptMode(
                                      e.target.value as "original" | "romanized" | "both"
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg bg-[#1ED760]/15 border border-[#1ED760]/40 text-[11px] text-[#1ED760] font-semibold focus:outline-none"
                                >
                                  <option value="both" className="bg-zinc-900 text-white">
                                    Original + Romanized
                                  </option>
                                  <option value="romanized" className="bg-zinc-900 text-white">
                                    Romanized (Sing-Along)
                                  </option>
                                  <option value="original" className="bg-zinc-900 text-white">
                                    Original Script Only
                                  </option>
                                </select>
                              )}
                              {lyrics.syncedVariants && lyrics.syncedVariants.length > 1 && (
                                <select
                                  aria-label="Lyric timing version"
                                  value={lyrics.synced || ""}
                                  onChange={(e) =>
                                    setLyrics((prev) => ({ ...prev, synced: e.target.value }))
                                  }
                                  className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] text-zinc-200 focus:outline-none"
                                >
                                  {lyrics.syncedVariants.map((v, idx) => (
                                    <option key={v.id} value={v.syncedLyrics} className="bg-zinc-900">
                                      Timing #{idx + 1} ({Math.floor(v.durationSec / 60)}:
                                      {v.durationSec % 60 < 10 ? "0" : ""}
                                      {v.durationSec % 60})
                                    </option>
                                  ))}
                                </select>
                              )}
                              <div className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => adjustLyricOffset(-0.5)}
                                  className="px-1.5 py-0.5 text-zinc-300 hover:text-white font-semibold"
                                  title="Show lyrics 0.5s earlier"
                                >
                                  -0.5s
                                </button>
                                <span className="text-zinc-400 font-mono px-1">
                                  {lyricOffsetSec > 0 ? `+${lyricOffsetSec}s` : `${lyricOffsetSec}s`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustLyricOffset(0.5)}
                                  className="px-1.5 py-0.5 text-zinc-300 hover:text-white font-semibold"
                                  title="Delay lyrics 0.5s later"
                                >
                                  +0.5s
                                </button>
                                {lyricOffsetSec !== 0 && (
                                  <button
                                    type="button"
                                    onClick={() => adjustLyricOffset("reset")}
                                    className="px-1 text-purple-300 hover:text-white"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            {syncedLines.map((line, i) => {
                              const active = i === activeLyricIndex;
                              const isIndicOrAsian = hasNonLatinScript(line.text);
                              const roman = isIndicOrAsian ? transliterateToRoman(line.text) : "";
                              return (
                                <button
                                  key={`${line.time}-${i}`}
                                  ref={active ? activeLyricRef : null}
                                  type="button"
                                  onClick={() => seekTo(Math.max(0, line.time + lyricOffsetSec))}
                                  className={`block w-full text-left px-2.5 py-1.5 rounded-lg transition text-sm sm:text-base ${
                                    active
                                      ? "text-white font-bold bg-purple-600/25 scale-[1.01]"
                                      : i < activeLyricIndex
                                      ? "text-zinc-500 hover:text-zinc-300"
                                      : "text-zinc-300 hover:text-white"
                                  }`}
                                >
                                  {lyricScriptMode === "romanized" && roman ? (
                                    <span>{roman}</span>
                                  ) : (
                                    <>
                                      <span>{line.text}</span>
                                      {lyricScriptMode === "both" && roman && (
                                        <span className="block text-xs text-purple-300/80 font-normal mt-0.5">
                                          {roman}
                                        </span>
                                      )}
                                    </>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : lyrics.plain ? (
                        <div className="space-y-3">
                          {hasNonLatinScript(lyrics.plain) && (
                            <div className="flex justify-end">
                              <select
                                aria-label="Lyrics script mode"
                                value={lyricScriptMode}
                                onChange={(e) =>
                                  setLyricScriptMode(
                                    e.target.value as "original" | "romanized" | "both"
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-[#1ED760]/15 border border-[#1ED760]/40 text-[11px] text-[#1ED760] font-semibold focus:outline-none"
                              >
                                <option value="both" className="bg-zinc-900 text-white">
                                  Original + Romanized
                                </option>
                                <option value="romanized" className="bg-zinc-900 text-white">
                                  Romanized (Sing-Along)
                                </option>
                                <option value="original" className="bg-zinc-900 text-white">
                                  Original Script Only
                                </option>
                              </select>
                            </div>
                          )}
                          <pre className="whitespace-pre-wrap font-sans text-sm sm:text-base leading-relaxed text-zinc-200">
                            {lyricScriptMode === "romanized"
                              ? lyrics.plain
                                  .split("\n")
                                  .map((line) =>
                                    hasNonLatinScript(line) ? transliterateToRoman(line) : line
                                  )
                                  .join("\n")
                              : lyrics.plain}
                          </pre>
                        </div>
                      ) : (
                        <p className="text-sm text-zinc-400">
                          Lyrics are not currently available for this track via LRCLIB.
                        </p>
                      )}
                    </div>
                  )}

                  {activeTab === "sound" && (
                    <div className="glass-panel rounded-2xl p-6 space-y-5 max-h-[460px] overflow-y-auto">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <Sliders className="w-4 h-4 text-[#1ED760]" />
                          Sound Lab &amp; Ambient Mixer
                        </div>
                        {currentTrack.isFullTrack &&
                          currentTrack.previewUrl &&
                          currentTrack.provider !== "local" && (
                            <button
                              type="button"
                              disabled={savingOffline || offlineSaved}
                              onClick={async () => {
                                setSavingOffline(true);
                                try {
                                  await saveStreamTrackOffline(currentTrack);
                                  setOfflineSaved(true);
                                } finally {
                                  setSavingOffline(false);
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition ${
                                offlineSaved
                                  ? "bg-[#1ED760]/20 text-[#1ED760] border border-[#1ED760]/40"
                                  : "bg-white/10 hover:bg-white/15 text-white border border-white/15"
                              }`}
                            >
                              <Download className="w-3.5 h-3.5" />
                              {offlineSaved
                                ? "Saved Offline"
                                : savingOffline
                                ? "Downloading..."
                                : "Save Offline"}
                            </button>
                          )}
                      </div>

                      {/* Audio Speed / Mood Presets */}
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-purple-400" /> Playback Mood Preset
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {SOUND_LAB_PRESETS.map((p) => {
                            const active = soundLab.preset === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => applySoundLabPreset(p.id)}
                                className={`p-3 rounded-xl border text-left transition ${
                                  active
                                    ? "bg-purple-600/25 border-purple-400 text-white"
                                    : "bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/10"
                                }`}
                              >
                                <p className="text-xs font-bold">{p.label}</p>
                                <p className="text-[10px] text-zinc-400 mt-0.5">{p.desc}</p>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Playback Speed Slider */}
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">
                            Playback Tempo ({soundLab.playbackRate.toFixed(2)}x)
                          </span>
                          <label className="inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={soundLab.preservesPitch}
                              onChange={(e) =>
                                updateSoundLab({ preservesPitch: e.target.checked })
                              }
                              className="accent-[#1ED760]"
                            />
                            Preserve Pitch
                          </label>
                        </div>
                        <input
                          type="range"
                          min={0.75}
                          max={1.25}
                          step={0.02}
                          value={soundLab.playbackRate}
                          onChange={(e) =>
                            updateSoundLab({ playbackRate: parseFloat(e.target.value) })
                          }
                          className="w-full accent-[#ff6b2b] cursor-pointer"
                        />
                      </div>

                      {/* Ambient Overlay Mixer (Works over YouTube & HTML5 Audio!) */}
                      <div className="space-y-3 pt-2 border-t border-white/10">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                            <CloudRain className="w-3.5 h-3.5 text-[#1ED760]" />
                            Ambient Layer Mixer (Works with Any Song)
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            {Math.round(soundLab.ambientVolume * 100)}%
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              { id: "off", label: "Off" },
                              { id: "rain", label: "Monsoon Rain" },
                              { id: "vinyl", label: "Vinyl Crackle" },
                              { id: "cafe", label: "Late-Night Cafe" },
                              { id: "ocean", label: "Ocean Waves" },
                            ] as Array<{ id: AmbientScene; label: string }>
                          ).map((scene) => {
                            const active = soundLab.ambientScene === scene.id;
                            return (
                              <button
                                key={scene.id}
                                type="button"
                                onClick={() => updateSoundLab({ ambientScene: scene.id })}
                                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                                  active
                                    ? "bg-[#1ED760]/20 border-[#1ED760] text-[#1ED760]"
                                    : "bg-white/5 border-white/10 text-zinc-300 hover:text-white"
                                }`}
                              >
                                {scene.label}
                              </button>
                            );
                          })}
                        </div>
                        {soundLab.ambientScene !== "off" && (
                          <input
                            type="range"
                            min={0.05}
                            max={0.65}
                            step={0.02}
                            value={soundLab.ambientVolume}
                            onChange={(e) =>
                              updateSoundLab({ ambientVolume: parseFloat(e.target.value) })
                            }
                            className="w-full accent-[#1ED760] cursor-pointer"
                            aria-label="Ambient volume"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {activeTab === "queue" && (
                    <div className="glass-panel rounded-2xl p-4 max-h-[460px] overflow-y-auto space-y-2">
                      <div className="flex items-center justify-between px-2 pb-2 border-b border-white/10">
                        <span className="text-sm font-semibold text-white">Up Next</span>
                        <button
                          onClick={clearQueue}
                          className="text-xs text-zinc-400 hover:text-rose-400 transition"
                        >
                          Clear Queue
                        </button>
                      </div>
                      {queue.map((t, idx) => (
                        <div
                          key={`${t.id}-${idx}`}
                          className={`flex items-center justify-between gap-3 p-2 rounded-xl transition ${
                            idx === currentIndex
                              ? "bg-purple-600/20 border border-purple-500/40"
                              : "hover:bg-white/5"
                          }`}
                        >
                          <button
                            onClick={() => playTrack(t, queue)}
                            className="flex items-center gap-3 text-left min-w-0 flex-1"
                          >
                            <img
                              src={t.artworkUrl || "/icon.svg"}
                              alt={t.title}
                              className="w-10 h-10 rounded-lg object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">{t.title}</p>
                              <p className="text-xs text-zinc-400 truncate">{t.artistName}</p>
                            </div>
                          </button>
                          <button
                            onClick={() => removeFromQueue(idx)}
                            className="p-1.5 text-zinc-500 hover:text-rose-400"
                            aria-label="Remove from queue"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Side Queue Drawer */}
      <AnimatePresence>
        {isQueueOpen && !isExpanded && (
          <motion.div
            initial={{ opacity: 0, x: 320 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 320 }}
            className="fixed right-4 bottom-24 z-40 w-80 sm:w-96 max-h-[65vh] glass-panel rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ListMusic className="w-4 h-4 text-purple-400" />
                Play Queue ({queue.length})
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={clearQueue}
                  className="text-xs text-zinc-400 hover:text-rose-400"
                >
                  Clear
                </button>
                <button
                  onClick={() => setQueueOpen(false)}
                  className="p-1 text-zinc-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto p-2 space-y-1">
              {queue.map((t, idx) => (
                <div
                  key={`${t.id}-${idx}`}
                  className={`flex items-center gap-2.5 p-2 rounded-xl ${
                    idx === currentIndex ? "bg-purple-600/20" : "hover:bg-white/5"
                  }`}
                >
                  <button
                    onClick={() => playTrack(t, queue)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                  >
                    <img
                      src={t.artworkUrl || "/icon.svg"}
                      alt={t.title}
                      className="w-9 h-9 rounded-md object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{t.title}</p>
                      <p className="text-[11px] text-zinc-400 truncate">{t.artistName}</p>
                    </div>
                  </button>
                  <button
                    onClick={() => removeFromQueue(idx)}
                    className="p-1 text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Status Toast */}
      {playbackNotice && !isExpanded && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full glass-panel border border-purple-500/40 text-xs font-medium text-purple-100 shadow-xl">
          {playbackNotice}
        </div>
      )}

      {/* Persistent Bottom Mini-Player */}
      <div
        className="fixed bottom-0 inset-x-0 z-40 bg-[#0b0b14]/90 backdrop-blur-xl border-t border-white/10 transition-colors duration-700"
        style={{ boxShadow: `0 -10px 35px -12px ${aura.primary}` }}
      >
        {/* Top thin progress bar */}
        <div className="h-1 w-full bg-white/10">
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${progressPct}%`,
              background: "linear-gradient(90deg, #ff6b2b, #f59e0b)",
            }}
          />
        </div>

        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-18 sm:h-20 flex items-center justify-between gap-3">
          {/* Track info */}
          <div className="flex items-center gap-3 min-w-0 flex-1 sm:flex-initial sm:w-72">
            <button
              onClick={() => setExpanded(true)}
              className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-white/10 group"
              aria-label="Open full-screen player"
            >
              <img
                src={currentTrack.artworkUrl || "/icon.svg"}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
              <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                <Maximize2 className="w-4 h-4 text-white" />
              </span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  onClick={() => setExpanded(true)}
                  className="block text-sm font-semibold text-white truncate hover:text-[#ff6b2b] text-left max-w-full"
                >
                  {currentTrack.title}
                </button>
                {(() => {
                  const isFullBarTrack =
                    !isPreviewFallback &&
                    (youtubeMode ||
                      spotifyConnected ||
                      Boolean(
                        currentTrack.playbackType === "youtube_full" ||
                          currentTrack.playbackType === "audius_full" ||
                          currentTrack.isFullTrack ||
                          currentTrack.youtubeVideoId
                      )) &&
                    !(duration > 0 && duration <= 35 && !youtubeMode && !spotifyConnected);
                  return !isFullBarTrack ? (
                    <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-700/60 border border-zinc-500/40 text-[9px] font-bold uppercase tracking-wider text-zinc-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                      30s preview
                    </span>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Full track
                    </span>
                  );
                })()}
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <Link
                  href={`/artist/${encodeURIComponent(currentTrack.artistId)}`}
                  className="block text-xs text-zinc-400 truncate hover:text-white"
                >
                  {formatDisplayArtists(currentTrack.artistName)}
                </Link>
                {currentTime > 0 && (
                  <span className="md:hidden text-[10px] font-mono text-amber-300/90 shrink-0">
                    · {formatTime(currentTime)}/{formatTime(duration)}
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={() => void toggleFavoriteSong(currentTrack)}
              className={`hidden sm:inline-flex p-1.5 rounded-full transition ${
                favorited ? "text-pink-400" : "text-zinc-500 hover:text-white"
              }`}
              aria-label="Favorite track"
            >
              <Heart className={`w-4 h-4 ${favorited ? "fill-current" : ""}`} />
            </button>
          </div>

          {/* Center Controls */}
          <div className="flex flex-col items-center gap-1.5 flex-1 max-w-md">
            <div className="flex items-center gap-3 sm:gap-4">
              <button
                onClick={toggleShuffle}
                className={`hidden sm:inline-flex p-1.5 rounded-full ${
                  shuffle ? "text-purple-400" : "text-zinc-400 hover:text-white"
                }`}
                aria-label="Shuffle"
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                onClick={prevTrack}
                className="p-1.5 text-zinc-300 hover:text-white"
                aria-label="Previous"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                onClick={togglePlay}
                className="w-10 h-10 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] text-black flex items-center justify-center hover:scale-105 transition shadow-md shadow-orange-600/30"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>
              <button
                onClick={nextTrack}
                className="p-1.5 text-zinc-300 hover:text-white"
                aria-label="Next"
              >
                <SkipForward className="w-5 h-5" />
              </button>
              <button
                onClick={cycleRepeat}
                className={`hidden sm:inline-flex p-1.5 rounded-full ${
                  repeat !== "off" ? "text-pink-400" : "text-zinc-400 hover:text-white"
                }`}
                aria-label="Repeat"
              >
                {repeat === "one" ? (
                  <Repeat1 className="w-4 h-4" />
                ) : (
                  <Repeat className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="hidden md:flex items-center gap-2 w-full">
              <span className="text-[11px] font-mono text-zinc-400 w-9 text-right">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 30}
                step={0.1}
                value={currentTime}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="w-full h-1 accent-[#ff6b2b] cursor-pointer"
                aria-label="Seek"
              />
              <span className="text-[11px] font-mono text-zinc-400 w-9">
                {formatTime(duration)}
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            <button
              onClick={() => {
                setActiveTab("sound");
                setExpanded(true);
              }}
              className={`p-2 rounded-full transition ${
                soundLab.ambientScene !== "off" || soundLab.preset !== "studio"
                  ? "bg-[#1ED760]/20 text-[#1ED760]"
                  : "text-zinc-400 hover:text-white"
              }`}
              aria-label="Open Sound Lab"
              title="Sound Lab & Ambient Mixer"
            >
              <Sliders className="w-4 h-4" />
            </button>
            <button
              onClick={() => setQueueOpen(!isQueueOpen)}
              className={`p-2 rounded-full transition ${
                isQueueOpen ? "bg-[#ff6b2b]/25 text-[#ff6b2b]" : "text-zinc-400 hover:text-white"
              }`}
              aria-label="Toggle queue drawer"
            >
              <ListMusic className="w-4 h-4" />
            </button>
            <div className="hidden lg:flex items-center gap-2 w-28">
              <button onClick={toggleMute} className="text-zinc-400 hover:text-white">
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-full h-1 accent-[#ff6b2b]"
                aria-label="Volume"
              />
            </div>
            <button
              onClick={() => setExpanded(true)}
              className="p-2 rounded-full text-zinc-400 hover:text-white"
              aria-label="Expand player"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
