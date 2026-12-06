"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Disc3,
  Heart,
  History,
  ListMusic,
  Play,
  Plus,
  Trash2,
  Wand2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { TrackCard } from "@/components/player/TrackCard";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import type { ListeningHistoryEntry } from "@/types/music";

export default function LibraryPage() {
  const { user, loading, favorites, playlists, refreshLibrary } = useAuth();
  const { playTrack } = usePlayer();
  const [history, setHistory] = useState<ListeningHistoryEntry[]>([]);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [smartMood, setSmartMood] = useState(PARTY_MOODS[0].slug);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetch("/api/library/history")
      .then((r) => r.json())
      .then((d) => setHistory(d.history || []))
      .catch(() => {});
  }, [user]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistTitle.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/library/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newPlaylistTitle.trim(),
          description: newPlaylistDesc.trim(),
        }),
      });
      if (res.ok) {
        setNewPlaylistTitle("");
        setNewPlaylistDesc("");
        await refreshLibrary();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleGenerateSmartPlaylist = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/library/smart-playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mood: smartMood,
          saveToLibrary: true,
        }),
      });
      if (res.ok) {
        await refreshLibrary();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDeletePlaylist = async (id: string) => {
    const res = await fetch(`/api/library/playlists/${id}`, { method: "DELETE" });
    if (res.ok) await refreshLibrary();
  };

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-20 text-zinc-400">Loading library...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-5">
        <ListMusic className="w-12 h-12 text-purple-400 mx-auto" />
        <h1 className="text-3xl font-extrabold text-white">Your Personal Music Vault</h1>
        <p className="text-zinc-400 text-sm">
          Sign in to create custom playlists, save favorite songs and albums, generate smart
          mood mixes, and view your listening history.
        </p>
        <Link
          href="/auth"
          className="inline-block px-6 py-3 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-bold text-white"
        >
          Sign In or Register
        </Link>
      </div>
    );
  }

  const favoriteSongs = favorites.filter((f) => f.itemType === "song" && f.track).map((f) => f.track!);
  const favoriteAlbums = favorites.filter((f) => f.itemType === "album" && f.album).map((f) => f.album!);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Your Library</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Playlists, favorites, saved albums & listening history for {user.fullName}
          </p>
        </div>
      </div>

      {/* Create Playlist + Smart Mix Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleCreatePlaylist} className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-purple-400" />
            Create Custom Playlist
          </h2>
          <input
            type="text"
            required
            value={newPlaylistTitle}
            onChange={(e) => setNewPlaylistTitle(e.target.value)}
            placeholder="Playlist name (e.g., Late Night Monsoon)"
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
          />
          <input
            type="text"
            value={newPlaylistDesc}
            onChange={(e) => setNewPlaylistDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={creating}
            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-sm font-semibold text-white transition"
          >
            Create Playlist
          </button>
        </form>

        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-pink-400" />
            Smart Playlist Generator
          </h2>
          <p className="text-xs text-zinc-400">
            Instantly generate a 16-track playlist matched to any mood and save it to your library.
          </p>
          <select
            value={smartMood}
            onChange={(e) => setSmartMood(e.target.value as typeof smartMood)}
            className="w-full rounded-xl bg-[#0e0e18] border border-white/10 px-4 py-2.5 text-sm text-white"
          >
            {PARTY_MOODS.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.emoji} {m.name} — {m.energy}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={creating}
            onClick={() => void handleGenerateSmartPlaylist()}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-semibold text-white hover:opacity-95 transition"
          >
            Generate & Save Mix
          </button>
        </div>
      </div>

      {/* Playlists */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <ListMusic className="w-5 h-5 text-purple-400" />
          Playlists ({playlists.length})
        </h2>
        {playlists.length === 0 ? (
          <p className="text-sm text-zinc-400">
            No playlists yet. Create one above or use the Smart Playlist Generator!
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {playlists.map((pl) => (
              <div key={pl.id} className="glass-panel rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={pl.coverUrl || pl.tracks[0]?.artworkUrl || "/icon.svg"}
                      alt={pl.title}
                      className="w-14 h-14 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-white truncate">{pl.title}</h3>
                      <p className="text-xs text-zinc-400 truncate">
                        {pl.tracks.length} tracks • {pl.category}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => void handleDeletePlaylist(pl.id)}
                    className="p-1.5 text-zinc-500 hover:text-rose-400"
                    title="Delete playlist"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {pl.description && (
                  <p className="text-xs text-zinc-400 line-clamp-2">{pl.description}</p>
                )}
                {pl.tracks.length > 0 && (
                  <button
                    onClick={() => playTrack(pl.tracks[0], pl.tracks, `playlist:${pl.title}`)}
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-purple-600/35 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play Playlist
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Favorite Songs */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Heart className="w-5 h-5 text-pink-500" />
          Favorite Songs ({favoriteSongs.length})
        </h2>
        {favoriteSongs.length === 0 ? (
          <p className="text-sm text-zinc-400">
            Tap the heart icon on any song to save it here.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {favoriteSongs.map((track) => (
              <TrackCard
                key={track.id}
                track={track}
                queueContext={favoriteSongs}
                sourceContext="favorites"
              />
            ))}
          </div>
        )}
      </section>

      {/* Saved Albums */}
      {favoriteAlbums.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Disc3 className="w-5 h-5 text-blue-400" />
            Saved Albums ({favoriteAlbums.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {favoriteAlbums.map((album) => (
              <Link
                key={album.id}
                href={`/album/${encodeURIComponent(album.id)}`}
                className="glass-panel rounded-2xl p-3.5 hover:border-purple-500/40 transition"
              >
                <img
                  src={album.artworkUrl || "/icon.svg"}
                  alt={album.title}
                  className="w-full aspect-square rounded-xl object-cover mb-2.5"
                />
                <p className="text-sm font-semibold text-white truncate">{album.title}</p>
                <p className="text-xs text-zinc-400 truncate">{album.artistName}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Listening History */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <History className="w-5 h-5 text-emerald-400" />
          Listening History ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="text-sm text-zinc-400">Tracks you play will appear here.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {history.slice(0, 16).map((h) => (
              <TrackCard
                key={h.id}
                track={h.track}
                queueContext={history.map((e) => e.track)}
                sourceContext="history"
                compact
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
