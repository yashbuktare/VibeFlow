import React from "react";
import Link from "next/link";
import { Disc3 } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-amber-500/15 bg-[#0b0908]/95 pb-28 sm:pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-md">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#ff6b2b] flex items-center justify-center text-black">
              <Disc3 className="w-4 h-4" />
            </span>
            <span className="font-black text-white tracking-tight">VibeFlow</span>
          </Link>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Where the crowd runs the speaker &mdash; one room QR lets every guest queue tracks,
            send dedications, and keep the night flowing together.
          </p>
          <p className="text-[11px] text-zinc-500">
            Streams on the host&apos;s YouTube or Spotify deck, with Audius open tracks, labelled 30s fallback previews, and synced lyrics powered by LRCLIB &amp; Apple metadata.
          </p>
        </div>

        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-zinc-400">
          <Link href="/live" className="hover:text-[#ff6b2b] transition">Live Wall</Link>
          <Link href="/indie" className="hover:text-[#ff6b2b] transition">Indie Drop</Link>
          <Link href="/antakshari" className="hover:text-[#ff6b2b] transition">Antakshari</Link>
          <Link href="/wrapped" className="hover:text-[#ff6b2b] transition">Wrapped</Link>
          <Link href="/pricing" className="hover:text-[#ff6b2b] transition">
            Pricing
          </Link>
          <Link href="/about" className="hover:text-[#ff6b2b] transition">
            About
          </Link>
          <Link href="/privacy" className="hover:text-[#ff6b2b] transition">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-[#ff6b2b] transition">
            Terms
          </Link>
          <Link href="/contact" className="hover:text-[#ff6b2b] transition">
            Contact
          </Link>
        </nav>
      </div>
    </footer>
  );
}
