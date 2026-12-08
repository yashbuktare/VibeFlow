"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Music2, RotateCcw, Trophy } from "lucide-react";

const STARTERS = ["क","म","स","र","प","त","आ","न","दिल","love","मैं","तेरे"];
const cleanEnd = (value: string) => {
  const letters = value.trim().toLocaleLowerCase().match(/[a-z\u0900-\u097f]/gu);
  return letters?.[letters.length - 1] || "";
};

export default function AntakshariPage() {
  const [letter, setLetter] = useState("म");
  const [song, setSong] = useState("");
  const [artist, setArtist] = useState("");
  const [team, setTeam] = useState<"A" | "B">("A");
  const [scores, setScores] = useState({ A: 0, B: 0 });
  const [used, setUsed] = useState<string[]>([]);
  const [history, setHistory] = useState<Array<{ team: string; song: string }>>([]);
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = song.trim();
    if (clean.length < 2) { setError("Enter a song title to play your turn."); return; }
    if (clean[0].toLocaleLowerCase() !== letter.toLocaleLowerCase()) { setError(`Your song must start with “${letter}”.`); return; }
    if (used.some((item) => item.toLocaleLowerCase() === clean.toLocaleLowerCase())) { setError("That song has already been played this round."); return; }
    setUsed((items) => [...items, clean]);
    setHistory((items) => [{ team, song: clean }, ...items]);
    setScores((value) => ({ ...value, [team]: value[team] + 1 }));
    setLetter(cleanEnd(clean) || STARTERS[Math.floor(Math.random() * STARTERS.length)]);
    setTeam((value) => value === "A" ? "B" : "A");
    setSong(""); setArtist(""); setError("");
  };

  const reset = () => { setLetter(STARTERS[Math.floor(Math.random() * STARTERS.length)]); setSong(""); setArtist(""); setTeam("A"); setScores({A:0,B:0}); setUsed([]); setHistory([]); setError(""); };

  return <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
    <section className="rounded-3xl border border-orange-500/20 bg-gradient-to-br from-orange-500/15 via-[#17110e] to-[#0b0908] p-7 sm:p-10">
      <span className="inline-flex items-center gap-2 rounded-full bg-orange-500/10 px-3 py-1 text-xs font-black text-orange-200"><Music2 className="h-4 w-4"/> VIBEFLOW PARTY GAME</span>
      <h1 className="mt-4 text-4xl font-black text-white sm:text-5xl">Antakshari, <span className="text-orange-400">your way.</span></h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-300">Pass the mic between two teams. Start a song with the given letter, keep the chain alive, and see who owns the playlist.</p>
    </section>
    <section className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs font-bold uppercase tracking-widest text-zinc-400">Team A</p><p className="mt-2 text-4xl font-black text-orange-300">{scores.A}</p></div>
      <div className="flex flex-col items-center justify-center rounded-2xl border border-orange-500/30 bg-orange-500/10 p-5"><p className="text-xs font-bold uppercase tracking-widest text-orange-200">Start with</p><p className="mt-1 text-5xl font-black text-white">{letter}</p><p className="mt-2 text-xs text-zinc-400">Team {team}&apos;s turn</p></div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-xs font-bold uppercase tracking-widest text-zinc-400">Team B</p><p className="mt-2 text-4xl font-black text-violet-300">{scores.B}</p></div>
    </section>
    <form onSubmit={submit} className="space-y-4 rounded-3xl border border-white/10 bg-[#15110f] p-5 sm:p-7">
      <div><label htmlFor="song-title" className="mb-2 block text-sm font-bold text-white">Song title</label><input id="song-title" value={song} onChange={(e)=>setSong(e.target.value)} placeholder={`A song starting with “${letter}”`} className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-zinc-500 focus:border-orange-400 focus:outline-none" /></div>
      <div><label htmlFor="artist-name" className="mb-2 block text-sm font-bold text-white">Artist (optional)</label><input id="artist-name" value={artist} onChange={(e)=>setArtist(e.target.value)} placeholder="Singer or film" className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-zinc-500 focus:border-orange-400 focus:outline-none" /></div>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff6b2b] px-5 py-3 font-black text-black transition hover:bg-orange-400">Submit turn <ArrowRight className="h-4 w-4"/></button>
      <p className="text-xs text-zinc-500">The game checks the starting letter and duplicate titles. Teams verify song validity themselves.</p>
    </form>
    <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-7"><div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-black text-white"><Trophy className="h-5 w-5 text-orange-400"/> Round history</h2><button onClick={reset} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-zinc-300 hover:bg-white/5"><RotateCcw className="h-3.5 w-3.5"/> Reset game</button></div>{history.length ? <ol className="space-y-2">{history.map((item,index)=><li key={`${item.song}-${index}`} className="flex items-center justify-between rounded-xl bg-white/[0.04] px-4 py-3"><span className="text-sm font-semibold text-white">{item.song}</span><span className="text-xs text-zinc-400">Team {item.team}</span></li>)}</ol> : <p className="text-sm text-zinc-500">No turns yet. Team A starts the chain.</p>}</section>
    <Link href="/party" className="inline-flex text-sm font-bold text-orange-300 hover:text-orange-200">Bring Antakshari into your next party <ArrowRight className="ml-2 h-4 w-4"/></Link>
  </main>;
}
