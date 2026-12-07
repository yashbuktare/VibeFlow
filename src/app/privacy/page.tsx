import React from "react";

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-5 text-sm text-zinc-300 leading-relaxed">
      <h1 className="text-3xl font-black text-white">Privacy Policy</h1>
      <p>
        Guests joining a VibeFlow room via QR or code only provide a chosen party nickname and a random browser-local device identifier stored in <code className="text-amber-300">localStorage</code> to track upvotes, skip votes, and moderation bans inside that room.
      </p>
      <p>
        Host accounts authenticate via Supabase Auth (Google Sign-In or email). Spotify Web Playback OAuth tokens remain in the host&apos;s own browser and are never stored on VibeFlow servers.
      </p>
      <p>
        Product analytics (room creation latency, guest counts, queue votes, and recap shares) track aggregated usage events to improve reliability and room sync performance.
      </p>
    </div>
  );
}
