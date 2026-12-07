"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Disc3,
  Flame,
  History,
  Play,
  Radio,
  Sparkles,
  User,
  Wand2,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import { TrackCard } from "@/components/player/TrackCard";
import { DECADES, GENRES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import type { HomeSection } from "@/lib/music/catalog";
import type { ListeningHistoryEntry, Track } from "@/types/music";

interface HomeClientProps {
  initialSections: HomeSection[];
}

export function HomeClient({ initialSections }: HomeClientProps) {
  const router = useRouter();
  const { isPlaying, playTrack, currentTrack } = usePlayer();
  const { user } = useAuth();
  const [sections] = useState<HomeSection[]>(initialSections);
  const [recommended, setRecommended] = useState<Track[]>(
    initialSections[0]?.tracks.slice(0, 8) || []
  );
  const [recentlyPlayed, setRecentlyPlayed] = useState<ListeningHistoryEntry[]>([]);
  const [atmosphereInput, setAtmosphereInput] = useState("");
  const [launchingParty, setLaunchingParty] = useState(false);
  const [langTab, setLangTab] = useState<"india" | "world">("india");

  useEffect(() => {
    fetch("/api/music/home")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.recommended) && data.recommended.length > 0) {
          setRecommended(data.recommended);
        }
        if (Array.isArray(data.recentlyPlayed)) {
          setRecentlyPlayed(data.recentlyPlayed);
        }
      })
      .catch(() => {});
  }, [user]);

  const handleQuickPartyLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLaunchingParty(true);
    try {
      const res = await fetch("/api/party", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: atmosphereInput.trim() || "Friday Night House Party",
          mood: "house-party",
          atmospherePrompt: atmosphereInput.trim() || "High-energy Bollywood, Punjabi & Pop party",
          playbackMode: "hook_drop",
        }),
      });
      const data = await res.json();
      if (res.ok && data.party?.code) {
        router.push(`/party/${data.party.code}`);
      }
    } finally {
      setLaunchingParty(false);
    }
  };

  const heroTrack = currentTrack || sections[0]?.tracks[0];

  const featuredArtists = useMemo(() => {
    const map = new Map<string, { id: string; name: string; artworkUrl: string; language: string }>();
    for (const s of sections) {
      for (const t of s.tracks) {
        if (t.artistId && !map.has(t.artistId)) {
          map.set(t.artistId, {
            id: t.artistId,
            name: t.artistName,
            artworkUrl: t.artworkUrl,
            language: t.language,
          });
        }
        if (map.size >= 12) break;
      }
      if (map.size >= 12) break;
    }
    return [...map.values()];
  }, [sections]);

  const popularAlbums = useMemo(() => {
    const map = new Map<string, { id: string; title: string; artistName: string; artworkUrl: string; releaseYear: number }>();
    for (const s of sections) {
      for (const t of s.tracks) {
        if (t.albumId && !map.has(t.albumId)) {
          map.set(t.albumId, {
            id: t.albumId,
            title: t.albumTitle,
            artistName: t.artistName,
            artworkUrl: t.artworkUrl,
            releaseYear: t.releaseYear,
          });
        }
        if (map.size >= 12) break;
      }
      if (map.size >= 12) break;
    }
    return [...map.values()];
  }, [sections]);

  return (
    <div className="space-y-14 pb-12">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-32 left-10 w-[520px] h-[520px] rounded-full bg-purple-600/20 blur-[140px]" />
          <div className="absolute top-12 right-10 w-[440px] h-[440px] rounded-full bg-pink-600/15 blur-[130px]" />
          <div className="absolute -bottom-24 left-1/3 w-[480px] h-[320px] rounded-full bg-blue-600/15 blur-[130px]" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-xs font-semibold text-purple-200"
            >
              <Sparkles className="w-3.5 h-3.5 text-pink-400" />
              No-Aux Virtual DJ & All-Era Cinema Music (1930s–2026)
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.06] text-white"
            >
              Turn Any Room Into{" "}
              <span className="bg-gradient-to-r from-pink-400 via-purple-400 to-blue-400 bg-clip-text text-transparent">
                The Main Stage.
              </span>
            </motion.h1>

            <p className="text-base sm:text-lg text-zinc-300 max-w-2xl leading-relaxed">
              Stream & discover music from every era of cinema — from 1930s–1980s golden legends to
              90s nostalgia and 2020–2026 hits across Bollywood, Punjabi, English, Tamil, Telugu &
              Global catalogs. Launch a live Party Room, share a QR code, and vote in real time.
            </p>

            {/* Instant Party Prompt Launcher */}
            <form
              onSubmit={handleQuickPartyLaunch}
              className="glass-panel rounded-2xl p-2 flex flex-col sm:flex-row gap-2 max-w-2xl neon-glow"
            >
              <div className="flex items-center gap-2.5 flex-1 px-3">
                <Wand2 className="w-4 h-4 text-purple-400 shrink-0" />
                <input
                  type="text"
                  value={atmosphereInput}
                  onChange={(e) => setAtmosphereInput(e.target.value)}
                  placeholder="Describe your vibe (e.g. 2000s Bollywood terrace party, Punjabi drive)..."
                  className="w-full bg-transparent py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={launchingParty}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 text-sm font-semibold text-white hover:opacity-95 transition shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Radio className="w-4 h-4" />
                {launchingParty ? "Starting Party..." : "Start Party Queue"}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/discover"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition"
              >
                Explore 1930s–2026 Catalog
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/party"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-sm font-semibold text-white transition"
              >
                Join Party with Code
              </Link>
            </div>
          </div>

          {/* Right Live Stage Visualizer Card */}
          <div className="lg:col-span-5">
            <div className="glass-panel rounded-3xl p-6 space-y-5 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-pink-300">
                  <span className="w-2 h-2 rounded-full bg-pink-500 animate-ping" />
                  Live Audio Engine
                </span>
                <span className="text-xs text-zinc-400">
                  {sections.reduce((acc, s) => acc + s.tracks.length, 0)} Featured Tracks Ready
                </span>
              </div>

              {heroTrack && (
                <div className="flex items-center gap-4">
                  <img
                    src={heroTrack.artworkUrl || "/icon.svg"}
                    alt={heroTrack.title}
                    className="w-24 h-24 rounded-2xl object-cover shadow-xl border border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] uppercase tracking-wider text-purple-400 font-semibold">
                      {heroTrack.decade} • {heroTrack.language}
                    </span>
                    <h3 className="text-lg font-bold text-white truncate mt-0.5">
                      {heroTrack.title}
                    </h3>
                    <p className="text-sm text-zinc-400 truncate">{heroTrack.artistName}</p>
                    <button
                      onClick={() =>
                        playTrack(heroTrack, sections[0]?.tracks || [heroTrack], "hero")
                      }
                      className="mt-2.5 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-xs font-semibold text-white hover:scale-105 transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Play Now
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2">
                <AudioVisualizer isPlaying={isPlaying} bars={38} height={64} />
              </div>

              {/* Quick Mood Chips */}
              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                {PARTY_MOODS.slice(0, 5).map((mood) => (
                  <Link
                    key={mood.slug}
                    href={`/party?mood=${mood.slug}`}
                    className="text-xs px-3 py-1.5 rounded-full bg-white/5 hover:bg-purple-600/25 border border-white/10 text-zinc-200 transition"
                  >
                    {mood.emoji} {mood.name}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        {/* DECADE ERAS (Clean Compact Strip) */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white">Browse by Era</h2>
            <Link href="/discover" className="text-xs font-medium text-purple-400 hover:text-purple-300">
              All Eras →
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {DECADES.map((dec) => (
              <Link
                key={dec.slug}
                href={`/discover?decade=${dec.slug}`}
                className="shrink-0 rounded-2xl px-4 py-3 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-purple-500/40 transition"
              >
                <p className="text-[11px] font-mono text-purple-300">{dec.label}</p>
                <p className="text-sm font-semibold text-white mt-0.5">{dec.shortLabel}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* FEATURED PARTY MOODS (Clean Strip) */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-pink-500" />
              Party Moods
            </h2>
            <Link href="/party" className="text-xs font-medium text-pink-400 hover:text-pink-300">
              Open Party Mode →
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {PARTY_MOODS.map((mood) => (
              <Link
                key={mood.slug}
                href={`/party?mood=${mood.slug}`}
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.04] hover:bg-purple-600/20 border border-white/10 hover:border-purple-500/40 text-sm text-zinc-200 transition"
              >
                <span>{mood.emoji}</span>
                <span className="font-medium text-white">{mood.name}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* RECENTLY PLAYED */}
        {recentlyPlayed.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-blue-400" />
                Recently Played
              </h2>
              <Link href="/library" className="text-xs font-medium text-purple-400 hover:text-purple-300">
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
        )}

        {/* RECOMMENDED FOR YOU */}
        {recommended.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">
                {user ? `Recommended For ${user.fullName.split(" ")[0]}` : "Recommended For You"}
              </h2>
              <Link href="/discover" className="text-xs font-medium text-purple-400 hover:text-purple-300">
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
        )}

        {/* LANGUAGES (Clean Glass Pills with India / World Tabs) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-white">Languages</h2>
            <div className="inline-flex rounded-full bg-white/5 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setLangTab("india")}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                  langTab === "india"
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                India (22)
              </button>
              <button
                type="button"
                onClick={() => setLangTab("world")}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                  langTab === "world"
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                World (11)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {LANGUAGES.filter((l) => l.regionGroup === langTab).map((lang) => (
              <Link
                key={lang.slug}
                href={`/discover?language=${lang.slug}`}
                className="px-3.5 py-2 rounded-full bg-white/[0.04] hover:bg-purple-600/25 border border-white/10 hover:border-purple-400/50 text-xs font-medium text-zinc-200 transition inline-flex items-center gap-1.5"
              >
                <span className="font-semibold text-white">{lang.name}</span>
                <span className="text-zinc-400">{lang.nativeName}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* BROWSE BY GENRE */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white">Browse by Genre</h2>
            <Link href="/discover" className="text-xs font-medium text-purple-400 hover:text-purple-300">
              Explore Genres →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {GENRES.map((g) => (
              <Link
                key={g.slug}
                href={`/discover?genre=${g.slug}`}
                className="px-4 py-2 rounded-full bg-white/[0.04] hover:bg-pink-600/20 border border-white/10 hover:border-pink-400/50 text-xs font-semibold text-zinc-200 transition"
              >
                {g.name}
              </Link>
            ))}
          </div>
        </section>

        {/* FEATURED ARTISTS */}
        {featuredArtists.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <User className="w-4 h-4 text-purple-400" />
                Featured Artists
              </h2>
              <Link href="/search" className="text-xs font-medium text-purple-400 hover:text-purple-300">
                Search Artists →
              </Link>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
              {featuredArtists.map((artist) => (
                <Link
                  key={artist.id}
                  href={`/artist/${encodeURIComponent(artist.id)}`}
                  className="w-32 sm:w-36 shrink-0 snap-start glass-panel rounded-2xl p-3 text-center hover:border-purple-400/50 transition group"
                >
                  <img
                    src={artist.artworkUrl || "/icon.svg"}
                    alt={artist.name}
                    loading="lazy"
                    className="w-24 h-24 rounded-full object-cover mx-auto border border-white/10 group-hover:scale-105 transition"
                  />
                  <p className="text-xs font-bold text-white truncate mt-2.5">{artist.name}</p>
                  <p className="text-[11px] text-zinc-400 capitalize truncate">{artist.language}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* POPULAR ALBUMS */}
        {popularAlbums.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-pink-400" />
                Popular Albums
              </h2>
              <Link href="/discover" className="text-xs font-medium text-purple-400 hover:text-purple-300">
                Browse Albums →
              </Link>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
              {popularAlbums.map((album) => (
                <Link
                  key={album.id}
                  href={`/album/${encodeURIComponent(album.id)}`}
                  className="w-40 sm:w-44 shrink-0 snap-start glass-panel rounded-2xl p-3 hover:border-pink-400/40 transition group"
                >
                  <img
                    src={album.artworkUrl || "/icon.svg"}
                    alt={album.title}
                    loading="lazy"
                    className="w-full aspect-square rounded-xl object-cover border border-white/10 group-hover:scale-[1.03] transition"
                  />
                  <p className="text-xs font-bold text-white truncate mt-2.5">{album.title}</p>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {album.artistName} • {album.releaseYear}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* CURATED LIVE CATALOG ROWS */}
        {sections.map((section) => (
          <section key={section.id} className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-white">{section.title}</h2>
                <p className="text-xs text-zinc-400 mt-0.5">{section.subtitle}</p>
              </div>
              <Link
                href={section.href}
                className="text-xs font-medium text-purple-400 hover:text-purple-300 shrink-0"
              >
                See All →
              </Link>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
              {section.tracks.slice(0, 12).map((track) => (
                <div key={`${section.id}-${track.id}`} className="w-44 sm:w-48 shrink-0 snap-start">
                  <TrackCard
                    track={track}
                    queueContext={section.tracks}
                    sourceContext={section.id}
                  />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
