"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Disc3,
  Flame,
  HelpCircle,
  Mic2,
  Pause,
  Play,
  QrCode,
  Sparkles,
  ThumbsUp,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { usePartyRealtime } from "@/lib/party/usePartyRealtime";
import { usePlayer } from "@/context/PlayerContext";
import { formatDisplayArtists } from "@/lib/music/metadataUtils";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import type { PartyReaction, PartySession } from "@/types/music";

export function HostTvClient({ code: rawCode }: { code: string }) {
  const code = rawCode.toUpperCase();
  const {
    playTrack,
    currentTrack,
    isPlaying,
    togglePlay,
    registerTrackEndedHandler,
    isPreviewFallback,
    youtubeAvailable,
    spotifyConnected,
    setCrossfadeSec,
  } = usePlayer();

  const [party, setParty] = useState<PartySession | null>(null);
  const [qrUrl, setQrUrl] = useState("");
  const [homeQrUrl, setHomeQrUrl] = useState("");
  const [reactions, setReactions] = useState<PartyReaction[]>([]);
  const [tvSpeakerActive, setTvSpeakerActive] = useState(false);
  const [dedicationPosterOpen, setDedicationPosterOpen] = useState(false);
  const [lastDedicationKey, setLastDedicationKey] = useState("");
  const [antakshariTimerSec, setAntakshariTimerSec] = useState(15);

  const fetchParty = useCallback(async () => {
    try {
      const res = await fetch(`/api/party/${code}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setParty(d.party);
        if (Array.isArray(d.party?.reactions)) {
          setReactions(d.party.reactions);
        }
      }
    } catch {
      // ignore
    }
  }, [code]);

  const { broadcastSync } = usePartyRealtime({
    code,
    sessionId: party?.id,
    onRefresh: () => void fetchParty(),
    onReactionBurst: (rx) => {
      setReactions((prev) => [...prev.slice(-10), rx]);
    },
  });

  useEffect(() => {
    const initial = setTimeout(() => void fetchParty(), 0);
    const timer = setInterval(() => void fetchParty(), 4500);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [fetchParty]);

  useEffect(() => {
    fetch(`/api/party/${code}/qr`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setQrUrl(d.dataUrl);
      })
      .catch(() => {});
    fetch("/api/party/START/qr")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setHomeQrUrl(d.dataUrl);
      })
      .catch(() => {});
  }, [code]);

  useEffect(() => {
    if (party?.crossfadeSec !== undefined) {
      setCrossfadeSec(party.crossfadeSec);
    }
  }, [party?.crossfadeSec, setCrossfadeSec]);

  // Show full-screen film-poster card whenever a new dedicated track starts
  const dedicationKey = party?.currentDedication
    ? `${party.currentDedication.fromName}:${party.currentDedication.trackTitle}:${party.currentDedication.message}`
    : "";

  useEffect(() => {
    if (!dedicationKey) {
      const clearTimer = setTimeout(() => setDedicationPosterOpen(false), 0);
      return () => clearTimeout(clearTimer);
    }
    if (dedicationKey !== lastDedicationKey) {
      const showTimer = setTimeout(() => {
        setLastDedicationKey(dedicationKey);
        setDedicationPosterOpen(true);
      }, 0);
      const hideTimer = setTimeout(() => setDedicationPosterOpen(false), 14_000);
      return () => {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
      };
    }
  }, [dedicationKey, lastDedicationKey]);

  // Antakshari 15s countdown on TV
  useEffect(() => {
    if (!party?.antakshariMode) return;
    const tick = () => {
      const started = party.antakshariTurnStartedAt
        ? new Date(party.antakshariTurnStartedAt).getTime()
        : Date.now();
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setAntakshariTimerSec(Math.max(0, 15 - elapsed));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [party?.antakshariMode, party?.antakshariTurnStartedAt]);

  // Auto-advance room queue when TV speaker is enabled
  const advanceRoomNext = useCallback(async () => {
    const hostToken = localStorage.getItem(`vibeflow_host_token_${code}`) || undefined;
    const res = await fetch(`/api/party/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "next", hostToken }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.party) {
        setParty(data.party);
        broadcastSync();
      }
    }
  }, [broadcastSync, code]);

  useEffect(() => {
    if (!tvSpeakerActive) {
      registerTrackEndedHandler(null);
      return;
    }
    registerTrackEndedHandler(() => {
      void advanceRoomNext();
    });
    return () => registerTrackEndedHandler(null);
  }, [advanceRoomNext, registerTrackEndedHandler, tvSpeakerActive]);

  useEffect(() => {
    if (!tvSpeakerActive || !party?.currentTrack) return;
    if (currentTrack?.id !== party.currentTrack.id) {
      const startSec =
        party.playbackMode === "hook_drop" ? party.currentTrack.hookStartSec : 0;
      playTrack(
        party.currentTrack,
        [party.currentTrack, ...party.queue.map((q) => q.track)],
        `party:${party.code}`,
        startSec
      );
    }
  }, [
    currentTrack?.id,
    party?.code,
    party?.currentTrack,
    party?.playbackMode,
    party?.queue,
    playTrack,
    tvSpeakerActive,
  ]);

  const unifiedLeaderboard = useMemo(() => {
    if (!party) return [];
    const totals = new Map<string, number>();
    for (const [name, pts] of Object.entries(party.antakshariScores || {})) {
      totals.set(name, (totals.get(name) || 0) + pts);
    }
    for (const [name, pts] of Object.entries(party.guessEra?.scores || {})) {
      totals.set(name, (totals.get(name) || 0) + pts);
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [party]);

  if (!party) {
    return (
      <div className="min-h-screen bg-[#0b0908] text-zinc-300 flex items-center justify-center">
        Loading Host TV Display for Room {code}...
      </div>
    );
  }

  const totalQueueVotes = party.queue.reduce((acc, q) => acc + Math.max(0, q.votesCount), 0);
  const glowIntensity = Math.min(0.48, 0.14 + totalQueueVotes * 0.015 + reactions.length * 0.02);
  const currentIsFull = Boolean(party.currentTrack?.isFullTrack || youtubeAvailable || spotifyConnected);

  return (
    <div className="min-h-screen bg-[#0b0908] text-white p-5 sm:p-6 lg:p-10 relative overflow-hidden">
      {/* Reactive Beat & Vote-Count Linked Marquee Glow */}
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute -top-32 left-1/4 w-[34rem] h-[34rem] rounded-full blur-[160px] transition-all duration-700"
          style={{
            backgroundColor: `rgba(255, 107, 43, ${
              party.isPlaying || isPlaying ? Math.max(0.24, glowIntensity) : 0.14
            })`,
            transform: party.isPlaying || isPlaying ? "scale(1.06)" : "scale(1)",
          }}
        />
        <div className="absolute bottom-0 right-1/4 w-[28rem] h-[28rem] rounded-full bg-amber-500/15 blur-[150px]" />
      </div>

      {/* Full-Screen Film-Poster Dedication Overlay */}
      {dedicationPosterOpen && party.currentDedication && (
        <div
          role="dialog"
          aria-label="Live Song Dedication Poster"
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-6"
          onClick={() => setDedicationPosterOpen(false)}
        >
          <div
            className="ticket-stub rounded-[2rem] max-w-2xl w-full p-8 sm:p-12 text-center space-y-6 marquee-glow relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDedicationPosterOpen(false)}
              aria-label="Close dedication card"
              className="absolute top-5 right-5 p-2 rounded-full bg-white/10 hover:bg-white/20 text-zinc-200"
            >
              <X className="w-5 h-5" />
            </button>
            <p className="text-xs font-black uppercase tracking-[0.28em] text-[#ff6b2b] flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4" />
              CINEMA DEDICATION POSTER
            </p>
            {party.currentTrack?.artworkUrl && (
              <img
                src={party.currentTrack.artworkUrl}
                alt={party.currentTrack.title}
                className="w-40 h-40 mx-auto rounded-2xl object-cover border-2 border-[#ff6b2b] shadow-2xl"
              />
            )}
            <blockquote className="text-3xl sm:text-5xl font-black text-white leading-tight font-display">
              &ldquo;{party.currentDedication.message}&rdquo;
            </blockquote>
            <div className="space-y-1">
              <p className="text-sm font-black uppercase tracking-widest text-amber-300">
                Dedicated by {party.currentDedication.fromName}
              </p>
              <p className="text-xs text-zinc-400">
                Now Spinning: {party.currentDedication.trackTitle}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="relative z-10 max-w-7xl mx-auto space-y-6">
        {/* Top TV Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/party/${code}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Host Controls
            </Link>
            <span className="px-3.5 py-1.5 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b] text-xs font-black tracking-widest text-amber-200 uppercase">
              HOST TV MODE • ROOM {party.code}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!tvSpeakerActive && party.currentTrack) {
                  setTvSpeakerActive(true);
                  const startSec =
                    party.playbackMode === "hook_drop" ? party.currentTrack.hookStartSec : 0;
                  playTrack(
                    party.currentTrack,
                    [party.currentTrack, ...party.queue.map((q) => q.track)],
                    `party:${party.code}`,
                    startSec
                  );
                } else if (tvSpeakerActive && currentTrack?.id === party.currentTrack?.id) {
                  togglePlay();
                } else {
                  setTvSpeakerActive((v) => !v);
                }
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-black transition ${
                tvSpeakerActive
                  ? "bg-[#ff6b2b] text-black shadow-lg shadow-orange-600/30"
                  : "bg-white/10 hover:bg-white/20 text-white border border-amber-500/30"
              }`}
            >
              {tvSpeakerActive && isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : tvSpeakerActive ? (
                <Play className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#ff6b2b]" />
              )}
              {tvSpeakerActive
                ? isPlaying
                  ? "TV Speaker Playing"
                  : "TV Speaker Paused"
                : "Enable TV Audio"}
            </button>
          </div>

          <div className="flex items-center gap-4 text-sm text-zinc-300">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <Users className="w-4 h-4 text-[#ff6b2b]" />
              {party.participants.length} guests connected
            </span>
            <span className="text-amber-300 font-bold">{party.title}</span>
          </div>
        </div>

        {/* Compact Dedication Ribbon (click to expand full-screen poster) */}
        {party.currentDedication && !dedicationPosterOpen && (
          <button
            type="button"
            onClick={() => setDedicationPosterOpen(true)}
            className="w-full text-left ticket-stub rounded-3xl p-4 sm:p-5 marquee-glow flex flex-wrap items-center justify-between gap-3 hover:border-[#ff6b2b] transition"
          >
            <div className="space-y-0.5">
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#ff6b2b] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                DEDICATION FROM {party.currentDedication.fromName.toUpperCase()}
              </p>
              <p className="text-lg sm:text-xl font-black text-white">
                &ldquo;{party.currentDedication.message}&rdquo;
              </p>
            </div>
            <span className="text-xs font-bold text-amber-300">Tap for Poster View</span>
          </button>
        )}

        {/* Guess the Era Live TV Banner */}
        {party.guessEra && party.guessEra.status !== "idle" && (
          <div className="ticket-stub rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 border-amber-400/50">
            <div className="space-y-1">
              <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b] flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4" />
                GUESS THE ERA QUIZ
              </span>
              <p className="text-lg font-black text-white">{party.guessEra.questionTitle}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {party.guessEra.options.map((opt) => (
                <span
                  key={opt}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-black ${
                    party.guessEra?.status === "revealed" && opt === party.guessEra.correctDecade
                      ? "bg-emerald-500 text-black"
                      : "bg-white/10 text-zinc-200"
                  }`}
                >
                  {opt}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Main Split: Big Vinyl Deck + QR vs Upcoming Fair Queue & Leaderboards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 ticket-stub rounded-3xl p-6 sm:p-8 space-y-6">
            {party.currentTrack ? (
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative shrink-0">
                  <img
                    src={party.currentTrack.artworkUrl || "/icon.svg"}
                    alt={`${party.currentTrack.title} album art`}
                    className={`w-48 h-48 sm:w-56 sm:h-56 rounded-full object-cover border-4 border-[#ff6b2b]/60 shadow-2xl ${
                      party.isPlaying || isPlaying
                        ? "motion-safe:animate-[spin_14s_linear_infinite]"
                        : ""
                    }`}
                  />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-10 h-10 rounded-full bg-[#0b0908] border-2 border-amber-400" />
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left space-y-2">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b]">
                      NOW PLAYING • {party.hostMusicProvider || "youtube"}
                    </span>
                    {(isPreviewFallback || !currentIsFull) && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-black text-amber-200">
                        30s Preview Fallback
                      </span>
                    )}
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-black text-white leading-tight font-display">
                    {party.currentTrack.title}
                  </h1>
                  <p className="text-lg text-amber-200 font-semibold">
                    {formatDisplayArtists(party.currentTrack.artistName)}
                  </p>
                  <p className="text-sm text-zinc-400">
                    {party.currentTrack.albumTitle} • {party.currentTrack.releaseYear}
                  </p>
                  <div className="pt-3">
                    <AudioVisualizer
                      isPlaying={Boolean(party.isPlaying || isPlaying)}
                      bars={40}
                      height={52}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-zinc-400 space-y-2">
                <Disc3 className="w-12 h-12 mx-auto text-[#ff6b2b]" />
                <p>Waiting for the first song request...</p>
              </div>
            )}

            {/* Big Scan QR Strip */}
            <div className="pt-5 border-t border-amber-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-32 h-32 rounded-2xl bg-white p-2 shadow-xl shrink-0">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`Join Room ${code} QR`}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-full h-full text-black" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-amber-400">
                    SCAN TO JOIN /R/{party.code}
                  </p>
                  <p className="text-3xl font-black font-mono tracking-widest text-white mt-0.5">
                    {party.code}
                  </p>
                  <p className="text-xs text-zinc-300 mt-1">
                    No app install • Add songs &amp; vote from any phone
                  </p>
                </div>
              </div>

              {reactions.length > 0 && (
                <div className="flex flex-wrap gap-2 justify-end max-w-xs">
                  {reactions.slice(-6).map((r) => (
                    <span
                      key={r.id}
                      className="px-3 py-1.5 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b]/40 text-sm font-bold motion-safe:animate-bounce"
                    >
                      {r.emoji} {r.senderName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            {(party.antakshariMode || unifiedLeaderboard.length > 0) && (
              <div className="ticket-stub rounded-3xl p-5 space-y-3 border-amber-400/50">
                {party.antakshariMode && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Mic2 className="w-4 h-4 text-[#ff6b2b]" />
                      Antakshari Live • {antakshariTimerSec}s
                    </span>
                    <span className="px-3 py-1 rounded-full bg-[#ff6b2b] text-black text-sm font-black">
                      Next Letter: {party.antakshariLetter || "A"}
                    </span>
                  </div>
                )}
                {unifiedLeaderboard.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-amber-500/20">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Live Games Scoreboard
                    </p>
                    {unifiedLeaderboard.map(([guest, pts], idx) => (
                      <div key={guest} className="flex justify-between text-xs font-semibold">
                        <span className="text-zinc-200">
                          #{idx + 1} {guest}
                        </span>
                        <span className="text-amber-300 font-mono">{pts} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="glass-panel rounded-3xl p-6 space-y-3">
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-[#ff6b2b]" />
                Up Next ({party.queue.length})
              </h2>
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {party.queue.slice(0, 6).map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] border border-amber-500/15"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono font-bold text-amber-400 w-4">
                        {idx + 1}
                      </span>
                      <img
                        src={item.track.artworkUrl || "/icon.svg"}
                        alt={item.track.title}
                        className="w-11 h-11 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{item.track.title}</p>
                        <p className="text-xs text-zinc-400 truncate">
                          {formatDisplayArtists(item.track.artistName)} • by{" "}
                          <span className="text-amber-300">{item.addedByName}</span>
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ff6b2b]/20 text-amber-200 text-xs font-black shrink-0">
                      <ThumbsUp className="w-3 h-3" />
                      {item.votesCount}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="ticket-stub rounded-3xl p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-[#ff6b2b]">
                  Throwing a party next weekend?
                </p>
                <p className="text-sm font-bold text-white mt-0.5">
                  Start your own room with VibeFlow
                </p>
                <p className="text-xs text-zinc-400">Free in 10 seconds • No-Aux control</p>
              </div>
              {homeQrUrl && (
                <img
                  src={homeQrUrl}
                  alt="Start your own VibeFlow room QR"
                  className="w-16 h-16 rounded-xl bg-white p-1 shrink-0"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
