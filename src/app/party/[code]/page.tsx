"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Check,
  Copy,
  Download,
  Flame,
  HeartHandshake,
  MessageCircle,
  Mic2,
  MonitorPlay,
  Music2,
  Pause,
  Play,
  Plus,
  QrCode,
  Radio,
  Search,
  Share2,
  SkipForward,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import { hasNonLatinScript, transliterateToRoman } from "@/lib/music/transliterate";
import { triggerFeedback } from "@/lib/audio/feedback";
import { computePartyRecap, exportPartyRecapStory } from "@/lib/party/recapExport";
import { recordPartyHistory, unlockBadge } from "@/lib/retention/badgesAndHistory";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import type { PartyReaction, PartySession, Track } from "@/types/music";

type OverlayParty = PartySession & {
  currentDedication?: { message: string; fromName: string; trackTitle: string } | null;
  skipVotesCount?: number;
};

function parsePartyLrc(synced: string | null): Array<{ time: number; text: string }> {
  if (!synced) return [];
  const lines: Array<{ time: number; text: string }> = [];
  for (const raw of synced.split("\n")) {
    const timestamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!timestamps.length) continue;
    const text = raw.replace(/\[(\d+):(\d+(?:\.\d+)?)\]/g, "").trim();
    if (!text) continue;
    for (const m of timestamps) {
      lines.push({ time: parseInt(m[1], 10) * 60 + parseFloat(m[2]), text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

export default function PartyRoomPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code || "").toUpperCase();
  const { user } = useAuth();
  const { playTrack, currentTrack, isPlaying, togglePlay, currentTime, youtubeAvailable } =
    usePlayer();

  const [party, setParty] = useState<OverlayParty | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [voterToken, setVoterToken] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [dedicationInput, setDedicationInput] = useState("");
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);

  const [qrModal, setQrModal] = useState<{ open: boolean; dataUrl: string; joinUrl: string }>({
    open: false,
    dataUrl: "",
    joinUrl: "",
  });
  const [recapModalOpen, setRecapModalOpen] = useState(false);
  const [exportingRecap, setExportingRecap] = useState(false);
  const [copied, setCopied] = useState(false);
  const [moodUpdating, setMoodUpdating] = useState(false);
  const [followDj, setFollowDj] = useState(false);

  const [crowdReactions, setCrowdReactions] = useState<PartyReaction[]>([]);
  const [roomLyricsSynced, setRoomLyricsSynced] = useState<string | null>(null);
  const [roomLyricsPlain, setRoomLyricsPlain] = useState<string | null>(null);
  const [romanizeKaraoke, setRomanizeKaraoke] = useState(true);
  const [karaokeOpen, setKaraokeOpen] = useState(true);
  const [antakshariTimerSec, setAntakshariTimerSec] = useState(15);
  const [homeQrUrl, setHomeQrUrl] = useState("");

  useEffect(() => {
    if (code) localStorage.setItem("vibeflow_active_party", code);
    fetch("/api/party/VIBE26/qr")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setHomeQrUrl(d.dataUrl);
      })
      .catch(() => {});
  }, [code]);

  useEffect(() => {
    let token = localStorage.getItem("vibeflow_guest_token");
    if (!token) {
      token = `guest-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem("vibeflow_guest_token", token);
    }
    setVoterToken(token);
    const savedName = localStorage.getItem("vibeflow_guest_name");
    if (savedName) setGuestName(savedName);
    else if (user?.fullName) setGuestName(user.fullName);
  }, [user]);

  const fetchParty = useCallback(async () => {
    try {
      const res = await fetch(`/api/party/${code}`, { cache: "no-store" });
      if (res.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setParty(data.party);
        if (Array.isArray(data.party?.reactions)) {
          setCrowdReactions(data.party.reactions);
        }
        setNotFound(false);
      }
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void fetchParty();
    const interval = setInterval(() => void fetchParty(), 3000);

    const supabase = createSupabaseBrowserClient();
    let channel: ReturnType<NonNullable<typeof supabase>["channel"]> | null = null;
    if (supabase) {
      channel = supabase
        .channel(`party-room-${code}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "shared_queues" }, () =>
          void fetchParty()
        )
        .on("postgres_changes", { event: "*", schema: "public", table: "party_sessions" }, () =>
          void fetchParty()
        )
        .on("postgres_changes", { event: "*", schema: "public", table: "votes" }, () =>
          void fetchParty()
        )
        .subscribe();
    }

    return () => {
      clearInterval(interval);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [code, fetchParty]);

  useEffect(() => {
    if (party?.code) {
      recordPartyHistory({
        code: party.code,
        title: party.title,
        mood: party.mood,
        hostName: party.hostName,
      });
    }
  }, [party?.code, party?.title, party?.mood, party?.hostName]);

  // 15-second Antakshari turn countdown
  useEffect(() => {
    if (!party?.antakshariMode) return;
    const tick = () => {
      const started = party.antakshariTurnStartedAt
        ? new Date(party.antakshariTurnStartedAt).getTime()
        : Date.now();
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setAntakshariTimerSec(Math.max(0, 15 - (elapsed % 16)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [party?.antakshariMode, party?.antakshariTurnStartedAt]);

  const sendPartyAction = async (payload: Record<string, unknown>) => {
    setQueueError(null);
    const res = await fetch(`/api/party/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        token: voterToken || user?.id || "guest",
        displayName: guestName || user?.fullName || "Party Guest",
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (data?.error) setQueueError(data.error);
      return null;
    }
    if (data?.party) {
      setParty(data.party);
      return data.party as OverlayParty;
    }
    return null;
  };

  const partyTrackId = party?.currentTrack?.id;
  const partyTrackTitle = party?.currentTrack?.title;
  const partyTrackArtist = party?.currentTrack?.artistName;
  const partyTrackAlbum = party?.currentTrack?.albumTitle;
  const partyTrackDuration = party?.currentTrack?.durationMs
    ? Math.round(party.currentTrack.durationMs / 1000)
    : 0;

  useEffect(() => {
    if (!partyTrackTitle || !partyTrackArtist) {
      setRoomLyricsSynced(null);
      setRoomLyricsPlain(null);
      return;
    }
    let cancelled = false;
    const sp = new URLSearchParams({
      title: partyTrackTitle,
      artist: partyTrackArtist,
      album: partyTrackAlbum || "",
    });
    if (partyTrackDuration > 35) sp.set("duration", String(partyTrackDuration));
    fetch(`/api/music/lyrics?${sp.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) {
          setRoomLyricsSynced(d.syncedLyrics || null);
          setRoomLyricsPlain(d.plainLyrics || null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [partyTrackId, partyTrackTitle, partyTrackArtist, partyTrackAlbum, partyTrackDuration]);

  const sendReaction = async (emoji: string) => {
    triggerFeedback("vote");
    const localBurst: PartyReaction = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      emoji,
      senderName: guestName || user?.fullName || "Guest",
      createdAt: new Date().toISOString(),
    };
    setCrowdReactions((prev) => [...prev.slice(-14), localBurst]);
    await sendPartyAction({ action: "react", emoji });
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    triggerFeedback("join");
    localStorage.setItem("vibeflow_guest_name", guestName.trim());
    await sendPartyAction({ action: "join", displayName: guestName.trim() });
  };

  const handleSearchSongs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(
        `/api/music/search?q=${encodeURIComponent(searchQuery.trim())}&limit=10`
      );
      const data = await res.json();
      setSearchResults(data.tracks || []);
    } finally {
      setSearching(false);
    }
  };

  const handleQueueSong = async (track: Track) => {
    triggerFeedback("vote");
    unlockBadge("crowd-curator");
    const ok = await sendPartyAction({
      action: "add_song",
      track,
      dedication: dedicationInput.trim() || undefined,
    });
    if (ok) {
      setDedicationInput("");
      if (party?.antakshariMode) unlockBadge("antakshari-champion");
    }
  };

  const handleSyncToSpeaker = useCallback(() => {
    if (!party?.currentTrack) return;
    if (currentTrack?.id === party.currentTrack.id) {
      togglePlay();
    } else {
      const fullQueue = [party.currentTrack, ...party.queue.map((q) => q.track)];
      const startSec =
        party.playbackMode === "hook_drop" ? party.currentTrack.hookStartSec : 0;
      playTrack(party.currentTrack, fullQueue, `party:${party.code}`, startSec);
    }
  }, [currentTrack?.id, party, playTrack, togglePlay]);

  useEffect(() => {
    if (!followDj || !party?.currentTrack) return;
    if (currentTrack?.id !== party.currentTrack.id) {
      const fullQueue = [party.currentTrack, ...party.queue.map((q) => q.track)];
      const startSec =
        party.playbackMode === "hook_drop" ? party.currentTrack.hookStartSec : 0;
      playTrack(party.currentTrack, fullQueue, `party:${party.code}`, startSec);
    }
  }, [followDj, party?.currentTrack, party?.queue, party?.playbackMode, party?.code, currentTrack?.id, playTrack]);

  const handleNextTrack = async () => {
    triggerFeedback("skip");
    const updated = await sendPartyAction({ action: "next" });
    if (updated?.currentTrack) {
      const startSec =
        updated.playbackMode === "hook_drop" ? updated.currentTrack.hookStartSec : 0;
      playTrack(
        updated.currentTrack,
        [updated.currentTrack, ...updated.queue.map((q) => q.track)],
        `party:${updated.code}`,
        startSec
      );
    }
  };

  const handleMoodSwitch = async (moodSlug: string) => {
    setMoodUpdating(true);
    try {
      const updated = await sendPartyAction({ action: "change_mood", mood: moodSlug });
      if (updated?.currentTrack) {
        playTrack(
          updated.currentTrack,
          [updated.currentTrack, ...updated.queue.map((q) => q.track)],
          `party:${updated.code}`
        );
      }
    } finally {
      setMoodUpdating(false);
    }
  };

  const openQrModal = async () => {
    const res = await fetch(`/api/party/${code}/qr`);
    if (res.ok) {
      const data = await res.json();
      setQrModal({ open: true, dataUrl: data.dataUrl, joinUrl: data.joinUrl });
    }
  };

  const copyRoomLink = () => {
    const url = `${window.location.origin}/party/${code}`;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleWhatsAppShare = () => {
    if (!party) return;
    const roomUrl = `${window.location.origin}/party/${code}`;
    const text = `🎶 ${party.hostName}'s ${party.title} — tap to join!\nAux ki ladai khatam: scan/tap to add songs & vote live 🔥\n${roomUrl} (Code: ${party.code})`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center text-zinc-400">
        Connecting to Party Room {code}...
      </div>
    );
  }

  if (notFound || !party) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="text-3xl font-bold text-white">Party Room Not Found</h1>
        <p className="text-zinc-400">
          Room code <span className="font-mono text-amber-300">{code}</span> does not exist or has
          ended.
        </p>
        <Link
          href="/party"
          className="inline-block px-6 py-3 rounded-full bg-[#ff6b2b] text-sm font-bold text-white"
        >
          Start a New Room
        </Link>
      </div>
    );
  }

  const moodMeta = PARTY_MOODS.find((m) => m.slug === party.mood) || PARTY_MOODS[0];
  const recapStats = computePartyRecap(party);
  const currentIsFull = Boolean(party.currentTrack?.isFullTrack || youtubeAvailable);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Top Room Header */}
      <div className="ticket-stub rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              LIVE ROOM • {party.code}
            </span>
            <span className="text-xs px-3 py-1 rounded-full bg-[#ff6b2b]/20 text-amber-200 border border-[#ff6b2b]/40">
              {moodMeta.emoji} {moodMeta.name}
            </span>
            <button
              onClick={() => void sendPartyAction({ action: "toggle_hook_mode" })}
              className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border transition ${
                party.playbackMode === "hook_drop"
                  ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                  : "bg-white/5 border-white/10 text-zinc-300"
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              {party.playbackMode === "hook_drop" ? "Hook / Drop Mode ON" : "Standard Mode"}
            </button>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">{party.title}</h1>
          <p className="text-sm text-zinc-400">
            Hosted by <span className="text-zinc-200 font-medium">{party.hostName}</span> •{" "}
            {party.atmospherePrompt || moodMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleWhatsAppShare}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#22c35e] text-black text-xs font-extrabold transition"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Invite
          </button>
          <button
            onClick={copyRoomLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? "Copied!" : "Copy Link"}
          </button>
          <button
            onClick={() => void openQrModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#ff6b2b] hover:bg-orange-500 text-xs font-bold text-white transition"
          >
            <QrCode className="w-4 h-4" />
            QR
          </button>
          <Link
            href={`/party/${code}/tv`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-300 hover:bg-amber-200 text-xs font-extrabold text-black transition"
          >
            <MonitorPlay className="w-4 h-4" />
            Host TV
          </Link>
          <button
            type="button"
            onClick={() => setRecapModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-amber-500/30 text-xs font-bold text-amber-200 transition"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            Party Recap
          </button>
        </div>
      </div>

      {/* Full-Screen Dedication Poster Banner */}
      {party.currentDedication && (
        <div className="ticket-stub rounded-3xl p-5 sm:p-6 marquee-glow text-center space-y-1.5">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#ff6b2b] flex items-center justify-center gap-1.5">
            <HeartHandshake className="w-4 h-4" />
            DEDICATION BY {party.currentDedication.fromName.toUpperCase()}
          </p>
          <p className="text-xl sm:text-2xl font-black text-white">
            &ldquo;{party.currentDedication.message}&rdquo;
          </p>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Deck, Antakshari, Karaoke, Host Playback Source */}
        <div className="lg:col-span-5 space-y-6">
          {/* Now Playing Deck */}
          <div className="ticket-stub rounded-3xl p-6 space-y-5 marquee-glow">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                Room Deck — Now Playing
              </span>
              <button
                type="button"
                onClick={() => setFollowDj((f) => !f)}
                className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold transition ${
                  followDj
                    ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                    : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
                }`}
              >
                {followDj ? "● Auto-Follow DJ ON" : "Auto-Follow DJ"}
              </button>
            </div>

            {party.currentTrack ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <img
                    src={party.currentTrack.artworkUrl || "/icon.svg"}
                    alt={`${party.currentTrack.title} album cover`}
                    className={`w-24 h-24 rounded-full object-cover border-2 border-[#ff6b2b]/60 shadow-xl ${
                      isPlaying && currentTrack?.id === party.currentTrack.id
                        ? "animate-[spin_12s_linear_infinite]"
                        : ""
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold text-white truncate">
                      {party.currentTrack.title}
                    </h2>
                    <p className="text-sm text-zinc-300 truncate">
                      {party.currentTrack.artistName}
                    </p>
                    <p className="text-xs text-zinc-400 mt-1 truncate">
                      {party.currentTrack.albumTitle} • {party.currentTrack.releaseYear} •{" "}
                      <span className={currentIsFull ? "text-emerald-300" : "text-amber-300"}>
                        {currentIsFull ? "Full Track" : "30s Preview Fallback"}
                      </span>
                    </p>
                  </div>
                </div>

                <AudioVisualizer
                  isPlaying={isPlaying && currentTrack?.id === party.currentTrack.id}
                  bars={32}
                  height={44}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleSyncToSpeaker}
                    className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-sm font-black text-white flex items-center justify-center gap-2 hover:opacity-95 transition"
                  >
                    {isPlaying && currentTrack?.id === party.currentTrack.id ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" /> Pause Room Audio
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" /> Play on Speaker
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => void handleNextTrack()}
                    className="px-3.5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1 transition"
                  >
                    <SkipForward className="w-4 h-4" />
                    Skip
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerFeedback("skip");
                      void sendPartyAction({ action: "vote_skip" });
                    }}
                    className="px-3 py-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-bold text-rose-200 transition"
                    title="Vote to skip this song"
                  >
                    Vote Skip ({party.skipVotesCount || 0})
                  </button>
                </div>

                {/* Live Crowd Emoji Reactions */}
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Crowd Pulse
                    </span>
                    <div className="flex items-center gap-1.5">
                      {["🔥", "🧡", "🎉", "🎤", "💃"].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => void sendReaction(emoji)}
                          className="w-8 h-8 rounded-full bg-white/5 hover:bg-[#ff6b2b]/25 hover:scale-110 border border-white/10 text-base flex items-center justify-center transition"
                          aria-label={`React ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                  {crowdReactions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-h-14 overflow-hidden">
                      {crowdReactions.slice(-8).map((r) => (
                        <span
                          key={r.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ff6b2b]/15 border border-[#ff6b2b]/35 text-[11px] text-amber-100 animate-pulse"
                        >
                          <span>{r.emoji}</span>
                          <span className="text-zinc-300">{r.senderName}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-400 py-6 text-center">
                Queue is empty. Search and add songs to keep the party rolling!
              </p>
            )}
          </div>

          {/* Host Playback Source Connect */}
          <div className="glass-panel rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Music2 className="w-4 h-4 text-[#ff6b2b]" />
                Host Speaker Source
              </h3>
              <span className="text-[11px] text-amber-300 font-semibold uppercase">
                {party.hostMusicProvider || "youtube"}
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Host plays full songs via their connected music player while VibeFlow runs the crowd queue &amp; votes; 30s previews act as instant fallback.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: "youtube", label: "YouTube Full" },
                  { id: "spotify", label: "Spotify App" },
                  { id: "apple", label: "Apple Music" },
                  { id: "preview", label: "30s Preview" },
                ] as const
              ).map((src) => {
                const active = (party.hostMusicProvider || "youtube") === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() =>
                      void sendPartyAction({
                        action: "set_host_provider",
                        hostMusicProvider: src.id,
                      })
                    }
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition ${
                      active
                        ? "bg-[#ff6b2b] border-[#ff6b2b] text-white"
                        : "bg-white/5 border-white/10 text-zinc-300 hover:text-white"
                    }`}
                  >
                    {src.label}
                  </button>
                );
              })}
            </div>
            {party.currentTrack && (party.hostMusicProvider === "spotify" || party.hostMusicProvider === "apple") && (
              <a
                href={
                  party.hostMusicProvider === "spotify"
                    ? `https://open.spotify.com/search/${encodeURIComponent(`${party.currentTrack.title} ${party.currentTrack.artistName}`)}`
                    : party.currentTrack.externalUrl
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1ED760] hover:underline"
              >
                Open current track full song in {party.hostMusicProvider === "spotify" ? "Spotify" : "Apple Music"} →
              </a>
            )}
          </div>

          {/* Antakshari Mode Panel */}
          <div className="ticket-stub rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Antakshari Mode
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Next song must start with the previous song&apos;s last letter
                </p>
              </div>
              <button
                type="button"
                onClick={() => void sendPartyAction({ action: "toggle_antakshari" })}
                className={`px-3.5 py-1.5 rounded-full text-xs font-black border transition ${
                  party.antakshariMode
                    ? "bg-[#ff6b2b] border-[#ff6b2b] text-white"
                    : "bg-white/5 border-white/15 text-zinc-300"
                }`}
              >
                {party.antakshariMode ? "ON" : "Turn ON"}
              </button>
            </div>

            {party.antakshariMode && (
              <div className="pt-2 border-t border-amber-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-[#ff6b2b] text-black font-black text-xl flex items-center justify-center">
                      {party.antakshariLetter || "A"}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">
                        Queue a song starting with &ldquo;{party.antakshariLetter || "A"}&rdquo;
                      </p>
                      <p className="text-[11px] text-amber-300 font-mono">
                        Turn timer: {antakshariTimerSec}s
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void sendPartyAction({ action: "antakshari_pass" })}
                    className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-zinc-200"
                  >
                    Stuck? Pass
                  </button>
                </div>

                {party.antakshariScores && Object.keys(party.antakshariScores).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(party.antakshariScores)
                      .sort((a, b) => b[1] - a[1])
                      .map(([name, pts]) => (
                        <span
                          key={name}
                          className="px-2.5 py-1 rounded-full bg-white/5 border border-amber-500/30 text-[11px] text-amber-200 font-semibold"
                        >
                          {name}: {pts} pts
                        </span>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Shared Group Karaoke */}
          {party.currentTrack && (roomLyricsSynced || roomLyricsPlain) && (
            <div className="glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setKaraokeOpen((o) => !o)}
                  className="text-sm font-bold text-white flex items-center gap-2"
                >
                  <Mic2 className="w-4 h-4 text-[#1ED760]" />
                  Group Karaoke Screen
                </button>
                {hasNonLatinScript(roomLyricsSynced || roomLyricsPlain || "") && (
                  <button
                    type="button"
                    onClick={() => setRomanizeKaraoke((v) => !v)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                      romanizeKaraoke
                        ? "bg-[#1ED760]/15 border-[#1ED760]/40 text-[#1ED760]"
                        : "bg-white/5 border-white/10 text-zinc-300"
                    }`}
                  >
                    {romanizeKaraoke ? "Hinglish / Roman ON" : "Original Script"}
                  </button>
                )}
              </div>
              {karaokeOpen && (
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {roomLyricsSynced ? (
                    (() => {
                      const lines = parsePartyLrc(roomLyricsSynced);
                      const effectiveSec =
                        currentTrack?.id === party.currentTrack.id
                          ? currentTime
                          : party.currentPositionSec;
                      let activeIdx = -1;
                      for (let i = 0; i < lines.length; i++) {
                        if (lines[i].time <= effectiveSec + 0.15) activeIdx = i;
                        else break;
                      }
                      return lines.map((line, i) => {
                        const isActive = i === activeIdx;
                        const roman =
                          romanizeKaraoke && hasNonLatinScript(line.text)
                            ? transliterateToRoman(line.text)
                            : "";
                        return (
                          <p
                            key={`${line.time}-${i}`}
                            className={`text-xs sm:text-sm px-2.5 py-1 rounded-lg transition ${
                              isActive
                                ? "bg-[#ff6b2b]/25 text-white font-bold"
                                : i < activeIdx
                                ? "text-zinc-500"
                                : "text-zinc-300"
                            }`}
                          >
                            {line.text}
                            {roman && (
                              <span className="block text-[11px] text-amber-300/80 font-normal">
                                {roman}
                              </span>
                            )}
                          </p>
                        );
                      });
                    })()
                  ) : (
                    <pre className="whitespace-pre-wrap font-sans text-xs text-zinc-300 leading-relaxed">
                      {roomLyricsPlain}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Mood Switcher */}
          <div className="glass-panel rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#ff6b2b]" />
                Change Room Vibe
              </h3>
              {moodUpdating && <span className="text-xs text-amber-300">Updating...</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {PARTY_MOODS.map((m) => (
                <button
                  key={m.slug}
                  disabled={moodUpdating}
                  onClick={() => void handleMoodSwitch(m.slug)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    party.mood === m.slug
                      ? "bg-[#ff6b2b]/25 border-[#ff6b2b] text-white"
                      : "bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  {m.emoji} {m.name}
                </button>
              ))}
            </div>
          </div>

          {/* Friends in Room */}
          <div className="glass-panel rounded-3xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-400" />
              Friends in Room ({party.participants.length})
            </h3>
            <form onSubmit={handleJoinSubmit} className="flex gap-2">
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Your party name..."
                className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white focus:border-[#ff6b2b] focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
              >
                Check In
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {party.participants.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-zinc-200"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  {p.displayName}
                  {p.role === "host" && (
                    <span className="text-[10px] text-amber-300 font-semibold">(DJ)</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Song Requests + Dedications + Fair-Queue + Viral Loop */}
        <div className="lg:col-span-7 space-y-6">
          {/* Add Songs to Queue */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white">Add Songs &amp; Dedications</h3>
            <form onSubmit={handleSearchSongs} className="space-y-2.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      party.antakshariMode
                        ? `Find a song starting with "${party.antakshariLetter || "A"}"...`
                        : "Search any song, artist, 90s hit, Punjabi banger..."
                    }
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#ff6b2b] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="px-5 py-2.5 rounded-xl bg-[#ff6b2b] hover:bg-orange-500 text-sm font-bold text-white transition"
                >
                  {searching ? "Finding..." : "Find"}
                </button>
              </div>
              <input
                type="text"
                maxLength={120}
                value={dedicationInput}
                onChange={(e) => setDedicationInput(e.target.value)}
                placeholder="Optional dedication note (e.g. For Riya's birthday 🎂)"
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-amber-500/20 text-xs text-amber-100 placeholder:text-zinc-500 focus:border-[#ff6b2b] focus:outline-none"
              />
            </form>

            {queueError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
                {queueError}
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="space-y-2 max-h-64 overflow-y-auto pt-2 border-t border-white/10">
                {searchResults.map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-3 p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.07]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={track.artworkUrl || "/icon.svg"}
                        alt={track.title}
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{track.title}</p>
                        <p className="text-xs text-zinc-400 truncate">
                          {track.artistName} • {track.releaseYear}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => void handleQueueSong(track)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#ff6b2b]/25 hover:bg-[#ff6b2b]/45 text-xs font-bold text-amber-200 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Queue
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fair-Queue Shared List */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Up Next — Fair-Queue &amp; Crowd Votes ({party.queue.length})
                </h3>
                <p className="text-xs text-zinc-400">
                  Votes promote favorites while round-robin keeps guests sharing the spotlight
                </p>
              </div>
            </div>

            {party.queue.length === 0 ? (
              <p className="text-sm text-zinc-400 py-8 text-center">
                No upcoming tracks in queue. Use the search bar above to add tracks!
              </p>
            ) : (
              <div className="space-y-2.5">
                {party.queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-amber-500/10 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="text-xs font-mono text-amber-400 w-5 text-center">
                        {idx + 1}
                      </span>
                      <img
                        src={item.track.artworkUrl || "/icon.svg"}
                        alt={`${item.track.title} artwork`}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {item.track.title}
                        </p>
                        <p className="text-xs text-zinc-400 truncate">
                          {item.track.artistName} • Added by {item.addedByName}
                        </p>
                        {item.dedication && (
                          <p className="text-[11px] text-amber-300 truncate">
                            💌 &ldquo;{item.dedication}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          triggerFeedback("vote");
                          void sendPartyAction({
                            action: "vote",
                            queueItemId: item.id,
                            delta: 1,
                          });
                        }}
                        className="p-2 rounded-lg bg-white/5 hover:bg-emerald-500/20 text-zinc-300 hover:text-emerald-300 transition"
                        title="Upvote"
                        aria-label={`Upvote ${item.track.title}`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>
                      <span className="min-w-[28px] text-center text-sm font-bold text-amber-300">
                        {item.votesCount}
                      </span>
                      <button
                        onClick={() => {
                          triggerFeedback("skip");
                          void sendPartyAction({
                            action: "vote",
                            queueItemId: item.id,
                            delta: -1,
                          });
                        }}
                        className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 transition"
                        title="Downvote"
                        aria-label={`Downvote ${item.track.title}`}
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() =>
                          void sendPartyAction({
                            action: "remove_queue_item",
                            queueItemId: item.id,
                          })
                        }
                        className="p-2 rounded-lg text-zinc-500 hover:text-rose-400 transition"
                        title="Remove from queue"
                        aria-label={`Remove ${item.track.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Viral Loop Footer Card on Guest Screen */}
          <div className="ticket-stub rounded-3xl p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-wider text-[#ff6b2b]">
                Start Your Own Room With VibeFlow
              </p>
              <p className="text-xs text-zinc-300">
                Enjoying No-Aux DJ control? Host your own Indian house party free under 10 seconds.
              </p>
              <Link
                href="/party"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300 hover:underline pt-1"
              >
                Create Your Room →
              </Link>
            </div>
            {homeQrUrl && (
              <img
                src={homeQrUrl}
                alt="Start your own VibeFlow room QR"
                className="w-16 h-16 rounded-xl bg-white p-1 shrink-0"
              />
            )}
          </div>
        </div>
      </div>

      {/* QR Code Invite Modal */}
      {qrModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="ticket-stub rounded-3xl p-6 max-w-sm w-full text-center space-y-4 relative">
            <button
              onClick={() => setQrModal((m) => ({ ...m, open: false }))}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 text-zinc-300 hover:text-white"
              aria-label="Close QR modal"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-xl font-black text-white">Scan to Join Party</h3>
            <p className="text-xs text-zinc-400">
              Room Code: <span className="font-mono font-bold text-amber-300">{party.code}</span>
            </p>
            {qrModal.dataUrl && (
              <img
                src={qrModal.dataUrl}
                alt={`QR code for party ${party.code}`}
                className="w-64 h-64 mx-auto rounded-2xl border border-amber-500/30 bg-white p-2"
              />
            )}
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="w-full py-2.5 rounded-full bg-[#25D366] text-black text-xs font-extrabold flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              Share Invite on WhatsApp
            </button>
          </div>
        </div>
      )}

      {/* 9:16 Party Recap Modal */}
      {recapModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="ticket-stub rounded-3xl p-6 max-w-md w-full space-y-4 relative marquee-glow">
            <button
              onClick={() => setRecapModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 text-zinc-300 hover:text-white"
              aria-label="Close party recap"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-[#ff6b2b]">
                End-of-Party Story Card (9:16)
              </span>
              <h3 className="text-2xl font-black text-white">{party.title}</h3>
              <p className="text-xs text-zinc-400">
                Hosted by {party.hostName} • {recapStats.guestCount} guests • {recapStats.totalVotes} votes
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-amber-500/20">
                <p className="text-[10px] font-bold uppercase text-amber-400">Top Crowd Song</p>
                <p className="text-sm font-bold text-white mt-0.5">{recapStats.topSong}</p>
              </div>
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-amber-500/20">
                <p className="text-[10px] font-bold uppercase text-amber-400">MVP Guest</p>
                <p className="text-sm font-bold text-white mt-0.5">{recapStats.mvpGuest}</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-amber-500/20">
                  <p className="text-[10px] font-bold uppercase text-amber-400">Most-Played Era</p>
                  <p className="text-sm font-bold text-white mt-0.5">{recapStats.mostPlayedEra}</p>
                </div>
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-amber-500/20">
                  <p className="text-[10px] font-bold uppercase text-amber-400">Most-Skipped</p>
                  <p className="text-xs font-bold text-white mt-0.5 truncate">
                    {recapStats.mostSkippedSong}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={exportingRecap}
              onClick={async () => {
                setExportingRecap(true);
                try {
                  await exportPartyRecapStory(party);
                } finally {
                  setExportingRecap(false);
                }
              }}
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-sm font-black text-white flex items-center justify-center gap-2 hover:opacity-95"
            >
              <Download className="w-4 h-4" />
              {exportingRecap ? "Generating 9:16 PNG..." : "Download 9:16 Story PNG"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
