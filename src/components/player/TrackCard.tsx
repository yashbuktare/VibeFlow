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
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="group relative rounded-2xl bg-[#161210]/90 hover:bg-[#1f1916] border border-amber-500/10 hover:border-[#ff6b2b]/35 p-3 transition flex flex-col"
    >
      <div className="relative aspect-square rounded-xl overflow-hidden mb-3 bg-zinc-900">
        <img
          src={track.artworkUrl || "/icon.svg"}
          alt={track.title}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-60 group-hover:opacity-100 transition" />

        {/* Play Button */}
        <button
          type="button"
          onClick={handlePlay}
          className={`z-10 absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full flex items-center justify-center shadow-xl transition ${
            isCurrent && isPlaying
              ? "bg-[#ff6b2b] text-white opacity-100 scale-100"
              : "bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-white opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0"
          }`}
          aria-label={`Play ${track.title}`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <div className="flex-1 min-w-0">
        <h3 className={`text-sm font-semibold truncate ${isCurrent ? "text-[#ff6b2b]" : "text-white"}`}>
          {track.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate mt-0.5">
          <Link
            href={`/artist/${encodeURIComponent(track.artistId)}`}
            className="hover:text-white truncate"
          >
            {track.artistName}
          </Link>
          <span>•</span>
          <span className="shrink-0">{track.releaseYear}</span>
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-white/[0.05] flex items-center justify-between gap-2">
        <span className="text-[11px] capitalize text-zinc-500 truncate">
          {track.language} • {isFullPlayable ? "Full" : "30s Preview"}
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
