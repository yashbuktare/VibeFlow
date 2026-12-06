"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ExternalLink, Heart, Play } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { TrackCard } from "@/components/player/TrackCard";
import type { AlbumSummary } from "@/types/music";

export default function AlbumDetailPage() {
  const params = useParams<{ id: string }>();
  const albumId = decodeURIComponent(params.id || "");
  const { playTrack } = usePlayer();
  const { isAlbumFavorited, toggleFavoriteAlbum } = useAuth();
  const [album, setAlbum] = useState<AlbumSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/music/album/${encodeURIComponent(albumId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setAlbum(data?.album || null))
      .finally(() => setLoading(false));
  }, [albumId]);

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-20 text-zinc-400">Loading album...</div>;
  }

  if (!album) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-3">
        <h1 className="text-2xl font-bold text-white">Album Not Found</h1>
        <Link href="/discover" className="text-purple-400 hover:underline text-sm">
          Back to Discovery →
        </Link>
      </div>
    );
  }

  const tracks = album.tracks || [];
  const saved = isAlbumFavorited(album.id);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-7">
        <img
          src={album.artworkUrl || "/icon.svg"}
          alt={album.title}
          className="w-44 h-44 sm:w-52 sm:h-52 rounded-3xl object-cover shadow-2xl border border-white/15"
        />
        <div className="space-y-3 text-center sm:text-left">
          <span className="text-xs font-semibold uppercase tracking-widest text-purple-400">
            Album • {album.releaseYear} • {album.genre}
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">{album.title}</h1>
          <Link
            href={`/artist/${encodeURIComponent(album.artistId)}`}
            className="text-lg text-zinc-300 hover:text-purple-300 font-medium block"
          >
            {album.artistName}
          </Link>
          <p className="text-xs text-zinc-400">{album.trackCount} tracks</p>

          <div className="flex flex-wrap justify-center sm:justify-start gap-3 pt-2">
            {tracks.length > 0 && (
              <button
                onClick={() => playTrack(tracks[0], tracks, `album:${album.title}`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-semibold text-white"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Album
              </button>
            )}
            <button
              onClick={() => void toggleFavoriteAlbum(album)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm border transition ${
                saved
                  ? "bg-pink-500/20 border-pink-500/40 text-pink-200"
                  : "bg-white/5 border-white/10 text-zinc-200 hover:bg-white/10"
              }`}
            >
              <Heart className={`w-4 h-4 ${saved ? "fill-current" : ""}`} />
              {saved ? "Saved Album" : "Save Album"}
            </button>
            <a
              href={album.externalUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-zinc-200"
            >
              <ExternalLink className="w-4 h-4" />
              Official Album
            </a>
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-white">Tracklist</h2>
        <div className="space-y-2.5">
          {tracks.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              queueContext={tracks}
              sourceContext={`album:${album.title}`}
              compact
            />
          ))}
        </div>
      </section>
    </div>
  );
}
