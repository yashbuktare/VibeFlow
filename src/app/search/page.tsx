"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Disc3, History, Search, SlidersHorizontal, Sparkles, User, X } from "lucide-react";
import { DECADES, GENRES, LANGUAGES } from "@/lib/music/taxonomy";
import { formatDisplayArtists, splitIndividualArtists } from "@/lib/music/metadataUtils";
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
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem("vibeflow_recent_searches_v1");
        if (raw) setRecentSearches(JSON.parse(raw) as string[]);
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const recordSearch = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem("vibeflow_recent_searches_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const matchedArtists = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; artworkUrl: string }>();
    for (const t of tracks) {
      const individuals = splitIndividualArtists(t.artistName);
      individuals.forEach((individualName, idx) => {
        const key = individualName.toLowerCase();
        if (!seen.has(key)) {
          seen.set(key, {
            id: idx === 0 && individuals.length === 1 && t.artistId ? t.artistId : individualName,
            name: individualName,
            artworkUrl: t.artworkUrl,
          });
        }
      });
      if (seen.size >= 8) break;
    }
    return [...seen.values()];
  }, [tracks]);

  const matchedAlbums = useMemo(() => {
    const seen = new Map<string, { id: string; title: string; artist: string; artworkUrl: string }>();
    for (const t of tracks) {
      if (t.albumId && !seen.has(t.albumId)) {
        seen.set(t.albumId, {
          id: t.albumId,
          title: t.albumTitle,
          artist: t.artistName,
          artworkUrl: t.artworkUrl,
        });
      }
      if (seen.size >= 6) break;
    }
    return [...seen.values()];
  }, [tracks]);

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
    const t = setTimeout(() => void runSearch(query, decade, language, genre, year), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced live autocomplete suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      const t = setTimeout(() => setSuggestions([]), 0);
      return () => clearTimeout(t);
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
    recordSearch(query);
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
              placeholder="Search Hinglish or Hindi (kabira / कबीरा), Punjabi, Tamil, artist..."
              className="w-full pl-12 pr-4 py-3 rounded-2xl bg-white/5 border border-white/10 focus:border-[#ff6b2b] focus:outline-none text-white placeholder:text-zinc-500"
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
                        {formatDisplayArtists(s.artistName)} • {s.albumTitle} ({s.releaseYear})
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="px-7 py-3 rounded-2xl bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-sm font-black text-black hover:opacity-95 transition shrink-0"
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

        {/* Popular + Recent Search Chips */}
        <div className="space-y-2">
          {recentSearches.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-zinc-400 flex items-center gap-1">
                <History className="w-3.5 h-3.5 text-amber-400" />
                Recent:
              </span>
              {recentSearches.map((chip) => (
                <button
                  type="button"
                  key={`rec-${chip}`}
                  onClick={() => {
                    setQuery(chip);
                    void runSearch(chip, decade, language, genre, year);
                  }}
                  className="text-xs px-3 py-1 rounded-full bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 transition"
                >
                  {chip}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setRecentSearches([]);
                  try {
                    localStorage.removeItem("vibeflow_recent_searches_v1");
                  } catch {
                    // ignore
                  }
                }}
                className="text-[11px] text-zinc-500 hover:text-white inline-flex items-center gap-0.5"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#ff6b2b]" />
              Popular:
            </span>
            {quickQueries.map((chip) => (
              <button
                type="button"
                key={chip}
                onClick={() => {
                  setQuery(chip);
                  recordSearch(chip);
                  void runSearch(chip, decade, language, genre, year);
                }}
                className="text-xs px-3 py-1 rounded-full bg-white/5 hover:bg-[#ff6b2b]/25 border border-white/10 text-zinc-300 transition"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Matched Artists & Albums from Results */}
      {!loading && tracks.length > 0 && (matchedArtists.length > 0 || matchedAlbums.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {matchedArtists.length > 0 && (
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#ff6b2b]" /> Artists
              </p>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {matchedArtists.map((a) => (
                  <Link
                    key={a.id}
                    href={`/artist/${encodeURIComponent(a.id)}`}
                    className="shrink-0 w-24 text-center group"
                  >
                    <img
                      src={a.artworkUrl || "/icon.svg"}
                      alt={a.name}
                      loading="lazy"
                      className="w-20 h-20 rounded-full object-cover mx-auto border border-white/10 group-hover:border-[#ff6b2b] transition"
                    />
                    <p className="text-xs font-semibold text-white truncate mt-1.5">{a.name}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {matchedAlbums.length > 0 && (
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Disc3 className="w-3.5 h-3.5 text-amber-400" /> Albums
              </p>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {matchedAlbums.map((al) => (
                  <Link
                    key={al.id}
                    href={`/album/${encodeURIComponent(al.id)}`}
                    className="shrink-0 w-24 group"
                  >
                    <img
                      src={al.artworkUrl || "/icon.svg"}
                      alt={al.title}
                      loading="lazy"
                      className="w-20 h-20 rounded-xl object-cover border border-white/10 group-hover:border-amber-400 transition"
                    />
                    <p className="text-xs font-semibold text-white truncate mt-1.5">{al.title}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

        {/* Results */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400">
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#ff6b2b]" />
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
        ) : tracks.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
            <p className="text-lg font-bold text-white">No matching tracks found</p>
            <p className="text-xs text-zinc-400">
              Try clearing one of your filters or searching by a different song, artist, or movie name.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setDecade("");
                setLanguage("");
                setGenre("");
                setYear("");
                setFullOnly(false);
                void runSearch("", "", "", "", "", false, 0, false);
              }}
              className="px-5 py-2.5 rounded-full bg-[#ff6b2b] text-xs font-black text-black"
            >
              Reset All Filters
            </button>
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
                  className="px-7 py-3 rounded-full bg-white/10 hover:bg-[#ff6b2b]/25 border border-amber-500/20 text-sm font-semibold text-white transition disabled:opacity-60"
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
