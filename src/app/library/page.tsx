"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  Check,
  Disc3,
  FileAudio,
  Flame,
  HardDrive,
  Heart,
  History,
  Import,
  ListMusic,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { TrackCard } from "@/components/player/TrackCard";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import {
  BADGE_CATALOG,
  getDailyStreak,
  getUnlockedBadges,
  listPartyHistory,
  type PartyHistoryRecord,
} from "@/lib/retention/badgesAndHistory";
import {
  importLocalAudioFile,
  listOfflineTracks,
  removeOfflineTrack,
  subscribeOfflineVault,
  type OfflineVaultItem,
} from "@/lib/offline/offlineVault";
import type { ListeningHistoryEntry, Track } from "@/types/music";

function parseImportLines(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*\d+[\.\)]\s*/, "")
        .replace(/^[-•*]\s*/, "")
        .trim()
    )
    .filter((line) => line.length >= 2)
    .slice(0, 20);
}

export default function LibraryPage() {
  const router = useRouter();
  const { user, loading, favorites, playlists, refreshLibrary } = useAuth();
  const { playTrack } = usePlayer();
  const [history, setHistory] = useState<ListeningHistoryEntry[]>([]);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [smartMood, setSmartMood] = useState(PARTY_MOODS[0].slug);
  const [creating, setCreating] = useState(false);

  // Retention: Badges, Daily Streak & Past Parties ("Replay This Party")
  const [partyHistory, setPartyHistory] = useState<PartyHistoryRecord[]>([]);
  const [unlockedBadges, setUnlockedBadges] = useState<Record<string, string>>({});
  const [streakDays, setStreakDays] = useState(0);
  const [replayingCode, setReplayingCode] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setPartyHistory(listPartyHistory());
      setUnlockedBadges(getUnlockedBadges());
      setStreakDays(getDailyStreak());
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleReplayParty = async (past: PartyHistoryRecord) => {
    setReplayingCode(past.code);
    try {
      const res = await fetch("/api/party", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${past.title} (Replay)`,
          hostName: past.hostName || user?.fullName || "DJ Host",
          mood: past.mood,
          language: past.language || "",
          decade: past.decade || "",
        }),
      });
      const data = await res.json();
      if (res.ok && data.party?.code) {
        router.push(`/party/${data.party.code}`);
      }
    } finally {
      setReplayingCode(null);
    }
  };

  // Offline Vault state (works even when logged out or offline)
  const [offlineItems, setOfflineItems] = useState<OfflineVaultItem[]>([]);
  const [importingFiles, setImportingFiles] = useState(false);
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Playlist Text / Track Importer state
  const [importTitle, setImportTitle] = useState("");
  const [importText, setImportText] = useState("");
  const [importingList, setImportingList] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const loadOffline = useCallback(async () => {
    const items = await listOfflineTracks();
    setOfflineItems(items);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void loadOffline(), 0);
    const unsub = subscribeOfflineVault(() => void loadOffline());
    return () => {
      clearTimeout(t);
      unsub();
    };
  }, [loadOffline]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/library/history")
      .then((r) => r.json())
      .then((d) => setHistory(d.history || []))
      .catch(() => {});
  }, [user]);

  const handleLocalFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportingFiles(true);
    setOfflineMsg(null);
    let count = 0;
    try {
      for (const file of Array.from(files)) {
        await importLocalAudioFile(file);
        count++;
      }
      await loadOffline();
      setOfflineMsg(`Saved ${count} audio file${count === 1 ? "" : "s"} to your Offline Vault!`);
      setTimeout(() => setOfflineMsg(null), 3200);
    } finally {
      setImportingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveOffline = async (id: string) => {
    await removeOfflineTrack(id);
    await loadOffline();
  };

  const handleImportPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = parseImportLines(importText);
    if (lines.length === 0) return;

    setImportingList(true);
    setImportStatus(`Matching ${lines.length} songs from VibeFlow catalog...`);
    try {
      const matched: Track[] = [];
      const seenIds = new Set<string>();

      for (const q of lines) {
        try {
          const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}&limit=2`);
          if (!res.ok) continue;
          const data = (await res.json()) as { tracks?: Track[] };
          const hit = data.tracks?.[0];
          if (hit && !seenIds.has(hit.id)) {
            seenIds.add(hit.id);
            matched.push(hit);
          }
        } catch {
          // Skip failing query cleanly
        }
      }

      if (matched.length === 0) {
        setImportStatus("No matching songs found. Try \"Song Title - Artist Name\" per line.");
        return;
      }

      const title = importTitle.trim() || `Imported Mix (${matched.length} songs)`;
      if (user) {
        const res = await fetch("/api/library/playlists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description: `Imported ${matched.length} songs via VibeFlow Importer`,
          }),
        });
        if (res.ok) {
          const created = (await res.json()) as { playlist?: { id: string } };
          if (created.playlist?.id) {
            for (const track of matched) {
              await fetch(`/api/library/playlists/${created.playlist.id}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "add", track }),
              });
            }
            await refreshLibrary();
          }
        }
      }

      playTrack(matched[0], matched, `import:${title}`);
      setImportStatus(`Matched & loaded ${matched.length}/${lines.length} songs!`);
      setImportText("");
      setImportTitle("");
    } finally {
      setImportingList(false);
    }
  };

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

  const stats = useMemo(() => {
    const langCounts = new Map<string, number>();
    const eraCounts = new Map<string, number>();
    for (const h of history) {
      const l = h.track.language;
      const d = h.track.decade;
      langCounts.set(l, (langCounts.get(l) || 0) + 1);
      eraCounts.set(d, (eraCounts.get(d) || 0) + 1);
    }
    const topLang = [...langCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
    const topEra = [...eraCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
    const vaultMb = (
      offlineItems.reduce((acc, item) => acc + item.sizeBytes, 0) /
      (1024 * 1024)
    ).toFixed(1);
    return { topLang, topEra, vaultMb };
  }, [history, offlineItems]);

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-20 text-zinc-400">Loading library...</div>;
  }

  const favoriteSongs = favorites.filter((f) => f.itemType === "song" && f.track).map((f) => f.track!);
  const favoriteAlbums = favorites.filter((f) => f.itemType === "album" && f.album).map((f) => f.album!);
  const offlineTracks = offlineItems.map((i) => i.track);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Your Library &amp; Offline Vault</h1>
          <p className="text-sm text-zinc-400 mt-1">
            {user
              ? `Cloud playlists, liked songs, listening stats & offline local vault for ${user.fullName}`
              : "Import offline songs anytime, or sign in to sync cloud playlists & liked songs"}
          </p>
        </div>
        {!user && (
          <Link
            href="/auth"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1ED760] hover:bg-[#1fdf64] text-xs font-extrabold text-black transition self-start"
          >
            Log In for Cloud Sync
          </Link>
        )}
      </div>

      {/* Listening Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-purple-400" /> Plays Logged
          </p>
          <p className="text-2xl font-black text-white">{history.length}</p>
        </div>
        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Top Language
          </p>
          <p className="text-2xl font-black text-white capitalize">{stats.topLang}</p>
        </div>
        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Top Era
          </p>
          <p className="text-2xl font-black text-white">{stats.topEra}</p>
        </div>
        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-[#1ED760]" /> Offline Vault
          </p>
          <p className="text-2xl font-black text-white">
            {offlineItems.length} <span className="text-xs font-medium text-zinc-400">({stats.vaultMb} MB)</span>
          </p>
        </div>
      </div>

      {/* Streaks, Badges & Past Parties ("Replay This Party") */}
      <section className="ticket-stub rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-[#ff6b2b]" />
              Streaks &amp; Party Badges
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Host rooms, explore 1930s–2026 eras, and play Antakshari to unlock badges
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b]/40 text-xs font-black text-amber-200">
            <Flame className="w-3.5 h-3.5 text-[#ff6b2b]" />
            {streakDays || 1}-Day Party Streak
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BADGE_CATALOG.map((b) => {
            const unlocked = Boolean(unlockedBadges[b.id]);
            return (
              <div
                key={b.id}
                className={`p-3.5 rounded-2xl border transition ${
                  unlocked
                    ? "bg-[#ff6b2b]/15 border-[#ff6b2b]/50"
                    : "bg-white/[0.02] border-white/10 opacity-60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{b.title}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      unlocked ? "bg-[#ff6b2b] text-black" : "bg-white/10 text-zinc-400"
                    }`}
                  >
                    {unlocked ? "Unlocked" : "Locked"}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">{b.description}</p>
              </div>
            );
          })}
        </div>

        {partyHistory.length > 0 && (
          <div className="pt-4 border-t border-amber-500/20 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" /> Past Parties ({partyHistory.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {partyHistory.slice(0, 6).map((past) => (
                <div
                  key={past.code}
                  className="p-3.5 rounded-2xl bg-white/[0.04] border border-amber-500/15 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{past.title}</p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {past.mood} • Code {past.code}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={replayingCode === past.code}
                    onClick={() => void handleReplayParty(past)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ff6b2b] hover:bg-orange-500 text-[11px] font-extrabold text-white shrink-0 transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {replayingCode === past.code ? "Starting..." : "Replay"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Hybrid Offline Vault (Always available, even offline / without internet!) */}
      <section className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <FileAudio className="w-5 h-5 text-[#1ED760]" />
              Offline Music Vault ({offlineItems.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Import MP3, M4A, WAV, FLAC, or OGG files from your device or save open streams — plays with zero internet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              multiple
              onChange={(e) => void handleLocalFilesSelected(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              disabled={importingFiles}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1ED760] hover:bg-[#1fdf64] text-xs font-extrabold text-black transition"
            >
              <Upload className="w-3.5 h-3.5" />
              {importingFiles ? "Importing..." : "Add Local Audio Files"}
            </button>
            {offlineTracks.length > 0 && (
              <button
                type="button"
                onClick={() => playTrack(offlineTracks[0], offlineTracks, "offline-vault")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Play Offline Vault
              </button>
            )}
          </div>
        </div>

        {offlineMsg && (
          <div className="p-3 rounded-xl bg-[#1ED760]/15 border border-[#1ED760]/40 text-xs text-[#1ED760] flex items-center gap-2">
            <Check className="w-4 h-4" />
            {offlineMsg}
          </div>
        )}

        {offlineItems.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No offline tracks saved yet. Click <strong>Add Local Audio Files</strong> above or tap <strong>Save Offline</strong> in Sound Lab on open tracks.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {offlineItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] border border-white/10"
              >
                <button
                  type="button"
                  onClick={() => playTrack(item.track, offlineTracks, "offline-vault")}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#1ED760]/30 to-purple-600/30 flex items-center justify-center shrink-0">
                    <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{item.track.title}</p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {item.track.artistName} • {(item.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemoveOffline(item.id)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-rose-400 transition shrink-0"
                  aria-label={`Remove ${item.track.title} from offline vault`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Playlist Text Importer (Works for Guests -> Queue, and Users -> Saved Playlist + Queue) */}
      <form onSubmit={handleImportPlaylist} className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Import className="w-4 h-4 text-purple-400" />
              Playlist Text Importer
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Paste up to 20 song names (one per line, e.g. &ldquo;Kesariya - Arijit Singh&rdquo;) to build an instant playable mix.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-3">
            <input
              type="text"
              value={importTitle}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder="Playlist name (optional)"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
            />
            <button
              type="submit"
              disabled={importingList || !importText.trim()}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-bold text-white hover:opacity-95 transition disabled:opacity-50"
            >
              {importingList ? "Matching Songs..." : "Match & Build Playlist"}
            </button>
            {importStatus && <p className="text-xs text-[#1ED760]">{importStatus}</p>}
          </div>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={"Gulabi Sadi - Sanju Rathod\nKesariya - Arijit Singh\nBlinding Lights - The Weeknd"}
            className="lg:col-span-2 w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white placeholder:text-zinc-500"
          />
        </div>
      </form>

      {user && (
        <>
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
                Generate &amp; Save Mix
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
                          loading="lazy"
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
                      loading="lazy"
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
        </>
      )}
    </div>
  );
}
