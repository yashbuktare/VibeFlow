"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Radio, RefreshCw, Users, Music2, ArrowUpRight } from "lucide-react";

type LiveParty = {
  code: string;
  title: string;
  hostName?: string;
  mood?: string;
  participants?: Array<unknown>;
  queue?: Array<unknown>;
  currentTrack?: { title?: string; artistName?: string } | null;
};

export default function LiveWallPage() {
  const [parties, setParties] = useState<LiveParty[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/party", { cache: "no-store" });
        if (!response.ok) throw new Error("Unable to load rooms");
        const data = await response.json();
        if (active) {
          setParties(Array.isArray(data.parties) ? data.parties : []);
          setUpdatedAt(new Date());
        }
      } catch {
        if (active) setParties([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 15000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <section className="relative overflow-hidden rounded-3xl border border-orange-500/20 bg-gradient-to-br from-orange-500/15 via-[#17110e] to-[#0b0908] p-7 sm:p-10">
        <div className="relative z-10 max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-400/30 bg-orange-400/10 px-3 py-1 text-xs font-bold text-orange-200"><Radio className="h-3.5 w-3.5 animate-pulse" /> THE LIVE WALL</span>
          <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl">The room is yours.<br/><span className="text-orange-400">Find your people.</span></h1>
          <p className="max-w-xl text-sm leading-6 text-zinc-300">Explore active VibeFlow rooms, see what the crowd is playing, and jump into a shared queue.</p>
          <Link href="/party" className="inline-flex items-center gap-2 rounded-full bg-[#ff6b2b] px-5 py-3 text-sm font-black text-black transition hover:bg-orange-400">Start a party <ArrowUpRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-2xl font-black text-white">Happening now</h2><p className="mt-1 text-sm text-zinc-400">{updatedAt ? `Updated ${updatedAt.toLocaleTimeString()}` : "Rooms refresh automatically every 15 seconds."}</p></div>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Live updates</span>
      </div>

      {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0,1,2].map((n)=><div key={n} className="h-52 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />)}</div> :
      parties.length === 0 ? <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center"><Radio className="mx-auto h-9 w-9 text-orange-400" /><h3 className="mt-4 text-lg font-bold text-white">No public rooms right now</h3><p className="mt-2 text-sm text-zinc-400">Be the first DJ to get the wall moving.</p><Link href="/party" className="mt-5 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black">Create a room</Link></div> :
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{parties.map((party)=><article key={party.code} className="group rounded-2xl border border-orange-500/15 bg-[#15110f] p-5 transition hover:-translate-y-1 hover:border-orange-400/40"><div className="flex items-center justify-between"><span className="rounded-full bg-orange-500/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-orange-300">{party.mood?.replaceAll("-"," ") || "Open vibe"}</span><span className="font-mono text-xs text-zinc-500">{party.code}</span></div><h3 className="mt-4 truncate text-xl font-black text-white">{party.title}</h3><p className="mt-1 text-xs text-zinc-400">Hosted by {party.hostName || "VibeFlow DJ"}</p><div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs text-zinc-300"><p className="flex items-center gap-2"><Users className="h-4 w-4 text-orange-400" /> {party.participants?.length ?? 0} people in the room</p><p className="flex items-center gap-2"><Music2 className="h-4 w-4 text-orange-400" /> {party.currentTrack?.title ? `${party.currentTrack.title} · ${party.currentTrack.artistName || "Now playing"}` : `${party.queue?.length ?? 0} tracks in the queue`}</p></div><Link href={`/r/${party.code}`} className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-orange-500/30 bg-orange-500/10 py-2.5 text-sm font-bold text-orange-200 transition group-hover:bg-orange-500 group-hover:text-black">Join room <ArrowUpRight className="h-4 w-4" /></Link></article>)}</div>}
      <p className="flex items-center gap-2 text-xs text-zinc-500"><RefreshCw className="h-3.5 w-3.5" /> Room availability depends on host activity. Private or expired rooms may not appear.</p>
    </div>
  );
}
