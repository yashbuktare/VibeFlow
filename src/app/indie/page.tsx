"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, Disc3, Headphones, RefreshCw, Sparkles } from "lucide-react";
import { TrackCard } from "@/components/player/TrackCard";
import type { Track } from "@/types/music";

export default function IndieDropPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");

  const loadTracks = useCallback(async (signal?: AbortSignal, offset = 0, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/music/search?genre=indie&limit=30&offset=${offset}`, {
        cache: "no-store",
        signal,
      });
      if (!response.ok) {
        throw new Error(
          response.status === 429
            ? "Too many requests. Please wait a moment and try again."
            : "The indie catalog is temporarily unavailable."
        );
      }

      const data: { tracks?: Track[] } = await response.json();
      if (!signal?.aborted) {
        const incoming = Array.isArray(data.tracks) ? data.tracks : [];
        setTracks((current) => {
          if (!append) return incoming;
          const seen = new Set(current.map((track) => track.id));
          return [...current, ...incoming.filter((track) => !seen.has(track.id))];
        });
        setHasMore(incoming.length === 30);
      }
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof Error ? err.message : "Could not load tracks.");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadTracks(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadTracks]);

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <section className="relative overflow-hidden rounded-3xl border border-fuchsia-500/20 bg-gradient-to-br from-fuchsia-500/15 via-[#17101a] to-[#0b0908] p-7 sm:p-10">
        <div className="relative z-10 max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/30 bg-fuchsia-400/10 px-3 py-1 text-xs font-bold text-fuchsia-200">
            <Sparkles className="h-3.5 w-3.5" /> FRESH FINDS
          </span>
          <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl">
            Indie Drop<span className="text-fuchsia-400">.</span>
          </h1>
          <p className="text-sm leading-6 text-zinc-300">
            Step outside the charts. Discover independent sounds and under-the-radar tracks from the VibeFlow music catalog.
          </p>
          <a
            href="#indie-tracks"
            className="inline-flex items-center gap-2 rounded-full bg-fuchsia-400 px-5 py-3 text-sm font-black text-black transition hover:bg-fuchsia-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fuchsia-300"
          >
            Explore indie tracks <ArrowRight className="h-4 w-4" />
          </a>
        </div>
        <Disc3 aria-hidden="true" className="absolute -bottom-10 -right-4 h-56 w-56 text-fuchsia-300/10" />
      </section>

      <section id="indie-tracks" aria-labelledby="indie-tracks-heading" className="scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="indie-tracks-heading" className="text-2xl font-black text-white">
              Your next favorite
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Independent music from the live catalog. Playback availability is shown on each track.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadTracks()}
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-bold text-zinc-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {error ? (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={() => void loadTracks()}
              disabled={loading}
              className="min-h-10 rounded-full border border-rose-300/30 px-4 text-xs font-bold text-rose-100 hover:bg-rose-300/10 disabled:opacity-50"
            >
              Try again
            </button>
          </div>
        ) : null}

        {loading ? (
          <div aria-label="Loading indie tracks" aria-busy="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="h-24 animate-pulse rounded-2xl bg-white/[0.04]" />
            ))}
          </div>
        ) : tracks.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tracks.map((track) => (
              <TrackCard
                key={track.id}
                track={track}
                queueContext={tracks}
                sourceContext="indie"
              />
            ))}
          </div>
        ) : !error ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
            <Headphones aria-hidden="true" className="mx-auto h-8 w-8 text-fuchsia-300" />
            <p className="mt-3 text-sm text-zinc-300">No indie tracks are available in the catalog right now.</p>
            <p className="mt-1 text-xs text-zinc-500">Try refreshing later, or explore other genres.</p>
          </div>
        ) : null}

        {!loading && tracks.length > 0 && hasMore ? (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => void loadTracks(undefined, tracks.length, true)}
              disabled={loadingMore}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-fuchsia-400/30 bg-fuchsia-400/10 px-6 py-3 text-sm font-bold text-fuchsia-100 transition hover:bg-fuchsia-400/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loadingMore ? "animate-spin" : ""}`} />
              {loadingMore ? "Finding more tracks…" : "Load more indie tracks"}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
