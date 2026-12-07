"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Disc3, Flame, Mic2, QrCode, Sparkles, ThumbsUp, Users } from "lucide-react";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import type { PartyReaction, PartySession } from "@/types/music";

type OverlayParty = PartySession & {
  currentDedication?: { message: string; fromName: string; trackTitle: string } | null;
  skipVotesCount?: number;
};

export default function PartyHostTvPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code || "").toUpperCase();
  const [party, setParty] = useState<OverlayParty | null>(null);
  const [qrUrl, setQrUrl] = useState("");
  const [homeQrUrl, setHomeQrUrl] = useState("");

  const fetchParty = useCallback(async () => {
    try {
      const res = await fetch(`/api/party/${code}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setParty(d.party);
      }
    } catch {
      // ignore
    }
  }, [code]);

  useEffect(() => {
    void fetchParty();
    const timer = setInterval(() => void fetchParty(), 2500);
    return () => clearInterval(timer);
  }, [fetchParty]);

  useEffect(() => {
    fetch(`/api/party/${code}/qr`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setQrUrl(d.dataUrl);
      })
      .catch(() => {});
    fetch("/api/party/VIBE26/qr")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setHomeQrUrl(d.dataUrl);
      })
      .catch(() => {});
  }, [code]);

  if (!party) {
    return (
      <div className="min-h-screen bg-[#0b0908] text-zinc-300 flex items-center justify-center">
        Loading Host TV Display for Room {code}...
      </div>
    );
  }

  const reactions: PartyReaction[] = party.reactions || [];
  const topLeaderboard = Object.entries(party.antakshariScores || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="min-h-screen bg-[#0b0908] text-white p-6 lg:p-10 relative overflow-hidden">
      {/* Reactive Warm Marquee Glow */}
      <div className="pointer-events-none fixed inset-0">
        <div
          className={`absolute -top-32 left-1/4 w-[34rem] h-[34rem] rounded-full blur-[160px] transition-all duration-700 ${
            party.isPlaying || reactions.length > 0 ? "bg-[#ff6b2b]/30" : "bg-[#ff6b2b]/15"
          }`}
        />
        <div className="absolute bottom-0 right-1/4 w-[28rem] h-[28rem] rounded-full bg-amber-500/15 blur-[150px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto space-y-6">
        {/* Top TV Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={`/party/${code}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Controls
            </Link>
            <span className="px-3.5 py-1.5 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b] text-xs font-black tracking-widest text-amber-200 uppercase">
              HOST TV MODE • ROOM {party.code}
            </span>
          </div>

          <div className="flex items-center gap-4 text-sm text-zinc-300">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <Users className="w-4 h-4 text-[#ff6b2b]" />
              {party.participants.length} guests connected
            </span>
            <span className="text-amber-300 font-bold">{party.title}</span>
          </div>
        </div>

        {/* Full-Screen Dedication Poster Overlay */}
        {party.currentDedication && (
          <div className="ticket-stub rounded-3xl p-6 sm:p-8 marquee-glow text-center space-y-2">
            <p className="text-xs font-black uppercase tracking-[0.22em] text-[#ff6b2b] flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4" />
              LIVE DEDICATION POSTER • FROM {party.currentDedication.fromName.toUpperCase()}
            </p>
            <p className="text-2xl sm:text-4xl font-black text-white leading-snug">
              &ldquo;{party.currentDedication.message}&rdquo;
            </p>
            <p className="text-sm text-amber-300 font-semibold">
              Playing: {party.currentDedication.trackTitle}
            </p>
          </div>
        )}

        {/* Main Split: Big Vinyl Deck + QR vs Upcoming Fair Queue & Leaderboard */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Oversized Vinyl Deck + Big Scan QR */}
          <div className="lg:col-span-7 ticket-stub rounded-3xl p-6 sm:p-8 space-y-6">
            {party.currentTrack ? (
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative shrink-0">
                  <img
                    src={party.currentTrack.artworkUrl || "/icon.svg"}
                    alt={`${party.currentTrack.title} album art`}
                    className={`w-48 h-48 sm:w-56 sm:h-56 rounded-full object-cover border-4 border-[#ff6b2b]/60 shadow-2xl ${
                      party.isPlaying ? "animate-[spin_14s_linear_infinite]" : ""
                    }`}
                  />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-10 h-10 rounded-full bg-[#0b0908] border-2 border-amber-400" />
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b]">
                    NOW PLAYING ON MAIN SPEAKER
                  </span>
                  <h1 className="text-3xl sm:text-4xl font-black text-white leading-tight">
                    {party.currentTrack.title}
                  </h1>
                  <p className="text-lg text-amber-200 font-semibold">
                    {party.currentTrack.artistName}
                  </p>
                  <p className="text-sm text-zinc-400">
                    {party.currentTrack.albumTitle} • {party.currentTrack.releaseYear}
                  </p>
                  <div className="pt-3">
                    <AudioVisualizer isPlaying={party.isPlaying} bars={40} height={52} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-zinc-400 space-y-2">
                <Disc3 className="w-12 h-12 mx-auto text-[#ff6b2b]" />
                <p>Waiting for the first song request...</p>
              </div>
            )}

            {/* Big Join QR Strip */}
            <div className="pt-5 border-t border-amber-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-28 h-28 rounded-2xl bg-white p-2 shadow-xl shrink-0">
                  {qrUrl ? (
                    <img src={qrUrl} alt={`Join Room ${code} QR`} className="w-full h-full object-contain" />
                  ) : (
                    <QrCode className="w-full h-full text-black" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-amber-400">
                    SCAN TO JOIN NO-AUX QUEUE
                  </p>
                  <p className="text-2xl font-black font-mono tracking-widest text-white mt-0.5">
                    {party.code}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">
                    No app install • Add songs &amp; vote from any phone
                  </p>
                </div>
              </div>

              {reactions.length > 0 && (
                <div className="flex flex-wrap gap-2 justify-end max-w-xs">
                  {reactions.slice(-6).map((r) => (
                    <span
                      key={r.id}
                      className="px-3 py-1.5 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b]/40 text-sm font-bold animate-bounce"
                    >
                      {r.emoji} {r.senderName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Upcoming Fair-Queue + Antakshari Leaderboard + Viral Start Your Own Room */}
          <div className="lg:col-span-5 space-y-5">
            {party.antakshariMode && (
              <div className="ticket-stub rounded-3xl p-5 space-y-3 border-amber-400/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Mic2 className="w-4 h-4 text-[#ff6b2b]" />
                    Antakshari Live
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#ff6b2b] text-black text-sm font-black">
                    Next Letter: {party.antakshariLetter || "A"}
                  </span>
                </div>
                {topLeaderboard.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-amber-500/20">
                    {topLeaderboard.map(([guest, pts], idx) => (
                      <div key={guest} className="flex justify-between text-xs font-semibold">
                        <span className="text-zinc-200">
                          #{idx + 1} {guest}
                        </span>
                        <span className="text-amber-300 font-mono">{pts} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="glass-panel rounded-3xl p-6 space-y-3">
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-[#ff6b2b]" />
                Up Next ({party.queue.length})
              </h2>
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {party.queue.slice(0, 6).map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] border border-amber-500/15"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono font-bold text-amber-400 w-4">
                        {idx + 1}
                      </span>
                      <img
                        src={item.track.artworkUrl || "/icon.svg"}
                        alt={item.track.title}
                        className="w-11 h-11 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{item.track.title}</p>
                        <p className="text-xs text-zinc-400 truncate">
                          {item.addedByName}
                          {item.dedication ? ` • 💌 "${item.dedication}"` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ff6b2b]/20 text-amber-300 text-xs font-mono font-bold shrink-0">
                      <ThumbsUp className="w-3 h-3" /> {item.votesCount}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Viral Loop: Start Your Own Room CTA */}
            <div className="ticket-stub rounded-3xl p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-[#ff6b2b]">
                  Start Your Own Room With VibeFlow
                </p>
                <p className="text-xs text-zinc-300 mt-0.5">
                  Host your next house party free in 10 seconds at vibe-flow-kappa.vercel.app
                </p>
              </div>
              {homeQrUrl && (
                <img
                  src={homeQrUrl}
                  alt="Start your own VibeFlow room QR"
                  className="w-14 h-14 rounded-xl bg-white p-1 shrink-0"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
