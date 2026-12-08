"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Globe2,
  Play,
  QrCode,
  Radio,
  Search,
  Sparkles,
  ThumbsUp,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import { TrackCard } from "@/components/player/TrackCard";
import { triggerFeedback } from "@/lib/audio/feedback";
import { LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import { formatDisplayArtists } from "@/lib/music/metadataUtils";
import { EraTimeMachine } from "@/components/era/EraTimeMachine";
import { MoodIcon } from "@/components/icons/MoodIcon";
import { trackGrowthEvent } from "@/lib/analytics/posthogClient";
import type { HomeSection } from "@/lib/music/catalog";
import type { Track } from "@/types/music";

const PRIMARY_MOOD_SLUGS = new Set([
  "house-party",
  "bollywood-night",
  "punjabi-night",
  "retro-night",
  "chill-evening",
  "workout-session",
]);

const PRIMARY_LANGUAGE_SLUGS = ["hindi", "punjabi", "marathi", "tamil", "telugu", "english"];

interface HomeClientProps {
  initialSections: HomeSection[];
}

function LazyHomeRow({
  children,
  skeletonCount = 6,
}: {
  children: React.ReactNode;
  skeletonCount?: number;
}) {
  const [visible, setVisible] = useState(false);
  const holderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = holderRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (visible) return <>{children}</>;

  return (
    <div ref={holderRef} className="space-y-4">
      <div className="h-6 w-52 rounded-lg bg-white/10 animate-pulse" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <div
            key={idx}
            className="w-44 sm:w-48 h-64 shrink-0 rounded-2xl bg-white/[0.04] border border-amber-500/10 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

export function HomeClient({ initialSections }: HomeClientProps) {
  const router = useRouter();
  const { isPlaying, playTrack, currentTrack } = usePlayer();
  const { user } = useAuth();
  const [sections] = useState<HomeSection[]>(initialSections);
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [startingRoom, setStartingRoom] = useState(false);
  const [roomError, setRoomError] = useState("");
  const [moreMoodsOpen, setMoreMoodsOpen] = useState(false);
  const [langSheetOpen, setLangSheetOpen] = useState(false);
  const [langQuery, setLangQuery] = useState("");
  const [qrUrl, setQrUrl] = useState<string>("");
  const [previewVotes, setPreviewVotes] = useState<Record<string, number>>({});
  const mountTimeRef = useRef<number>(0);

  useEffect(() => {
    mountTimeRef.current = Date.now();
    fetch("/api/party/START/qr")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setQrUrl(d.dataUrl);
      })
      .catch(() => {});
  }, []);

  const handleStartRoom = async () => {
    triggerFeedback("join");
    setStartingRoom(true);
    setRoomError("");
    const startMs = Date.now();
    try {
      const res = await fetch("/api/party", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: user ? `${user.fullName.split(" ")[0]}'s House Party` : "No-Aux House Party",
          mood: "house-party",
          atmospherePrompt: "High-energy Bollywood, Punjabi & Desi party favorites",
          playbackMode: "hook_drop",
          timeToFirstRoomMs: Math.max(400, startMs - mountTimeRef.current),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.party?.code) {
        throw new Error(data.error || "Could not create a room. Please try again.");
      }

      const elapsedMs = Math.max(400, startMs - mountTimeRef.current);
      if (data.hostToken) {
        localStorage.setItem(`vibeflow_host_token_${data.party.code}`, data.hostToken);
      }
      trackGrowthEvent("room_created", { source: "hero_cta" });
      trackGrowthEvent("time_to_first_room", { valueMs: elapsedMs });
      router.push(`/party/${data.party.code}`);
    } catch (error) {
      setRoomError(error instanceof Error ? error.message : "Could not create a room. Please try again.");
    } finally {
      setStartingRoom(false);
    }
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCodeInput.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (cleaned.length >= 4 && cleaned.length <= 6) {
      triggerFeedback("join");
      router.push(`/r/${cleaned}`);
    }
  };

  const heroSection = sections.find((s) => s.id === "hero-spotlight");
  const trendingSection = sections.find((s) => s.id === "trending");
  const regionalSection = sections.find((s) => s.id === "india-regional");

  const heroTrack = currentTrack || heroSection?.tracks[0] || trendingSection?.tracks[0];
  const heroQueuePreview = useMemo(() => {
    const base = heroSection?.tracks?.length ? heroSection.tracks : trendingSection?.tracks || [];
    return base.slice(0, 4);
  }, [heroSection, trendingSection]);

  const popularTracks = useMemo(() => {
    const heroId = heroTrack?.id;
    return (trendingSection?.tracks || []).filter((t) => t.id !== heroId).slice(0, 8);
  }, [heroTrack?.id, trendingSection]);

  const primaryMoods = PARTY_MOODS.filter((m) => PRIMARY_MOOD_SLUGS.has(m.slug));
  const occasionMoods = PARTY_MOODS.filter((m) => !PRIMARY_MOOD_SLUGS.has(m.slug));
  const primaryLanguages = PRIMARY_LANGUAGE_SLUGS.map((slug) =>
    LANGUAGES.find((l) => l.slug === slug)
  ).filter((x): x is NonNullable<typeof x> => Boolean(x));

  const cleanedCode = roomCodeInput.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const codeValid = cleanedCode.length >= 4 && cleanedCode.length <= 6;

  return (
    <div className="space-y-8 pb-12">
      {/* 1. PARTY-FIRST MARQUEE HERO + LIVE TICKET-STUB PREVIEW */}
      <section className="relative overflow-hidden border-b border-amber-500/15">
        <div className="pointer-events-none absolute inset-0">
          <div
            className={`absolute -top-28 left-10 w-[460px] h-[460px] rounded-full blur-[150px] transition-all duration-700 ${
              isPlaying ? "bg-[#ff6b2b]/25 scale-105" : "bg-[#ff6b2b]/15"
            }`}
          />
          <div className="absolute bottom-0 right-10 w-[380px] h-[380px] rounded-full bg-amber-500/15 blur-[130px]" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ff6b2b]/15 border border-[#ff6b2b]/35 text-xs font-bold tracking-wider uppercase text-amber-200"
            >
              <Ticket className="w-3.5 h-3.5 text-[#ff6b2b]" />
              No Signup • Room Ready Under 10 Seconds
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.06] text-white"
            >
              Your room. Everyone&apos;s beat.{" "}
              <span className="bg-gradient-to-r from-[#ff6b2b] via-amber-400 to-orange-300 bg-clip-text text-transparent">
                Scan, queue, vote, turn up.
              </span>
            </motion.h1>

            <p className="text-base sm:text-lg text-zinc-300 max-w-2xl leading-relaxed">
              Pass the vibe, not the cable. Guests scan a single QR from any phone browser to add
              songs, drop live dedications, and shape the queue together—zero downloads or logins.
            </p>

            {/* Primary Dual Action: Start a Room + Enter 4-6 char Room Code */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-2xl">
              <button
                type="button"
                disabled={startingRoom}
                onClick={() => void handleStartRoom()}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-sm sm:text-base font-black text-white shadow-lg shadow-orange-600/30 hover:opacity-95 transition shrink-0 disabled:opacity-60"
              >
                <Radio className="w-4 h-4" />
                {startingRoom ? "Creating Room..." : "Start a Room"}
              </button>

              <form
                onSubmit={handleJoinCode}
                className="flex-1 flex items-center gap-2 p-1.5 rounded-2xl bg-white/[0.06] border border-amber-500/25 focus-within:border-[#ff6b2b] transition"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={roomCodeInput}
                  onChange={(e) =>
                    setRoomCodeInput(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())
                  }
                  placeholder="Enter Code (e.g. A7K9P2)"
                  aria-label="Enter Room Code"
                  className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm font-mono font-bold tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:font-normal placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!codeValid}
                  className="px-4 py-2.5 rounded-xl bg-amber-300 text-black text-xs font-black hover:bg-amber-200 disabled:opacity-40 transition shrink-0"
                >
                  Enter Code
                </button>
              </form>
            </div>

            {roomError ? (
              <p role="alert" className="text-sm text-rose-300">{roomError}</p>
            ) : null}

            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
              <span>1930s–2026 Catalog</span>
              <span>•</span>
              <span>Antakshari &amp; Dedications</span>
              <span>•</span>
              <Link href="/discover" className="text-amber-300 hover:text-white font-semibold">
                Explore Catalog →
              </Link>
            </div>
          </div>

          {/* Live Ticket-Stub Party Preview Card */}
          <div className="lg:col-span-5">
            <div
              className={`ticket-stub rounded-3xl p-5 sm:p-6 space-y-4 relative overflow-hidden transition-shadow duration-500 ${
                isPlaying ? "marquee-glow" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-[#ff6b2b] motion-safe:animate-ping" />
                  Admit One • Live Deck
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-100 px-2.5 py-0.5 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b]/40">
                  <Users className="w-3 h-3 text-[#ff6b2b]" />
                  Scan QR to Start
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className="shrink-0 w-20 h-20 rounded-2xl bg-white p-1.5 shadow-lg flex items-center justify-center relative overflow-hidden">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt="Launch VibeFlow Party Room QR Code"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-12 h-12 text-black" />
                  )}
                </div>

                {heroTrack && (
                  <div className="min-w-0 flex-1 flex items-center gap-3">
                    <img
                      src={heroTrack.artworkUrl || "/icon.svg"}
                      alt={`${heroTrack.title} album artwork`}
                      className="w-16 h-16 rounded-xl object-cover border border-amber-500/30 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] uppercase tracking-wider text-amber-400 font-bold">
                        Now Spinning
                      </span>
                      <p className="text-sm font-bold text-white truncate">{heroTrack.title}</p>
                      <p className="text-xs text-zinc-400 truncate">
                        {formatDisplayArtists(heroTrack.artistName)}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          triggerFeedback("vote");
                          playTrack(heroTrack, heroQueuePreview, "hero-preview");
                        }}
                        className="mt-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#ff6b2b] hover:bg-orange-500 text-[11px] font-bold text-white transition"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Preview Deck
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <AudioVisualizer isPlaying={isPlaying} bars={32} height={36} />

              <div className="space-y-1.5 pt-2 border-t border-amber-500/20">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Live Crowd Queue (Votes Decide Next)
                </p>
                {(heroQueuePreview.slice(1, 4).length > 0
                  ? heroQueuePreview.slice(1, 4)
                  : [heroTrack].filter((t): t is Track => Boolean(t))
                ).map((item, idx) => {
                  const baseVotes = Math.max(1, 5 - idx * 2);
                  const votes = previewVotes[item.id] ?? baseVotes;
                  return (
                    <div
                      key={`${item.id}-pv-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-amber-500/15"
                    >
                      <span className="text-xs text-zinc-200 truncate">
                        {idx + 1}. {item.title}{" "}
                        <span className="text-[10px] text-zinc-500">({item.releaseYear})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          triggerFeedback("vote");
                          setPreviewVotes((prev) => ({
                            ...prev,
                            [item.id]: (prev[item.id] ?? baseVotes) + 1,
                          }));
                        }}
                        aria-label={`Upvote ${item.title}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ff6b2b]/15 hover:bg-[#ff6b2b]/30 text-xs font-mono font-bold text-amber-300 shrink-0 transition"
                      >
                        <ThumbsUp className="w-3 h-3" /> {votes}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* 2. HOW NO-AUX WORKS IN 3 STEPS */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: "01",
              title: "Scan the QR Code",
              desc: "Host connects one screen or speaker. Friends scan QR—zero app install or guest login needed.",
            },
            {
              step: "02",
              title: "Add Songs & Dedications",
              desc: "Guests search Bollywood, Punjabi, Marathi, Retro or Global hits and attach shoutout messages.",
            },
            {
              step: "03",
              title: "Vote & Play Fair Queue",
              desc: "Crowd upvotes promote top bangers while round-robin DJ rules ensure everyone gets a turn.",
            },
          ].map((card) => (
            <div
              key={card.step}
              className="ticket-stub rounded-2xl p-4 sm:p-5 flex items-start gap-4"
            >
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#ff6b2b] to-amber-500 text-xs font-black text-black flex items-center justify-center shrink-0">
                {card.step}
              </span>
              <div>
                <h2 className="text-base font-bold text-white">{card.title}</h2>
                <p className="text-xs text-zinc-300 mt-1 leading-relaxed">{card.desc}</p>
              </div>
            </div>
          ))}
        </section>

        {/* 3. MOODS (6 Primary + Expandable Occasions) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#ff6b2b]" />
              Party Moods &amp; Occasions
            </h2>
            <button
              type="button"
              onClick={() => setMoreMoodsOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-amber-300 transition"
            >
              {moreMoodsOpen ? "Show fewer" : "More occasions"}
              {moreMoodsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {primaryMoods.map((mood) => (
              <Link
                key={mood.slug}
                href={`/party?mood=${mood.slug}`}
                className="group min-h-[48px] inline-flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-[#161210] hover:bg-[#1f1814] border border-amber-500/20 hover:border-[#ff6b2b] text-xs sm:text-sm text-zinc-200 transition"
              >
                <span
                  className={`w-8 h-8 rounded-xl bg-gradient-to-br ${mood.gradient} flex items-center justify-center shrink-0 shadow-sm`}
                >
                  <MoodIcon mood={mood.slug} className="w-4 h-4 text-white" />
                </span>
                <span className="font-semibold text-white truncate">{mood.name}</span>
              </Link>
            ))}
          </div>

          {moreMoodsOpen && (
            <div className="flex flex-wrap gap-2.5 pt-1">
              {occasionMoods.map((mood) => (
                <Link
                  key={mood.slug}
                  href={`/party?mood=${mood.slug}`}
                  className="min-h-[44px] inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full bg-white/[0.04] hover:bg-[#ff6b2b]/15 border border-amber-500/20 hover:border-[#ff6b2b] text-xs text-zinc-200 transition"
                >
                  <span
                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${mood.gradient} flex items-center justify-center shrink-0`}
                  >
                    <MoodIcon mood={mood.slug} className="w-3.5 h-3.5 text-white" />
                  </span>
                  <span className="font-semibold text-white">{mood.name}</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 4. ERA TIME MACHINE (1930–2026) */}
        <EraTimeMachine />

        {/* 5. TRENDING (8 cards max) */}
        {popularTracks.length > 0 && (
          <LazyHomeRow>
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white">Trending Now</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Verified party crowd-pleasers across India &amp; global charts
                  </p>
                </div>
                <Link
                  href="/discover"
                  className="inline-flex items-center min-h-[44px] px-3 text-xs font-bold text-amber-300 hover:text-amber-200 shrink-0"
                >
                  See all →
                </Link>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
                {popularTracks.slice(0, 8).map((track) => (
                  <div key={`pop-${track.id}`} className="w-44 sm:w-48 shrink-0 snap-start">
                    <TrackCard
                      track={track}
                      queueContext={popularTracks}
                      sourceContext="popular"
                    />
                  </div>
                ))}
              </div>
            </section>
          </LazyHomeRow>
        )}

        {/* 6. ONE LANGUAGE STRIP (6 chips + searchable "All 33 languages" sheet) */}
        <LazyHomeRow>
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#ff6b2b]" />
                  {regionalSection ? regionalSection.title : "Languages & Regional Cinema"}
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Strict verified language collections across India &amp; the world
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLangSheetOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-white/5 hover:bg-[#ff6b2b]/20 border border-amber-500/25 text-xs font-bold text-amber-200 transition"
              >
                <Globe2 className="w-3.5 h-3.5 text-[#ff6b2b]" />
                All {LANGUAGES.length} languages
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {primaryLanguages.map((lang) => (
                <Link
                  key={lang.slug}
                  href={`/discover?language=${lang.slug}`}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-white/[0.04] hover:bg-[#ff6b2b]/20 border border-amber-500/15 hover:border-[#ff6b2b] text-xs font-medium text-zinc-200 transition inline-flex items-center gap-1.5"
                >
                  <span className="font-semibold text-white">{lang.name}</span>
                  <span className="text-zinc-400">{lang.nativeName}</span>
                </Link>
              ))}
            </div>

            {regionalSection && regionalSection.tracks.length > 0 && (
              <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
                {regionalSection.tracks.slice(0, 8).map((track) => (
                  <div key={`reg-${track.id}`} className="w-44 sm:w-48 shrink-0 snap-start">
                    <TrackCard
                      track={track}
                      queueContext={regionalSection.tracks}
                      sourceContext="regional"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </LazyHomeRow>
      </div>

      {/* Searchable All-33 Languages Sheet */}
      {langSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Browse all 33 languages"
        >
          <div className="ticket-stub rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-w-xl w-full max-h-[85vh] flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-[#ff6b2b]" />
                All {LANGUAGES.length} Languages
              </h3>
              <button
                type="button"
                onClick={() => setLangSheetOpen(false)}
                aria-label="Close languages sheet"
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={langQuery}
                onChange={(e) => setLangQuery(e.target.value)}
                placeholder="Search Hindi, Marathi, Konkani, Korean..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white/5 border border-white/15 text-sm text-white focus:border-[#ff6b2b] focus:outline-none"
              />
            </div>
            <div className="overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pr-1">
              {LANGUAGES.filter((l) => {
                const q = langQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  l.name.toLowerCase().includes(q) ||
                  l.nativeName.toLowerCase().includes(q) ||
                  l.regionLabel.toLowerCase().includes(q)
                );
              }).map((lang) => (
                <Link
                  key={`sheet-${lang.slug}`}
                  href={`/discover?language=${lang.slug}`}
                  onClick={() => setLangSheetOpen(false)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-[#ff6b2b]/20 border border-white/10 hover:border-[#ff6b2b] flex flex-col justify-center transition"
                >
                  <span className="text-xs font-bold text-white">{lang.name}</span>
                  <span className="text-[11px] text-zinc-400 truncate">{lang.nativeName}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
