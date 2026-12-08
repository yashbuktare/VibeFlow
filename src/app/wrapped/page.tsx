"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Disc3, Headphones, RefreshCw, Sparkles } from "lucide-react";
import type { Track } from "@/types/music";

type HistoryItem = { track?: Track; playedAt?: string; createdAt?: string; completed?: boolean };

export default function WrappedPage() {
  const [history,setHistory]=useState<HistoryItem[]>([]);
  const [loading,setLoading]=useState(true);
  const [signedIn,setSignedIn]=useState(false);
  useEffect(()=>{let active=true;fetch("/api/library/history",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error();return r.json();}).then(data=>{if(active){const rows=Array.isArray(data.history)?data.history:[];setHistory(rows);setSignedIn(rows.length>0);}}).catch(()=>{if(active)setHistory([]);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
  const stats=useMemo(()=>{const tracks=history.map(x=>x.track).filter((x):x is Track=>Boolean(x?.id));const counts=new Map<string,{name:string;count:number}>();for(const t of tracks){for(const name of (t.artistName||"Unknown artist").split(/,|&| feat\.? /i).map(s=>s.trim()).filter(Boolean)){const key=name.toLowerCase();const old=counts.get(key);counts.set(key,{name:old?.name||name,count:(old?.count||0)+1});}}const top=[...counts.values()].sort((a,b)=>b.count-a.count)[0];return{tracks,top,unique:new Set(tracks.map(t=>t.id)).size,completed:history.filter(x=>x.completed).length};},[history]);
  return <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
    <section className="relative overflow-hidden rounded-3xl border border-orange-500/20 bg-gradient-to-br from-orange-500/20 via-[#17110e] to-[#0b0908] p-8 sm:p-12"><div className="relative z-10 max-w-2xl"><span className="inline-flex items-center gap-2 rounded-full bg-orange-500/10 px-3 py-1 text-xs font-black text-orange-200"><Sparkles className="h-4 w-4"/> YOUR VIBEFLOW RECAP</span><h1 className="mt-5 text-4xl font-black text-white sm:text-6xl">Your year.<br/><span className="text-orange-400">Your soundtrack.</span></h1><p className="mt-4 text-sm leading-6 text-zinc-300">A listening snapshot built from the play history saved to your VibeFlow account.</p></div><Disc3 className="absolute -bottom-12 -right-6 h-64 w-64 text-orange-300/10"/></section>
    {loading?<div className="grid gap-4 sm:grid-cols-3">{[0,1,2].map(n=><div key={n} className="h-32 animate-pulse rounded-2xl bg-white/[0.04]"/> )}</div>:stats.tracks.length?<>
      <div className="grid gap-4 sm:grid-cols-3"><div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"><Headphones className="h-5 w-5 text-orange-400"/><p className="mt-4 text-4xl font-black text-white">{stats.tracks.length}</p><p className="mt-1 text-xs text-zinc-400">Recorded plays</p></div><div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"><Disc3 className="h-5 w-5 text-orange-400"/><p className="mt-4 text-4xl font-black text-white">{stats.unique}</p><p className="mt-1 text-xs text-zinc-400">Different tracks</p></div><div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"><CalendarDays className="h-5 w-5 text-orange-400"/><p className="mt-4 truncate text-2xl font-black text-white">{stats.top?.name||"—"}</p><p className="mt-1 text-xs text-zinc-400">Most-played artist</p></div></div>
      <section className="rounded-3xl border border-orange-500/20 bg-[#15110f] p-6"><h2 className="text-xl font-black text-white">Recently in your rotation</h2><div className="mt-4 divide-y divide-white/10">{stats.tracks.slice(0,12).map((t,i)=><div key={t.id+"-"+i} className="flex items-center gap-3 py-3"><img src={t.artworkUrl||"/icon.svg"} alt="" className="h-11 w-11 rounded-lg object-cover"/><div className="min-w-0"><p className="truncate text-sm font-bold text-white">{t.title}</p><p className="truncate text-xs text-zinc-400">{t.artistName}</p></div></div>)}</div></section>
    </>:<section className="rounded-3xl border border-dashed border-white/15 p-10 text-center"><Headphones className="mx-auto h-9 w-9 text-orange-400"/><h2 className="mt-4 text-xl font-black text-white">Your story starts with a song</h2><p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">Sign in and play music to build a personal listening recap. Your history will appear here as VibeFlow records it.</p><Link href="/discover" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#ff6b2b] px-5 py-3 text-sm font-black text-black">Discover music <ArrowRight className="h-4 w-4"/></Link></section>}
    <p className="text-xs text-zinc-500">Stats reflect the listening history currently saved to your account; they are not estimates of total listening time.</p>
  </main>;
}
