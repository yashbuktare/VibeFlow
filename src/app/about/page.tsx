import React from "react";
import Link from "next/link";

export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b]">
        About VibeFlow
      </span>
      <h1 className="text-3xl sm:text-4xl font-black text-white">
        Your room. Everyone&apos;s beat. Scan, queue, vote, turn up.
      </h1>
      <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
        VibeFlow turns the host&apos;s speaker or living room TV into a collaborative No-Aux party jukebox. Guests scan a QR code from their own phones with zero app downloads or signups, request Bollywood, regional Indian, retro or global songs, attach full-screen dedication notes, play live Antakshari and Guess the Era trivia, and shape the queue fairly through round-robin voting.
      </p>
      <p className="text-sm text-zinc-400 leading-relaxed">
        Audio streams directly in the host&apos;s browser using their connected YouTube or Spotify Premium session, with clearly labeled 30-second fallback previews when full playback isn&apos;t linked. VibeFlow does not download, re-host, or proxy copyrighted audio.
      </p>
      <Link
        href="/party"
        className="inline-flex px-5 py-2.5 rounded-full bg-[#ff6b2b] text-black text-xs font-black"
      >
        Start a Room in 10s →
      </Link>
    </div>
  );
}
