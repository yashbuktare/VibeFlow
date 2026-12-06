"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Disc3, ExternalLink, Play } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { TrackCard } from "@/components/player/TrackCard";
import type { ArtistSummary } from "@/types/music";

export default function ArtistProfilePage() {
  const params = useParams<{ id: string }>();
  const artistId = decodeURIComponent(params.id || "");
  const { playTrack } = usePlayer();
  const [artist, setArtist] = useState<ArtistSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/music/artist/${encodeURIComponent(artistId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setArtist(data?.artist || null))
      .finally(() => setLoading(false));
  }, [artistId]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-zinc-400">Loading artist profile...</div>
    );
  }

  if (!artist) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-3">
        <h1 className="text-2xl font-bold text-white">Artist Not Found</h1>
        <Link href="/search" className="text-purple-400 hover:underline text-sm">
          Search other artists →
        </Link>
      </div>
    );
  }

  const tracks = artist.topTracks || [];
  const albums = artist.albums || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      {/* Artist Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
        <img
          src={artist.imageUrl || "/icon.svg"}
          alt={artist.name}
          className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl object-cover shadow-2xl border border-white/15"
        />
        <div className="space-y-3 text-center sm:text-left">
          <span className="text-xs font-semibold uppercase tracking-widest text-purple-400">
            Artist Profile
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white">{artist.name}</h1>
          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
            {artist.genres.map((g) => (
              <span
                key={g}
                className="text-xs px-3 py-1 rounded-full bg-white/10 text-zinc-200 capitalize"
              >
                {g}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap justify-center sm:justify-start gap-3 pt-2">
            {tracks.length > 0 && (
              <button
                onClick={() => playTrack(tracks[0], tracks, `artist:${artist.name}`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-semibold text-white"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Top Tracks
              </button>
            )}
            <a
              href={artist.externalUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-zinc-200"
            >
              <ExternalLink className="w-4 h-4" />
              Official Artist Page
            </a>
          </div>
        </div>
      </div>

      {/* Top Songs */}
      {tracks.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-white">Popular Songs</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tracks.map((track) => (
              <TrackCard
                key={track.id}
                track={track}
                queueContext={tracks}
                sourceContext={`artist:${artist.name}`}
                compact
              />
            ))}
          </div>
        </section>
      )}

      {/* Albums */}
      {albums.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Disc3 className="w-5 h-5 text-purple-400" />
            Albums & Singles
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {albums.map((album) => (
              <Link
                key={album.id}
                href={`/album/${encodeURIComponent(album.id)}`}
                className="group glass-panel rounded-2xl p-3.5 hover:border-purple-500/40 transition"
              >
                <img
                  src={album.artworkUrl || "/icon.svg"}
                  alt={album.title}
                  className="w-full aspect-square rounded-xl object-cover mb-3 group-hover:scale-105 transition"
                />
                <p className="text-sm font-semibold text-white truncate">{album.title}</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {album.releaseYear} • {album.trackCount} tracks
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
