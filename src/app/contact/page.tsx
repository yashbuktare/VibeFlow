import React from "react";
import Link from "next/link";

export default function ContactPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-5 text-sm text-zinc-300 leading-relaxed">
      <h1 className="text-3xl font-black text-white">Contact &amp; Attribution</h1>
      <p>
        Questions about hosting events, partnerships, or feedback for VibeFlow? Reach out at{" "}
        <a href="mailto:hello@vibeflow.party" className="text-[#ff6b2b] hover:underline font-semibold">
          hello@vibeflow.party
        </a>.
      </p>
      <p className="text-zinc-400">
        Catalog search powered by Apple Search API, Spotify Metadata API, Audius Open Protocol, YouTube Data API v3, and LRCLIB community synced lyrics.
      </p>
      <Link href="/pricing" className="inline-block text-[#ff6b2b] hover:underline font-semibold">
        View Host Plans →
      </Link>
    </div>
  );
}
