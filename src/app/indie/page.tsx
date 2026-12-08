"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Disc3, Headphones, RefreshCw, Sparkles } from "lucide-react";
import { TrackCard } from "@/components/player/TrackCard";
import type { Track } from "@/types/music";

export default function IndieDropPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/music/search?genre=indie&limit=30", { cache: "no-store" });
      if (!response.ok) throw new Error("The indie catalog is temporarily unavailable.");
      const data = await response.json();
      setTracks(Array.isArray(data.tracks) ? data.tracks : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load tracks.");
    } finally { setLoading(false); }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/music/search?genre=indie&limit=30", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The indie catalog is temporarily unavailable.");
        return response.json();
      })
      .then((data) => {
        if (active) setTracks(Array.isArray(data.tracks) ? data.tracks : []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load tracks.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
    <section className="relative overflow-hidden rounded-3xl border border-fuchsia-500/20 bg-gradient-to-br from-fuchsia-500/15 via-[#17101a] to-[#0b0908] p-7 sm:p-10">
      <div className="relative z-10 max-w-2xl space-y-4">
        <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/30 bg-fuchsia-400/10 px-3 py-1 text-xs font-bold text-fuchsia-200"><Sparkles className="h-3.5 w-3.5"/> FRESH FINDS</span>
        <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl">Indie Drop<span className="text-fuchsia-400">.</span></h1>
        <p className="text-sm leading-6 text-zinc-300">Step outside the charts. Discover independent sounds and under-the-radar tracks from the VibeFlow music catalog.</p>
        <Link href="/discover?genre=indie" className="inline-flex items-center gap-2 rounded-full bg-fuchsia-400 px-5 py-3 text-sm font-black text-black hover:bg-fuchsia-300">Explore indie filters <ArrowRight className="h-4 w-4"/></Link>
      </div>
      <Disc3 className="absolute -bottom-10 -right-4 h-56 w-56 text-fuchsia-300/10"/>
    </section>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-black text-white">Your next favorite</h2><p className="mt-1 text-sm text-zinc-400">Tracks returned by the live catalog search.</p></div><button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-bold text-zinc-300 hover:bg-white/5 disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}/> Refresh</button></div>
    {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>}
    {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0,1,2,3,4,5].map(n=><div key={n} className="h-24 animate-pulse rounded-2xl bg-white/[0.04]"/>)}</div> :
      tracks.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tracks.map((track)=><TrackCard key={track.id} track={track}/>)}</div> :
      <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center"><Headphones className="mx-auto h-8 w-8 text-fuchsia-300"/><p className="mt-3 text-sm text-zinc-300">No indie tracks surfaced in this catalog response.</p><Link href="/discover?genre=indie" className="mt-3 inline-block text-sm font-bold text-fuchsia-300">Try the full discovery filters</Link></div>}
  </main>;
}
