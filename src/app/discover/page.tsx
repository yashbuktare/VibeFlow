"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Compass, Disc3, Globe2, Play, Radio, Shuffle, Sparkles, User, Wand2 } from "lucide-react";
import { DECADES, GENRES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import { splitIndividualArtists } from "@/lib/music/metadataUtils";
import { recordEraExplored } from "@/lib/retention/badgesAndHistory";
import { TrackCard } from "@/components/player/TrackCard";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import type { DecadeSlug, GenreSlug, LanguageSlug, Track } from "@/types/music";

function DiscoverContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { playTrack } = usePlayer();
  const { user, refreshLibrary } = useAuth();

  const [decade, setDecade] = useState<DecadeSlug | "">(
    (searchParams.get("decade") as DecadeSlug) || ""
  );
  const [language, setLanguage] = useState<LanguageSlug | "">(
    (searchParams.get("language") as LanguageSlug) || ""
  );
  const [genre, setGenre] = useState<GenreSlug | "">(
    (searchParams.get("genre") as GenreSlug) || ""
  );
  const [fullOnly, setFullOnly] = useState<boolean>(
    searchParams.get("fullOnly") === "1"
  );
  const [tracks, setTracks] = useState<Track[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [smartSaved, setSmartSaved] = useState<string | null>(null);
  const [regionTab, setRegionTab] = useState<"india" | "world">("india");

  const activeDecadeMeta = DECADES.find((d) => d.slug === decade) || null;
  const activeLanguageMeta = LANGUAGES.find((l) => l.slug === language) || null;

  const featuredArtists = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; artworkUrl: string; language: string }>();
    for (const t of tracks) {
      const individuals = splitIndividualArtists(t.artistName);
      individuals.forEach((individualName, idx) => {
        const key = individualName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: idx === 0 && t.artistId ? t.artistId : encodeURIComponent(individualName),
            name: individualName,
            artworkUrl: t.artworkUrl,
            language: t.language,
          });
        }
      });
      if (map.size >= 12) break;
    }
    return [...map.values()];
  }, [tracks]);

  useEffect(() => {
    if (decade) {
      recordEraExplored(decade);
      document.documentElement.dataset.era = decade;
    } else {
      delete document.documentElement.dataset.era;
    }
    return () => {
      delete document.documentElement.dataset.era;
    };
  }, [decade]);

  const activeDecadeIdx = decade ? DECADES.findIndex((d) => d.slug === decade) : -1;

  const tuneTimeMachineRadio = () => {
    if (tracks.length === 0) return;
    const shuffled = [...tracks].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled, `radio:${decade || "all"}:${language || "all"}`);
  };

  const loadTracks = useCallback(
    async (d: string, l: string, g: string, fOnly: boolean, pageNum = 0, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (d) sp.set("decade", d);
        if (l) sp.set("language", l);
        if (g) sp.set("genre", g);
        if (fOnly) sp.set("fullOnly", "1");
        sp.set("limit", "24");
        sp.set("offset", String(pageNum * 24));
        const res = await fetch(`/api/music/search?${sp.toString()}`);
        const data = await res.json();
        const incoming = (data.tracks || []) as Track[];

        if (!append) {
          setTracks(incoming);
          setPage(0);
          setHasMore(incoming.length > 0);
        } else {
          setTracks((prev) => {
            const seen = new Set(prev.map((t) => t.id));
            const uniqueNew = incoming.filter((t) => !seen.has(t.id));
            if (uniqueNew.length === 0) setHasMore(false);
            else setHasMore(true);
            return [...prev, ...uniqueNew];
          });
          setPage(pageNum);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadTracks(decade, language, genre, fullOnly, 0, false);
  }, [decade, language, genre, fullOnly, loadTracks]);

  const syncUrl = (d: string, l: string, g: string, fOnly = fullOnly) => {
    const sp = new URLSearchParams();
    if (d) sp.set("decade", d);
    if (l) sp.set("language", l);
    if (g) sp.set("genre", g);
    if (fOnly) sp.set("fullOnly", "1");
    router.replace(`/discover${sp.toString() ? `?${sp.toString()}` : ""}`, {
      scroll: false,
    });
  };

  const handleSmartPlaylist = async () => {
    if (!user) {
      router.push("/auth");
      return;
    }
    const res = await fetch("/api/library/smart-playlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `${decade || "1990–2026"} ${language || "Mix"} ${genre || "Vibes"}`.trim(),
        mood: PARTY_MOODS[0].slug,
        language,
        decade,
        saveToLibrary: true,
      }),
    });
    if (res.ok) {
      setSmartSaved("Smart playlist saved to your Library!");
      void refreshLibrary();
      setTimeout(() => setSmartSaved(null), 3000);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#ff6b2b] mb-2">
            <Compass className="w-4 h-4" />
            1930s–2026 Cinema &amp; Music Explorer
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
            Discover by Era, Language &amp; Genre
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tracks.length > 0 && (
            <button
              onClick={() => playTrack(tracks[0], tracks, "discover")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] text-sm font-black text-black transition"
            >
              <Play className="w-4 h-4 fill-current" />
              Play All ({tracks.length})
            </button>
          )}
          <button
            onClick={() => void handleSmartPlaylist()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium text-white transition"
          >
            <Wand2 className="w-4 h-4 text-amber-300" />
            Save Smart Mix
          </button>
        </div>
      </div>

      {smartSaved && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
          <Sparkles className="w-4 h-4" />
          {smartSaved}
        </div>
      )}

      {/* Time-Machine Radio + 1930→2026 Scrubber + State/Scene Atlas */}
      <div
        className={`rounded-3xl border border-amber-500/25 p-6 bg-gradient-to-br ${
          activeDecadeMeta?.gradient || "from-[#2a180d] via-[#120e0b] to-[#1a140f]"
        } space-y-5 shadow-xl transition-all duration-500`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              Era Time Machine • {activeDecadeMeta ? activeDecadeMeta.label : "1930–2026 Endless"}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
              <Disc3 className="w-5 h-5 text-[#ff6b2b]" />
              {activeDecadeMeta
                ? `${activeDecadeMeta.shortLabel}${activeLanguageMeta ? ` • ${activeLanguageMeta.name}` : ""}`
                : activeLanguageMeta
                ? `${activeLanguageMeta.name} (${activeLanguageMeta.regionLabel})`
                : "Scrub Any Era (1930→2026) & State Dial"}
            </h2>
            <p className="text-xs text-zinc-200/85 max-w-2xl">
              {activeDecadeMeta?.tagline ||
                "Drag the 1930→2026 scrubber below to morph skins from 50s cinema sepia & 80s synth to 90s cassettes & 2026 hits."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={tuneTimeMachineRadio}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#ff6b2b] hover:bg-orange-500 text-white text-xs font-extrabold transition disabled:opacity-50"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Tune Radio Station
            </button>
            <div className="inline-flex rounded-full bg-black/40 border border-white/15 p-1 text-xs">
              <button
                type="button"
                onClick={() => setRegionTab("india")}
                className={`px-3 py-1 rounded-full font-semibold transition ${
                  regionTab === "india" ? "bg-white text-black" : "text-zinc-300"
                }`}
              >
                India States
              </button>
              <button
                type="button"
                onClick={() => setRegionTab("world")}
                className={`px-3 py-1 rounded-full font-semibold transition inline-flex items-center gap-1 ${
                  regionTab === "world" ? "bg-white text-black" : "text-zinc-300"
                }`}
              >
                <Globe2 className="w-3 h-3" /> World
              </button>
            </div>
          </div>
        </div>

        {/* Interactive 1930 → 2026 Horizontal Era Scrubber */}
        <div className="rounded-2xl bg-black/35 border border-white/10 p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-200">
            <span>1930 Vinyl Dawn</span>
            <span>
              {activeDecadeMeta ? `${activeDecadeMeta.label} — ${activeDecadeMeta.shortLabel}` : "Drag scrubber to pick era (All Eras)"}
            </span>
            <span>2026 Modern</span>
          </div>
          <input
            type="range"
            min={-1}
            max={DECADES.length - 1}
            step={1}
            value={activeDecadeIdx}
            onChange={(e) => {
              const idx = parseInt(e.target.value, 10);
              const nextDecade = idx >= 0 ? DECADES[idx].slug : "";
              setDecade(nextDecade);
              syncUrl(nextDecade, language, genre);
            }}
            aria-label="Era Time Machine 1930 to 2026 scrubber"
            className="w-full accent-[#ff6b2b] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-zinc-400">
            <span>All</span>
            {DECADES.map((d) => (
              <button
                key={`scrub-${d.slug}`}
                type="button"
                onClick={() => {
                  setDecade(d.slug);
                  syncUrl(d.slug, language, genre);
                }}
                className={decade === d.slug ? "text-[#ff6b2b] font-bold" : "hover:text-white"}
              >
                {d.startYear}s
              </button>
            ))}
          </div>
        </div>

        {/* Regional State / World Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {LANGUAGES.filter((l) => l.regionGroup === regionTab).map((l) => {
            const active = language === l.slug;
            return (
              <button
                key={l.slug}
                type="button"
                onClick={() => {
                  const next = active ? "" : l.slug;
                  setLanguage(next);
                  syncUrl(decade, next, genre);
                }}
                className={`p-2.5 rounded-2xl border text-left transition ${
                  active
                    ? "bg-white text-black border-white shadow-lg"
                    : "bg-black/30 hover:bg-black/50 border-white/10 text-white"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">{l.name}</span>
                  <span className={`text-[10px] ${active ? "text-zinc-700" : "text-zinc-400"}`}>
                    {l.nativeName}
                  </span>
                </div>
                <p className={`text-[10px] truncate mt-0.5 ${active ? "text-zinc-600" : "text-zinc-400"}`}>
                  {l.regionLabel}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Panel */}
      <div className="glass-panel rounded-3xl p-5 space-y-5">
        {/* Decades */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Decade</p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setDecade("");
                syncUrl("", language, genre);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                decade === ""
                  ? "bg-white text-black"
                  : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              All Eras (1930–2026)
            </button>
            {DECADES.map((d) => (
              <button
                key={d.slug}
                onClick={() => {
                  setDecade(d.slug);
                  syncUrl(d.slug, language, genre);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  decade === d.slug
                    ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white"
                    : "bg-white/5 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Languages */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Language</p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setLanguage("");
                syncUrl(decade, "", genre);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                language === ""
                  ? "bg-white text-black"
                  : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              All Languages
            </button>
            {LANGUAGES.map((l) => (
              <button
                key={l.slug}
                onClick={() => {
                  setLanguage(l.slug);
                  syncUrl(decade, l.slug, genre);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                  language === l.slug
                    ? "bg-purple-600 text-white"
                    : "bg-white/5 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>
        </div>

        {/* Genres & Full-Length Filter */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Genre & Mood</p>
            <button
              type="button"
              onClick={() => {
                const next = !fullOnly;
                setFullOnly(next);
                syncUrl(decade, language, genre, next);
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                fullOnly
                  ? "bg-emerald-500/25 border-emerald-400 text-emerald-200"
                  : "bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {fullOnly ? "✓ Full-Length Open Streams Only" : "Show Full-Length Open Streams Only"}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setGenre("");
                syncUrl(decade, language, "");
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                genre === ""
                  ? "bg-white text-black"
                  : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              All Genres
            </button>
            {GENRES.map((g) => (
              <button
                key={g.slug}
                onClick={() => {
                  setGenre(g.slug);
                  syncUrl(decade, language, g.slug);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                  genre === g.slug
                    ? "bg-pink-600 text-white"
                    : "bg-white/5 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Featured Individual Artists (Split Collaborations) */}
      {!loading && featuredArtists.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <User className="w-4 h-4 text-purple-400" />
            Featured Artists
          </h2>
          <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x">
            {featuredArtists.map((artist) => (
              <Link
                key={artist.id}
                href={`/artist/${encodeURIComponent(artist.id)}`}
                className="w-28 shrink-0 snap-start glass-panel rounded-2xl p-2.5 text-center hover:border-purple-400/50 transition group"
              >
                <img
                  src={artist.artworkUrl || "/icon.svg"}
                  alt={`${artist.name} portrait`}
                  loading="lazy"
                  className="w-20 h-20 rounded-full object-cover mx-auto border border-white/10 group-hover:scale-105 transition"
                />
                <p className="text-xs font-bold text-white truncate mt-2">{artist.name}</p>
                <p className="text-[10px] text-zinc-400 capitalize truncate">{artist.language}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white/5 h-64 animate-pulse border border-white/5"
            />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-2">
          <p className="text-lg font-semibold text-white">No tracks matched this combination</p>
          <p className="text-sm text-zinc-400">
            Try clearing one of the filters or searching a specific artist in Search.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {tracks.map((track) => (
              <TrackCard
                key={track.id}
                track={track}
                queueContext={tracks}
                sourceContext="discover"
              />
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() =>
                  void loadTracks(decade, language, genre, fullOnly, page + 1, true)
                }
                className="px-7 py-3 rounded-full bg-white/10 hover:bg-purple-600/35 border border-white/15 text-sm font-semibold text-white transition disabled:opacity-60"
              >
                {loadingMore ? "Loading More Songs..." : "Load More Songs"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-16 text-zinc-400">Loading...</div>}>
      <DiscoverContent />
    </Suspense>
  );
}
