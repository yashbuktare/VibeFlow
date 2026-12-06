"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { DECADES, GENRES, LANGUAGES } from "@/lib/music/taxonomy";
import { TrackCard } from "@/components/player/TrackCard";
import { usePlayer } from "@/context/PlayerContext";
import type { Track } from "@/types/music";

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { playTrack } = usePlayer();

  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [decade, setDecade] = useState(searchParams.get("decade") || "");
  const [language, setLanguage] = useState(searchParams.get("language") || "");
  const [genre, setGenre] = useState(searchParams.get("genre") || "");
  const [year, setYear] = useState(searchParams.get("year") || "");
  const [fullOnly, setFullOnly] = useState(searchParams.get("fullOnly") === "1");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [page, setPage] = useState(0);
  const [suggestions, setSuggestions] = useState<Track[]>([]);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const runSearch = async (
    qVal: string,
    dVal: string,
    lVal: string,
    gVal: string,
    yVal: string,
    fOnly = fullOnly,
    pageNum = 0,
    append = false
  ) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (qVal.trim()) sp.set("q", qVal.trim());
      if (dVal) sp.set("decade", dVal);
      if (lVal) sp.set("language", lVal);
      if (gVal) sp.set("genre", gVal);
      if (yVal) sp.set("year", yVal);
      if (fOnly) sp.set("fullOnly", "1");
      sp.set("limit", "30");
      sp.set("offset", String(pageNum * 30));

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
  };

  useEffect(() => {
    void runSearch(query, decade, language, genre, year);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced live autocomplete suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/music/search?q=${encodeURIComponent(trimmed)}&limit=6`)
        .then((r) => r.json())
        .then((data) => setSuggestions(data.tracks || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowAutocomplete(false);
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (decade) sp.set("decade", decade);
    if (language) sp.set("language", language);
    if (genre) sp.set("genre", genre);
    if (year) sp.set("year", year);
    router.replace(`/search${sp.toString() ? `?${sp.toString()}` : ""}`, { scroll: false });
    void runSearch(query, decade, language, genre, year);
  };

  const quickQueries = [
    "Arijit Singh",
    "Diljit Dosanjh",
    "90s Kumar Sanu",
    "A.R. Rahman",
    "Karan Aujla",
    "The Weeknd",
    "Anirudh Ravichander",
    "Sidhu Moose Wala",
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          Search Songs, Artists, Albums & Eras
        </h1>
        <p className="text-zinc-400 text-sm">
          Powered by live multi-provider music metadata across every cinema era (1930s–2026) with instant playback
        </p>
      </div>

      {/* Search Form + Autocomplete */}
      <form onSubmit={handleSubmit} className="glass-panel rounded-3xl p-5 space-y-4">
        <div className="relative flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-zinc-400 absolute left-4 top-3.5" />
            <input
              type="text"
              value={query}
              onFocus={() => setShowAutocomplete(true)}
              onBlur={() => setTimeout(() => setShowAutocomplete(false), 180)}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowAutocomplete(true);
              }}
              placeholder="Search song title, artist, album, mood, or year..."
              className="w-full pl-12 pr-4 py-3 rounded-2xl bg-white/5 border border-white/10 focus:border-purple-500 focus:outline-none text-white placeholder:text-zinc-500"
            />

            {showAutocomplete && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-14 z-30 glass-panel rounded-2xl p-2 shadow-2xl space-y-1">
                {suggestions.map((s) => (
                  <button
                    type="button"
                    key={`ac-${s.id}`}
                    onMouseDown={() => {
                      setQuery(s.title);
                      setShowAutocomplete(false);
                      playTrack(s, suggestions, "autocomplete");
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 text-left"
                  >
                    <img
                      src={s.artworkUrl || "/icon.svg"}
                      alt={s.title}
                      className="w-9 h-9 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white truncate">{s.title}</p>
                      <p className="text-xs text-zinc-400 truncate">
                        {s.artistName} • {s.albumTitle} ({s.releaseYear})
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="px-7 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-bold text-white hover:opacity-95 transition shrink-0"
          >
            Search Catalog
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
          <select
            value={decade}
            onChange={(e) => setDecade(e.target.value)}
            className="rounded-xl bg-[#0e0e18] border border-white/10 px-3 py-2.5 text-xs text-white"
          >
            <option value="">Any Decade (1930–2026)</option>
            {DECADES.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.label}
              </option>
            ))}
          </select>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl bg-[#0e0e18] border border-white/10 px-3 py-2.5 text-xs text-white"
          >
            <option value="">Any Language (India & World)</option>
            <optgroup label="India — States & Regional Cinema">
              {LANGUAGES.filter((l) => l.regionGroup === "india").map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.name} ({l.regionLabel})
                </option>
              ))}
            </optgroup>
            <optgroup label="Global & World Languages">
              {LANGUAGES.filter((l) => l.regionGroup === "world").map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.name} ({l.regionLabel})
                </option>
              ))}
            </optgroup>
          </select>

          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="rounded-xl bg-[#0e0e18] border border-white/10 px-3 py-2.5 text-xs text-white"
          >
            <option value="">Any Genre</option>
            {GENRES.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1930}
            max={2026}
            value={year}
            onChange={(e) => setYear(e.target.value)}
            placeholder="Release Year (1930–2026)"
            className="rounded-xl bg-[#0e0e18] border border-white/10 px-3 py-2.5 text-xs text-white placeholder:text-zinc-500"
          />
        </div>

        {/* Popular Search Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-500 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            Popular:
          </span>
          {quickQueries.map((chip) => (
            <button
              type="button"
              key={chip}
              onClick={() => {
                setQuery(chip);
                void runSearch(chip, decade, language, genre, year);
              }}
              className="text-xs px-3 py-1 rounded-full bg-white/5 hover:bg-purple-600/25 border border-white/10 text-zinc-300 transition"
            >
              {chip}
            </button>
          ))}
        </div>
      </form>

        {/* Results */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400">
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-purple-400" />
            {loading ? "Searching catalog..." : `${tracks.length} matching tracks`}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = !fullOnly;
              setFullOnly(next);
              void runSearch(query, decade, language, genre, year, next, 0, false);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
              fullOnly
                ? "bg-emerald-500/25 border-emerald-400 text-emerald-200"
                : "bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10"
            }`}
          >
            {fullOnly ? "✓ Full-Length Open Streams Only" : "Filter: Full-Length Open Streams"}
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-64 rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {tracks.map((track) => (
                <TrackCard
                  key={track.id}
                  track={track}
                  queueContext={tracks}
                  sourceContext="search"
                />
              ))}
            </div>
            {hasMore && tracks.length > 0 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    void runSearch(query, decade, language, genre, year, fullOnly, page + 1, true)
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
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-16 text-zinc-400">Loading...</div>}>
      <SearchContent />
    </Suspense>
  );
}
