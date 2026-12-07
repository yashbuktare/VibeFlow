import React from "react";

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-5 text-sm text-zinc-300 leading-relaxed">
      <h1 className="text-3xl font-black text-white">Terms of Service</h1>
      <p>
        VibeFlow acts solely as a collaborative queue and room coordination interface. Music playback occurs through official third-party embeds and APIs (YouTube IFrame Player, Spotify Web Playback SDK, Audius open streams, and iTunes 30-second previews).
      </p>
      <p>
        Hosts are responsible for room moderation and connected sound systems. Profanity and abusive guest behavior may be filtered automatically or banned permanently from a room by the host.
      </p>
      <p>
        Metadata and album artwork are attributed to their respective providers (Apple Search API, Spotify Web API, Audius, YouTube, and LRCLIB).
      </p>
    </div>
  );
}
