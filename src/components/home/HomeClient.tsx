"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Disc3,
  Flame,
  History,
  Play,
  QrCode,
  Radio,
  Sparkles,
  ThumbsUp,
  Ticket,
  Users,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import { TrackCard } from "@/components/player/TrackCard";
import { triggerFeedback } from "@/lib/audio/feedback";
import { DECADES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import type { HomeSection } from "@/lib/music/catalog";
import type { ListeningHistoryEntry, Track } from "@/types/music";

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

const PREVIEW_VOTERS = [
  { name: "Aarav", emoji: "🔥" },
  { name: "Diya", emoji: "🧡" },
  { name: "Rohan", emoji: "🎉" },
  { name: "Meera", emoji: "💃" },
];

export function HomeClient({ initialSections }: HomeClientProps) {
  const router = useRouter();
  const { isPlaying, playTrack, currentTrack } = usePlayer();
  const { user } = useAuth();
  const [sections] = useState<HomeSection[]>(initialSections);
  const [recommended, setRecommended] = useState<Track[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<ListeningHistoryEntry[]>([]);
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [startingRoom, setStartingRoom] = useState(false);
  const [langTab, setLangTab] = useState<"india" | "world">("india");
  const [qrUrl, setQrUrl] = useState<string>("");
  const mountTimeRef = useRef<number>(Date.now());

  const [previewVotes, setPreviewVotes] = useState<[number, number, number]>([14, 9, 6]);
  const [lastVoterIdx, setLastVoterIdx] = useState(0);
  const [votePulse, setVotePulse] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setPreviewVotes((prev) => {
        const bumpSlot = Math.floor(Math.random() * 3);
        const next: [number, number, number] = [...prev] as [number, number, number];
        next[bumpSlot] = next[bumpSlot] >= 32 ? 6 + bumpSlot * 3 : next[bumpSlot] + 1;
        return next;
      });
      setLastVoterIdx((i) => (i + 1) % PREVIEW_VOTERS.length);
      setVotePulse(true);
      setTimeout(() => setVotePulse(false), 550);
    }, 2400);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch("/api/party/VIBE26/qr")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setQrUrl(d.dataUrl);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setRecommended([]);
      setRecentlyPlayed([]);
      return;
    }
    fetch("/api/music/home")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.recommended)) setRecommended(data.recommended);
        if (Array.isArray(data.recentlyPlayed)) setRecentlyPlayed(data.recentlyPlayed);
      })
      .catch(() => {});
  }, [user]);

  const handleStartRoom = async () => {
    triggerFeedback("join");
    setStartingRoom(true);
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
      if (res.ok && data.party?.code) {
        router.push(`/party/${data.party.code}`);
      }
    } finally {
      setStartingRoom(false);
    }
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCodeInput.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (cleaned.length >= 4 && cleaned.length <= 6) {
      triggerFeedback("join");
      router.push(`/party/${cleaned}`);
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
    return (trendingSection?.tracks || []).filter((t) => t.id !== heroId).slice(0, 12);
  }, [heroTrack?.id, trendingSection]);

  const cleanedCode = roomCodeInput.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const codeValid = cleanedCode.length >= 4 && cleanedCode.length <= 6;
  const activeVoter = PREVIEW_VOTERS[lastVoterIdx];

  return (
    <div className="space-y-12 pb-12">
      {/* 1. PARTY-FIRST MARQUEE HERO + LIVE TICKET-STUB PREVIEW */}
      <section className="relative overflow-hidden border-b border-amber-500/15">
        <div className="pointer-events-none absolute inset-0">
          <div
            className={`absolute -top-28 left-10 w-[460px] h-[460px] rounded-full blur-[150px] transition-all duration-700 ${
              votePulse || isPlaying ? "bg-[#ff6b2b]/25 scale-105" : "bg-[#ff6b2b]/15"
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
              className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.06] text-white"
            >
              Aux ki ladai khatam.{" "}
              <span className="bg-gradient-to-r from-[#ff6b2b] via-amber-400 to-orange-300 bg-clip-text text-transparent">
                Scan, add, vote, party.
              </span>
            </motion.h1>

            <p className="text-base sm:text-lg text-zinc-300 max-w-2xl leading-relaxed">
              Every guest controls the speaker queue right from their phone browser—zero cables,
              zero downloads, zero login wall for guests.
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
                votePulse || isPlaying ? "marquee-glow" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  <span className="w-2 h-2 rounded-full bg-[#ff6b2b] animate-ping" />
                  Admit One • Live Preview
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-100 px-2.5 py-0.5 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b]/40">
                  <Users className="w-3 h-3 text-[#ff6b2b]" />
                  {activeVoter.emoji} {activeVoter.name} voted
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className="shrink-0 w-20 h-20 rounded-2xl bg-white p-1.5 shadow-lg flex items-center justify-center relative overflow-hidden">
                  {qrUrl ? (
                    <motion.img
                      src={qrUrl}
                      alt="Sample Party Room QR Code"
                      animate={{ rotate: [0, 3, -3, 0] }}
                      transition={{ repeat: Infinity, duration: 7, ease: "easeInOut" }}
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
                      <p className="text-xs text-zinc-400 truncate">{heroTrack.artistName}</p>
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
                ).map((item, idx) => (
                  <div
                    key={`${item.id}-pv-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-amber-500/15"
                  >
                    <span className="text-xs text-zinc-200 truncate">
                      {idx + 1}. {item.title}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-amber-300 shrink-0">
                      <ThumbsUp className="w-3 h-3" />+{previewVotes[idx] ?? 5}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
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
              desc: "Guests search Bollywood, Punjabi, Marathi, Retro or Global hits and attach birthday/shoutout messages.",
            },
            {
              step: "03",
              title: "Vote & Play Fair Queue",
              desc: "Crowd upvotes promote top bangers while round-robin DJ rules ensure everyone gets a turn.",
            },
          ].map((card) => (
            <div
              key={card.step}
              className="ticket-stub rounded-2xl p-5 flex items-start gap-4"
            >
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#ff6b2b] to-amber-500 text-xs font-black text-black flex items-center justify-center shrink-0">
                {card.step}
              </span>
              <div>
                <h2 className="text-base font-bold text-white">{card.title}</h2>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{card.desc}</p>
              </div>
            </div>
          ))}
        </section>

        {/* 3. PARTY MOODS & SEASONAL PACKS */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#ff6b2b]" />
              Party Moods &amp; Seasonal Room Packs
            </h2>
            <Link href="/party" className="text-xs font-medium text-amber-300 hover:text-amber-200">
              Customize Room →
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {PARTY_MOODS.map((mood) => (
              <Link
                key={mood.slug}
                href={`/party?mood=${mood.slug}`}
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.04] hover:bg-[#ff6b2b]/20 border border-amber-500/20 hover:border-[#ff6b2b] text-sm text-zinc-200 transition"
              >
                <span>{mood.emoji}</span>
                <span className="font-semibold text-white">{mood.name}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* 4. ERA TIME MACHINE (1930–2026) */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-amber-400" />
              Era Time Machine (1930s–2026)
            </h2>
            <Link href="/discover" className="text-xs font-medium text-amber-300 hover:text-amber-200">
              Scrub Eras Live →
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {DECADES.map((dec) => (
              <Link
                key={dec.slug}
                href={`/discover?decade=${dec.slug}`}
                className="shrink-0 rounded-2xl px-4 py-3 bg-white/[0.04] hover:bg-white/[0.08] border border-amber-500/15 hover:border-[#ff6b2b] transition"
              >
                <p className="text-[11px] font-mono text-amber-300">{dec.label}</p>
                <p className="text-sm font-semibold text-white mt-0.5">{dec.shortLabel}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* LOGGED-IN PERSONALIZATION ONLY */}
        {user && recentlyPlayed.length > 0 && (
          <LazyHomeRow>
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-400" />
                  Recently Played
                </h2>
                <Link href="/library" className="text-xs font-medium text-amber-300 hover:text-amber-200">
                  History →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {recentlyPlayed.slice(0, 8).map((entry) => (
                  <TrackCard
                    key={entry.id}
                    track={entry.track}
                    queueContext={recentlyPlayed.map((e) => e.track)}
                    sourceContext="recent"
                    compact
                  />
                ))}
              </div>
            </section>
          </LazyHomeRow>
        )}

        {user && recommended.length > 0 && (
          <LazyHomeRow>
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-white">
                  Recommended For {user.fullName.split(" ")[0]}
                </h2>
                <Link href="/discover" className="text-xs font-medium text-amber-300 hover:text-amber-200">
                  See All →
                </Link>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
                {recommended.slice(0, 10).map((track) => (
                  <div key={track.id} className="w-44 sm:w-48 shrink-0 snap-start">
                    <TrackCard
                      track={track}
                      queueContext={recommended}
                      sourceContext="recommended"
                    />
                  </div>
                ))}
              </div>
            </section>
          </LazyHomeRow>
        )}

        {/* 5. POPULAR RIGHT NOW */}
        {popularTracks.length > 0 && (
          <LazyHomeRow>
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white">Popular Right Now</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Fresh party crowd-pleasers across India &amp; global charts
                  </p>
                </div>
                <Link href="/discover" className="text-xs font-medium text-amber-300 hover:text-amber-200 shrink-0">
                  See All →
                </Link>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
                {popularTracks.map((track) => (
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

        {/* 6. REGIONAL LANGUAGES & CINEMA STRIP */}
        <LazyHomeRow>
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#ff6b2b]" />
                  {regionalSection ? regionalSection.title : "Regional Cinema & Languages"}
                </h2>
                {regionalSection && (
                  <p className="text-xs text-zinc-400 mt-0.5">{regionalSection.subtitle}</p>
                )}
              </div>
              <div className="inline-flex rounded-full bg-white/5 p-1 border border-amber-500/20">
                <button
                  type="button"
                  onClick={() => setLangTab("india")}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                    langTab === "india" ? "bg-[#ff6b2b] text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  India ({LANGUAGES.filter((l) => l.regionGroup === "india").length})
                </button>
                <button
                  type="button"
                  onClick={() => setLangTab("world")}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                    langTab === "world" ? "bg-[#ff6b2b] text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  World ({LANGUAGES.filter((l) => l.regionGroup === "world").length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {LANGUAGES.filter((l) => l.regionGroup === langTab).map((lang) => (
                <Link
                  key={lang.slug}
                  href={`/discover?language=${lang.slug}`}
                  className="px-3.5 py-2 rounded-full bg-white/[0.04] hover:bg-[#ff6b2b]/20 border border-amber-500/15 hover:border-[#ff6b2b] text-xs font-medium text-zinc-200 transition inline-flex items-center gap-1.5"
                >
                  <span className="font-semibold text-white">{lang.name}</span>
                  <span className="text-zinc-400">{lang.nativeName}</span>
                </Link>
              ))}
            </div>

            {regionalSection && regionalSection.tracks.length > 0 && (
              <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
                {regionalSection.tracks.map((track) => (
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

            <div className="pt-2 flex justify-center">
              <Link
                href="/discover"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/5 hover:bg-[#ff6b2b]/15 border border-amber-500/25 text-sm font-semibold text-white transition"
              >
                Explore All Decades (1930–2026), Genres, Artists &amp; Albums on Discover
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </section>
        </LazyHomeRow>
      </div>
    </div>
  );
}
