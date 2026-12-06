"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ExternalLink, Heart, ListPlus, Pause, Play, Plus, Radio } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import type { Track } from "@/types/music";

interface TrackCardProps {
  track: Track;
  queueContext?: Track[];
  sourceContext?: string;
  compact?: boolean;
}

export function TrackCard({
  track,
  queueContext,
  sourceContext = "discover",
  compact = false,
}: TrackCardProps) {
  const { currentTrack, isPlaying, playTrack, togglePlay, addToQueue, youtubeAvailable } = usePlayer();
  const isFullPlayable = Boolean(track.isFullTrack || youtubeAvailable);
  const { isSongFavorited, toggleFavoriteSong, playlists, refreshLibrary } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const [activePartyCode, setActivePartyCode] = useState<string | null>(null);
  const [sentToParty, setSentToParty] = useState(false);

  useEffect(() => {
    try {
      const code = localStorage.getItem("vibeflow_active_party");
      if (code) setActivePartyCode(code);
    } catch {
      // ignore
    }
  }, []);

  const handleSendToParty = async () => {
    if (!activePartyCode) return;
    const res = await fetch(`/api/party/${activePartyCode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_song",
        track,
        displayName: localStorage.getItem("vibeflow_guest_name") || "Friend",
      }),
    });
    if (res.ok) {
      setSentToParty(true);
      setTimeout(() => setSentToParty(false), 1600);
    }
  };

  const isCurrent = currentTrack?.id === track.id;
  const favorited = isSongFavorited(track.id);

  const handlePlay = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, queueContext, sourceContext);
    }
  };

  const handleAddToPlaylist = async (playlistId: string) => {
    const res = await fetch(`/api/library/playlists/${playlistId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", track }),
    });
    if (res.ok) {
      setAddedFeedback("Added!");
      void refreshLibrary();
      setTimeout(() => {
        setAddedFeedback(null);
        setMenuOpen(false);
      }, 900);
    }
  };

  if (compact) {
    return (
      <div className="group flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] transition">
        <button
          onClick={handlePlay}
          className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0"
          aria-label={`Play ${track.title}`}
        >
          <img
            src={track.artworkUrl || "/icon.svg"}
            alt={track.title}
            loading="lazy"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
            {isCurrent && isPlaying ? (
              <Pause className="w-5 h-5 text-white fill-current" />
            ) : (
              <Play className="w-5 h-5 text-white fill-current ml-0.5" />
            )}
          </div>
        </button>

        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium truncate ${isCurrent ? "text-purple-400" : "text-white"}`}>
            {track.title}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate">
            <Link
              href={`/artist/${encodeURIComponent(track.artistId)}`}
              className="hover:text-white truncate"
            >
              {track.artistName}
            </Link>
            <span>•</span>
            <span>{track.releaseYear}</span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => addToQueue(track)}
            title="Add to Queue"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <ListPlus className="w-4 h-4" />
          </button>
          <button
            onClick={() => void toggleFavoriteSong(track)}
            title="Favorite"
            className={`p-1.5 rounded-lg transition ${
              favorited ? "text-pink-400" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Heart className={`w-4 h-4 ${favorited ? "fill-current" : ""}`} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className="group relative rounded-2xl bg-[#11111d]/90 hover:bg-[#171728] border border-white/[0.07] hover:border-purple-500/35 p-3.5 transition flex flex-col"
    >
      <div className="relative aspect-square rounded-xl overflow-hidden mb-3 bg-zinc-900">
        <img
          src={track.artworkUrl || "/icon.svg"}
          alt={track.title}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-80 group-hover:opacity-100 transition" />

        {/* Year/Decade + Full-length badge */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/65 backdrop-blur-md text-zinc-200 border border-white/10">
            {track.releaseYear}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider backdrop-blur-md border ${
              isFullPlayable
                ? "bg-emerald-500/25 border-emerald-400/40 text-emerald-200"
                : "bg-black/60 border-white/10 text-zinc-300"
            }`}
          >
            {isFullPlayable ? "Full" : "30s"}
          </span>
        </div>

        {/* Play Button */}
        <button
          type="button"
          onClick={handlePlay}
          className={`z-10 absolute bottom-3 right-3 w-11 h-11 rounded-full flex items-center justify-center shadow-xl transition ${
            isCurrent && isPlaying
              ? "bg-pink-500 text-white scale-100"
              : "bg-gradient-to-r from-purple-600 to-pink-600 text-white opacity-95 group-hover:scale-110"
          }`}
          aria-label={`Play ${track.title}`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <div className="flex-1 min-w-0">
        <h3 className={`text-sm font-semibold truncate ${isCurrent ? "text-purple-400" : "text-white"}`}>
          {track.title}
        </h3>
        <Link
          href={`/artist/${encodeURIComponent(track.artistId)}`}
          className="text-xs text-zinc-400 hover:text-purple-300 truncate block mt-0.5"
        >
          {track.artistName}
        </Link>
        <Link
          href={`/album/${encodeURIComponent(track.albumId)}`}
          className="text-[11px] text-zinc-500 hover:text-zinc-300 truncate block mt-0.5"
        >
          {track.albumTitle}
        </Link>
      </div>

      <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/5 text-zinc-400">
          {track.language}
        </span>
        <div className="flex items-center gap-1 relative">
          <button
            onClick={() => void toggleFavoriteSong(track)}
            className={`p-1.5 rounded-lg transition ${
              favorited ? "text-pink-400" : "text-zinc-400 hover:text-white"
            }`}
            title="Favorite"
          >
            <Heart className={`w-3.5 h-3.5 ${favorited ? "fill-current" : ""}`} />
          </button>
          <button
            onClick={() => addToQueue(track)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
            title="Add to Queue"
          >
            <ListPlus className="w-3.5 h-3.5" />
          </button>
          {activePartyCode && (
            <button
              onClick={() => void handleSendToParty()}
              className={`p-1.5 rounded-lg transition ${
                sentToParty ? "text-emerald-400" : "text-zinc-400 hover:text-pink-300"
              }`}
              title={`Send to Party ${activePartyCode}`}
            >
              <Radio className="w-3.5 h-3.5" />
            </button>
          )}
          {playlists.length > 0 && (
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              title="Add to Playlist"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
          <a
            href={track.externalUrl}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
            title="Open official provider link"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          {menuOpen && (
            <div className="absolute right-0 bottom-8 z-30 w-44 glass-panel rounded-xl p-1.5 shadow-xl">
              <p className="text-[10px] text-zinc-400 px-2 py-1">Add to playlist</p>
              {addedFeedback ? (
                <p className="text-xs text-emerald-400 px-2 py-1.5">{addedFeedback}</p>
              ) : (
                playlists.slice(0, 5).map((pl) => (
                  <button
                    key={pl.id}
                    onClick={() => void handleAddToPlaylist(pl.id)}
                    className="w-full text-left px-2 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-purple-600/30 truncate"
                  >
                    {pl.title}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
