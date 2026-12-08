"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Compass,
  LayoutGrid,
  List,
  ListPlus,
  Pause,
  Play,
  Sparkles,
  User,
  Wand2,
  X,
} from "lucide-react";
import { DECADES, GENRES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import { splitIndividualArtists } from "@/lib/music/metadataUtils";
import { recordEraExplored } from "@/lib/retention/badgesAndHistory";
import { TrackCard } from "@/components/player/TrackCard";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import type { DecadeSlug, GenreSlug, LanguageSlug, PartyMoodSlug, Track } from "@/types/music";

interface DiscoverClientProps {
  initialTracks: Track[];
  initialDecade: DecadeSlug | "";
  initialLanguage: LanguageSlug | "";
  initialGenre: GenreSlug | "";
  initialMood: PartyMoodSlug | "";
  initialFullOnly: boolean;
}

export function DiscoverClient({
  initialTracks,
  initialDecade,
  initialLanguage,
  initialGenre,
  initialMood,
  initialFullOnly,
}: DiscoverClientProps) {
  const router = useRouter();
  const { currentTrack, isPlaying, playTrack, togglePlay, addToQueue } = usePlayer();
  const { user, refreshLibrary } = useAuth();

  const [decade, setDecade] = useState<DecadeSlug | "">(initialDecade);
  const [language, setLanguage] = useState<LanguageSlug | "">(initialLanguage);
  const [genre, setGenre] = useState<GenreSlug | "">(initialGenre);
  const [mood, setMood] = useState<PartyMoodSlug | "">(initialMood);
  const [fullOnly, setFullOnly] = useState<boolean>(initialFullOnly);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const [tracks, setTracks] = useState<Track[]>(initialTracks);
  const [page, setPage] = useState(0);
  const [filtering, setFiltering] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialTracks.length >= 24);
  const [smartSaved, setSmartSaved] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isFirstMount = useRef(true);
  const filterRequestId = useRef(0);
  const filterAbortController = useRef<AbortController | null>(null);
  const [fetchError, setFetchError] = useState("");

  const visibleTracks = useMemo(
    () =>
      tracks.filter(
        (t) =>
          t.primaryArtistId !== "artist-unknown" &&
          Boolean((t.artistName || "").trim()) &&
          !/^(unknown|various artists)$/i.test(t.artistName.trim())
      ),
    [tracks]
  );

  const featuredArtists = useMemo(() => {
    const map = new Map<string, { id: string; name: string; artworkUrl: string; language: string }>();
    for (const t of visibleTracks) {
      const refs =
        t.artists && t.artists.length > 0
          ? t.artists.map((a) => ({ id: a.id, name: a.name }))
          : splitIndividualArtists(t.artistName).map((name, idx, arr) => ({
              id: idx === 0 && arr.length === 1 && t.artistId ? t.artistId : name,
              name,
            }));
      for (const a of refs) {
        const key = a.id.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: a.id,
            name: a.name,
            artworkUrl: t.artworkUrl,
            language: t.language,
          });
        }
      }
      if (map.size >= 12) break;
    }
    return [...map.values()];
  }, [visibleTracks]);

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

  const fetchTracks = useCallback(
    async (
      d: string,
      l: string,
      g: string,
      m: string,
      fOnly: boolean,
      pageNum: number,
      append: boolean
    ) => {
      filterAbortController.current?.abort();
      const controller = new AbortController();
      filterAbortController.current = controller;
      const requestId = ++filterRequestId.current;

      if (append) setLoadingMore(true);
      else setFiltering(true);
      setFetchError("");

      try {
        const sp = new URLSearchParams();
        if (d) sp.set("decade", d);
        if (l) sp.set("language", l);
        if (g) sp.set("genre", g);
        if (m) sp.set("mood", m);
        if (fOnly) sp.set("fullOnly", "1");
        sp.set("limit", "24");
        sp.set("offset", String(pageNum * 24));

        const res = await fetch(`/api/music/search?${sp.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Unable to load tracks. Please try again.");
        const data = await res.json();
        if (controller.signal.aborted || requestId !== filterRequestId.current) return;

        const incoming = Array.isArray(data.tracks) ? (data.tracks as Track[]) : [];
        if (!append) {
          setTracks(incoming);
          setPage(0);
          setHasMore(incoming.length >= 24);
        } else {
          setTracks((prev) => {
            const seen = new Set(prev.map((t) => t.id));
            const uniqueNew = incoming.filter((t) => !seen.has(t.id));
            setHasMore(incoming.length >= 24 && uniqueNew.length > 0);
            return [...prev, ...uniqueNew];
          });
          setPage(pageNum);
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          requestId === filterRequestId.current
        ) {
          setFetchError(error instanceof Error ? error.message : "Unable to load tracks.");
        }
      } finally {
        if (requestId === filterRequestId.current) {
          setFiltering(false);
          setLoadingMore(false);
        }
      }
    },
    []
  );

  const syncUrl = useCallback(
    (d: string, l: string, g: string, m: string, fOnly: boolean) => {
      const sp = new URLSearchParams();
      if (d) sp.set("decade", d);
      if (l) sp.set("language", l);
      if (g) sp.set("genre", g);
      if (m) sp.set("mood", m);
      if (fOnly) sp.set("fullOnly", "1");
      router.replace(`/discover${sp.toString() ? `?${sp.toString()}` : ""}`, { scroll: false });
    },
    [router]
  );

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    void fetchTracks(decade, language, genre, mood, fullOnly, 0, false);
    syncUrl(decade, language, genre, mood, fullOnly);
  }, [decade, language, genre, mood, fullOnly, fetchTracks, syncUrl]);

  useEffect(() => () => filterAbortController.current?.abort(), []);

  // Infinite scroll sentinel
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loadingMore || filtering) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchTracks(decade, language, genre, mood, fullOnly, page + 1, true);
        }
      },
      { rootMargin: "240px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [decade, language, genre, mood, fullOnly, page, hasMore, loadingMore, filtering, fetchTracks]);

  const clearAll = () => {
    setDecade("");
    setLanguage("");
    setGenre("");
    setMood("");
    setFullOnly(false);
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
        title: `${decade || "1930–2026"} ${language || "Mix"} ${genre || "Vibes"}`.trim(),
        mood: mood || PARTY_MOODS[0].slug,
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

  const activeFilters: Array<{ label: string; clear: () => void }> = [];
  if (decade) {
    const label = DECADES.find((d) => d.slug === decade)?.label || decade;
    activeFilters.push({ label: `Era: ${label}`, clear: () => setDecade("") });
  }
  if (language) {
    const label = LANGUAGES.find((l) => l.slug === language)?.name || language;
    activeFilters.push({ label: `Language: ${label}`, clear: () => setLanguage("") });
  }
  if (genre) {
    const label = GENRES.find((g) => g.slug === genre)?.name || genre;
    activeFilters.push({ label: `Genre: ${label}`, clear: () => setGenre("") });
  }
  if (mood) {
    const label = PARTY_MOODS.find((m) => m.slug === mood)?.name || mood;
    activeFilters.push({ label: `Mood: ${label}`, clear: () => setMood("") });
  }
  if (fullOnly) {
    activeFilters.push({ label: "Full tracks only", clear: () => setFullOnly(false) });
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#ff6b2b] mb-1.5">
            <Compass className="w-4 h-4" />
            1930s–2026 Verified Catalog
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-white">
            Discover by Era, Language &amp; Genre
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {visibleTracks.length > 0 && (
            <button
              type="button"
              onClick={() => playTrack(visibleTracks[0], visibleTracks, "discover")}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] text-sm font-black text-black transition"
            >
              <Play className="w-4 h-4 fill-current" />
              Play All ({visibleTracks.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSmartPlaylist()}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium text-white transition"
          >
            <Wand2 className="w-4 h-4 text-amber-300" />
            Save Mix
          </button>
        </div>
      </div>

      {smartSaved && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
          <Sparkles className="w-4 h-4" />
          {smartSaved}
        </div>
      )}

      {fetchError && (
        <div role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {fetchError}
          <button
            type="button"
            onClick={() => void fetchTracks(decade, language, genre, mood, fullOnly, 0, false)}
            className="ml-3 font-bold underline underline-offset-2"
          >
            Retry
          </button>
        </div>
      )}

      {/* One Sticky Filter Bar */}
      <div className="sticky top-16 z-20 glass-panel rounded-2xl p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by Era"
            value={decade}
            onChange={(e) => setDecade(e.target.value as DecadeSlug | "")}
            className="min-h-[44px] px-3.5 rounded-full bg-[#161210] border border-white/15 text-xs font-semibold text-white focus:border-[#ff6b2b] focus:outline-none"
          >
            <option value="">Era: All (1930–2026)</option>
            {DECADES.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.label} ({d.shortLabel})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageSlug | "")}
            className="min-h-[44px] px-3.5 rounded-full bg-[#161210] border border-white/15 text-xs font-semibold text-white focus:border-[#ff6b2b] focus:outline-none"
          >
            <option value="">Language: All (33)</option>
            {LANGUAGES.map((l) => (
              <option key={l.slug} value={l.slug}>
                {l.name} ({l.nativeName})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Genre"
            value={genre}
            onChange={(e) => setGenre(e.target.value as GenreSlug | "")}
            className="min-h-[44px] px-3.5 rounded-full bg-[#161210] border border-white/15 text-xs font-semibold text-white focus:border-[#ff6b2b] focus:outline-none"
          >
            <option value="">Genre: All</option>
            {GENRES.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Mood"
            value={mood}
            onChange={(e) => setMood(e.target.value as PartyMoodSlug | "")}
            className="min-h-[44px] px-3.5 rounded-full bg-[#161210] border border-white/15 text-xs font-semibold text-white focus:border-[#ff6b2b] focus:outline-none"
          >
            <option value="">Mood: All</option>
            {PARTY_MOODS.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFullOnly((v) => !v)}
            className={`min-h-[44px] px-3.5 rounded-full text-xs font-bold border transition ${
              fullOnly
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                : "bg-white/5 border-white/15 text-zinc-300 hover:text-white"
            }`}
          >
            Full tracks only
          </button>

          <div className="ml-auto inline-flex rounded-full bg-white/5 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="Compact list view"
              className={`min-w-[44px] min-h-[38px] px-3 rounded-full inline-flex items-center justify-center gap-1 text-xs font-bold transition ${
                viewMode === "list" ? "bg-[#ff6b2b] text-black" : "text-zinc-300"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={`min-w-[44px] min-h-[38px] px-3 rounded-full inline-flex items-center justify-center gap-1 text-xs font-bold transition ${
                viewMode === "grid" ? "bg-[#ff6b2b] text-black" : "text-zinc-300"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
          </div>
        </div>

        {/* Active removable tags + Clear all */}
        {activeFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
            {activeFilters.map((f) => (
              <button
                type="button"
                key={f.label}
                onClick={f.clear}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ff6b2b]/15 border border-[#ff6b2b]/40 text-xs font-semibold text-amber-200 hover:bg-[#ff6b2b]/25"
              >
                <span>{f.label}</span>
                <X className="w-3 h-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAll}
              className="px-3 py-1.5 text-xs font-bold text-zinc-300 hover:text-white underline"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Featured Individual Artists */}
      {!filtering && featuredArtists.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <User className="w-4 h-4 text-[#ff6b2b]" />
            Artists
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-1 snap-x">
            {featuredArtists.map((artist) => (
              <Link
                key={artist.id}
                href={`/artist/${encodeURIComponent(artist.id)}`}
                className="w-24 shrink-0 snap-start glass-panel rounded-2xl p-2 text-center hover:border-[#ff6b2b]/50 transition group"
              >
                <img
                  src={artist.artworkUrl || "/icon.svg"}
                  alt={`${artist.name} portrait`}
                  loading="lazy"
                  className="w-16 h-16 rounded-full object-cover mx-auto border border-white/10 group-hover:scale-105 transition"
                />
                <p className="text-xs font-bold text-white truncate mt-1.5">{artist.name}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Results: Default Compact List View vs Grid View */}
      {filtering ? (
        <div className="space-y-2.5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-16 rounded-xl bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : visibleTracks.length === 0 ? (
        <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
          <p className="text-lg font-semibold text-white">No verified tracks matched these filters</p>
          <p className="text-sm text-zinc-400">
            Try clearing a filter or reviewing pending tracks in Admin Catalog.
          </p>
          <button
            type="button"
            onClick={clearAll}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#ff6b2b] text-xs font-black text-black"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === "list" ? (
        <div className="space-y-2">
          {visibleTracks.map((track) => {
            const isCurrent = currentTrack?.id === track.id;
            const isFullPlayable = Boolean(
              track.playbackType === "youtube_full" ||
                track.playbackType === "audius_full" ||
                track.isFullTrack ||
                track.youtubeVideoId
            );
            const artistRefs =
              track.artists && track.artists.length > 0
                ? track.artists
                : splitIndividualArtists(track.artistName).map((name, idx, arr) => ({
                    id: arr.length === 1 && idx === 0 && track.artistId ? track.artistId : name,
                    name,
                  }));

            return (
              <div
                key={track.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-[#161210]/90 hover:bg-[#1f1916] border border-amber-500/10 transition"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() =>
                      isCurrent
                        ? togglePlay()
                        : playTrack(track, visibleTracks, "discover")
                    }
                    aria-label={`Play ${track.title}`}
                    className="relative w-12 h-12 min-w-[48px] min-h-[48px] rounded-xl overflow-hidden shrink-0 bg-zinc-900 group"
                  >
                    <img
                      src={track.artworkUrl || "/icon.svg"}
                      alt={track.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                      {isCurrent && isPlaying ? (
                        <Pause className="w-4 h-4 text-white fill-current" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                      )}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isCurrent ? "text-[#ff6b2b]" : "text-white"
                      }`}
                    >
                      {track.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate">
                      <span className="truncate">
                        {artistRefs.map((a, idx) => (
                          <React.Fragment key={`${track.id}-dl-${a.id}-${idx}`}>
                            {idx > 0 && ", "}
                            <Link
                              href={`/artist/${encodeURIComponent(a.id)}`}
                              className="hover:text-white underline-offset-2 hover:underline"
                            >
                              {a.name}
                            </Link>
                          </React.Fragment>
                        ))}
                      </span>
                      <span>•</span>
                      <span className="shrink-0">{track.originalYear || track.releaseYear}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-zinc-300">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isFullPlayable ? "bg-emerald-400" : "bg-zinc-500"
                      }`}
                    />
                    {isFullPlayable ? "Full track" : "30s preview"}
                  </span>
                  <button
                    type="button"
                    onClick={() => addToQueue(track)}
                    aria-label={`Add ${track.title} to Queue`}
                    title="Add to Queue"
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-[#ff6b2b] text-zinc-200 hover:text-black flex items-center justify-center transition"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {visibleTracks.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              queueContext={visibleTracks}
              sourceContext="discover"
            />
          ))}
        </div>
      )}

      {/* Infinite scroll sentinel & skeleton loader */}
      {hasMore && (
        <div ref={sentinelRef} className="pt-2 space-y-2">
          {loadingMore && (
            <div className="grid grid-cols-1 gap-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
