"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  Flame,
  HelpCircle,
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
  ShieldAlert,
  SkipForward,
  Sliders,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Trophy,
  UserX,
  Users,
  X,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import { formatDisplayArtists } from "@/lib/music/metadataUtils";
import { hasNonLatinScript, transliterateToRoman } from "@/lib/music/transliterate";
import { triggerFeedback } from "@/lib/audio/feedback";
import { getSkipThreshold } from "@/lib/party/partyEngine";
import { usePartyRealtime } from "@/lib/party/usePartyRealtime";
import { computePartyRecap, exportPartyRecapStory } from "@/lib/party/recapExport";
import { trackGrowthEvent } from "@/lib/analytics/posthogClient";
import { recordPartyHistory, unlockBadge } from "@/lib/retention/badgesAndHistory";
import { AudioVisualizer } from "@/components/player/AudioVisualizer";
import { MoodIcon } from "@/components/icons/MoodIcon";
import type { DecadeSlug, PartyReaction, PartySession, Track } from "@/types/music";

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

export function PartyRoomClient({
  code: rawCode,
  mode = "room",
}: {
  code: string;
  mode?: "guest" | "room";
}) {
  const code = rawCode.toUpperCase();
  const { user } = useAuth();
  const {
    playTrack,
    currentTrack,
    isPlaying,
    togglePlay,
    currentTime,
    youtubeAvailable,
    spotifyConnected,
    connectSpotify,
    setCrossfadeSec,
    registerTrackEndedHandler,
  } = usePlayer();

  const [party, setParty] = useState<PartySession | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [bannedMsg, setBannedMsg] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [nicknameConfirmed, setNicknameConfirmed] = useState(false);
  const [voterToken, setVoterToken] = useState("");
  const [hostToken, setHostToken] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [partyFullOnly, setPartyFullOnly] = useState(true);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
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
  const [followDj, setFollowDj] = useState(mode === "room");

  const [crowdReactions, setCrowdReactions] = useState<PartyReaction[]>([]);
  const [roomLyricsSynced, setRoomLyricsSynced] = useState<string | null>(null);
  const [roomLyricsPlain, setRoomLyricsPlain] = useState<string | null>(null);
  const [romanizeKaraoke, setRomanizeKaraoke] = useState(true);
  const [karaokeOpen, setKaraokeOpen] = useState(true);
  const [antakshariTimerSec, setAntakshariTimerSec] = useState(15);
  const [homeQrUrl, setHomeQrUrl] = useState("");

  useEffect(() => {
    if (code) localStorage.setItem("vibeflow_active_party", code);
    fetch("/api/party/START/qr")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dataUrl?: string } | null) => {
        if (d?.dataUrl) setHomeQrUrl(d.dataUrl);
      })
      .catch(() => {});
  }, [code]);

  useEffect(() => {
    const timer = setTimeout(() => {
      let token = localStorage.getItem("vibeflow_guest_token");
      if (!token) {
        token = `guest-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem("vibeflow_guest_token", token);
      }
      setVoterToken(token);
      setHostToken(localStorage.getItem(`vibeflow_host_token_${code}`) || "");

      const savedName = localStorage.getItem("vibeflow_guest_name");
      if (savedName) {
        setGuestName(savedName);
        setNicknameConfirmed(true);
      } else if (user?.fullName) {
        setGuestName(user.fullName);
        setNicknameConfirmed(true);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [code, user]);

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

  const { broadcastSync, broadcastReaction } = usePartyRealtime({
    code,
    sessionId: party?.id,
    onRefresh: () => void fetchParty(),
    onReactionBurst: (rx) => {
      setCrowdReactions((prev) => [...prev.slice(-14), rx]);
    },
  });

  useEffect(() => {
    const initial = setTimeout(() => void fetchParty(), 0);
    const interval = setInterval(() => void fetchParty(), 4500);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [fetchParty]);

  useEffect(() => {
    if (party?.crossfadeSec !== undefined) {
      setCrossfadeSec(party.crossfadeSec);
    }
  }, [party?.crossfadeSec, setCrossfadeSec]);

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

  // 15-second Antakshari turn countdown (stops at 0s until next turn / pass)
  useEffect(() => {
    if (!party?.antakshariMode) return;
    const tick = () => {
      const started = party.antakshariTurnStartedAt
        ? new Date(party.antakshariTurnStartedAt).getTime()
        : Date.now();
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setAntakshariTimerSec(Math.max(0, 15 - elapsed));
    };
    const init = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, [party?.antakshariMode, party?.antakshariTurnStartedAt]);

  const isHost = Boolean(
    party &&
      (hostToken ||
        (user?.id && party.hostUserId === user.id) ||
        (!party.hostUserId && mode === "room"))
  );

  const sendPartyAction = async (payload: Record<string, unknown>) => {
    setQueueError(null);
    const res = await fetch(`/api/party/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        token: voterToken || user?.id || "guest",
        hostToken: hostToken || undefined,
        displayName: guestName || user?.fullName || "Party Guest",
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.status === 403 && data?.error?.toLowerCase().includes("removed")) {
      setBannedMsg(data.error);
      return null;
    }
    if (!res.ok) {
      if (data?.error) setQueueError(data.error);
      return null;
    }
    if (data?.party) {
      setParty(data.party);
      broadcastSync();
      return data.party as PartySession;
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

  const sendReaction = useCallback(
    async (emoji: string) => {
      triggerFeedback("vote");
      const localBurst: PartyReaction = {
        id: `local-${crypto.randomUUID()}`,
        emoji,
        senderName: guestName || user?.fullName || "Guest",
        createdAt: new Date().toISOString(),
      };
      setCrowdReactions((prev) => [...prev.slice(-14), localBurst]);
      broadcastReaction(localBurst);
      await sendPartyAction({ action: "react", emoji });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [guestName, user?.fullName]
  );

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    triggerFeedback("join");
    localStorage.setItem("vibeflow_guest_name", guestName.trim());
    const joined = await sendPartyAction({ action: "join", displayName: guestName.trim() });
    if (joined) {
      setNicknameConfirmed(true);
      trackGrowthEvent("guest_joined", { roomCode: code });
    }
  };

  const handleSearchSongs = async (e: React.FormEvent, overrideFullOnly?: boolean) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const useFull = overrideFullOnly !== undefined ? overrideFullOnly : partyFullOnly;
    setSearching(true);
    setSearchNotice(null);
    try {
      const sp = new URLSearchParams({
        q: searchQuery.trim(),
        limit: "12",
      });
      if (useFull) sp.set("fullOnly", "1");
      const res = await fetch(`/api/music/search?${sp.toString()}`);
      const data = await res.json();
      let list: Track[] = data.tracks || [];
      if (useFull && list.length === 0) {
        // Transparently fall back if no full-length stream is cached yet under current quota
        const fallbackRes = await fetch(
          `/api/music/search?q=${encodeURIComponent(searchQuery.trim())}&limit=12`
        );
        const fallbackData = await fallbackRes.json();
        list = fallbackData.tracks || [];
        if (list.length > 0) {
          setSearchNotice("No full stream matched under current quota — showing labelled 30s previews.");
        }
      }
      setSearchResults(list);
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
      trackGrowthEvent("song_added", {
        roomCode: code,
        hasDedication: Boolean(dedicationInput.trim()),
      });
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
    if (!followDj || !party?.currentTrack || mode === "guest") return;
    if (currentTrack?.id !== party.currentTrack.id) {
      const fullQueue = [party.currentTrack, ...party.queue.map((q) => q.track)];
      const startSec =
        party.playbackMode === "hook_drop" ? party.currentTrack.hookStartSec : 0;
      playTrack(party.currentTrack, fullQueue, `party:${party.code}`, startSec);
    }
  }, [
    followDj,
    mode,
    party?.currentTrack,
    party?.queue,
    party?.playbackMode,
    party?.code,
    currentTrack?.id,
    playTrack,
  ]);

  const handleNextTrack = useCallback(async () => {
    triggerFeedback("skip");
    const updated = await sendPartyAction({ action: "next" });
    if (updated?.currentTrack && mode !== "guest") {
      const startSec =
        updated.playbackMode === "hook_drop" ? updated.currentTrack.hookStartSec : 0;
      playTrack(
        updated.currentTrack,
        [updated.currentTrack, ...updated.queue.map((q) => q.track)],
        `party:${updated.code}`,
        startSec
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, playTrack]);

  useEffect(() => {
    if (mode !== "room" || !followDj) {
      registerTrackEndedHandler(null);
      return;
    }
    registerTrackEndedHandler(() => {
      void handleNextTrack();
    });
    return () => registerTrackEndedHandler(null);
  }, [followDj, handleNextTrack, mode, registerTrackEndedHandler]);

  const handleMoodSwitch = async (moodSlug: string) => {
    setMoodUpdating(true);
    try {
      const updated = await sendPartyAction({ action: "change_mood", mood: moodSlug });
      if (updated?.currentTrack && mode !== "guest") {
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
    const url = `${window.location.origin}/r/${code}`;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleWhatsAppShare = () => {
    if (!party) return;
    const roomUrl = `${window.location.origin}/r/${code}`;
    const text = `🎶 ${party.hostName}'s ${party.title} — tap to join!\nPass the vibe, not the cable: tap to queue songs & vote live 🔥\n${roomUrl} (Code: ${party.code})`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center text-zinc-400">
        Connecting to No-Aux Room {code}...
      </div>
    );
  }

  if (bannedMsg) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <ShieldAlert className="w-12 h-12 mx-auto text-rose-400" />
        <h1 className="text-2xl font-black text-white">Removed from Room</h1>
        <p className="text-zinc-400 text-sm">{bannedMsg}</p>
        <Link
          href="/party"
          className="inline-block px-6 py-3 rounded-full bg-[#ff6b2b] text-sm font-bold text-black"
        >
          Back to Party Hub
        </Link>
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
          className="inline-block px-6 py-3 rounded-full bg-[#ff6b2b] text-sm font-bold text-black"
        >
          Start a New Room
        </Link>
      </div>
    );
  }

  const moodMeta = PARTY_MOODS.find((m) => m.slug === party.mood) || PARTY_MOODS[0];
  const recapStats = computePartyRecap(party);
  const currentIsFull = Boolean(party.currentTrack?.isFullTrack || youtubeAvailable || spotifyConnected);
  const activeGuestsCount = party.participants.filter((p) => !p.isBanned && p.isOnline).length;
  const skipNeeded = getSkipThreshold(activeGuestsCount, party.skipThresholdPct || 40);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-7">
      {/* Guest Quick Nickname Gate on /r/[code] */}
      {mode === "guest" && !nicknameConfirmed && (
        <form
          onSubmit={handleJoinSubmit}
          className="ticket-stub rounded-3xl p-6 marquee-glow space-y-4 border-amber-400/50"
        >
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-[#ff6b2b]">
              NO APP INSTALL • NO LOGIN
            </span>
            <h2 className="text-2xl font-black text-white">
              Join {party.hostName}&apos;s {party.title}
            </h2>
            <p className="text-sm text-zinc-400">
              Pick a party nickname so your songs &amp; dedications show up on the TV screen.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              maxLength={32}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Your nickname (e.g., Aarav, Diya)"
              className="flex-1 px-4 py-3 rounded-2xl bg-black/50 border border-amber-500/30 text-white focus:border-[#ff6b2b] focus:outline-none"
            />
            <button
              type="submit"
              className="px-6 py-3 rounded-2xl bg-[#ff6b2b] hover:bg-[#ff7e47] text-black font-black text-sm shadow-lg"
            >
              Join Queue Now
            </button>
          </div>
        </form>
      )}

      {/* Top Room Header */}
      <div className="ticket-stub rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              {mode === "guest" ? `GUEST REMOTE • ${party.code}` : `LIVE ROOM • ${party.code}`}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ff6b2b]/20 border border-[#ff6b2b]/40 text-xs font-semibold text-amber-200">
              <MoodIcon mood={moodMeta.slug} className="w-3.5 h-3.5 text-[#ff6b2b]" />
              {moodMeta.name}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs text-zinc-200">
              <Users className="w-3.5 h-3.5 text-[#ff6b2b]" />
              {party.participants.length} in room
            </span>
            {party.antakshariMode && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-xs font-black text-amber-200">
                <Mic2 className="w-3.5 h-3.5 text-[#ff6b2b]" />
                Antakshari: &ldquo;{party.antakshariLetter || "A"}&rdquo; ({antakshariTimerSec > 0 ? `${antakshariTimerSec}s` : "Time up"})
                <button
                  type="button"
                  onClick={() => {
                    triggerFeedback("skip");
                    void sendPartyAction({ action: "antakshari_pass" });
                  }}
                  aria-label="Pass Antakshari turn"
                  className="ml-1 px-2 py-0.5 rounded-full bg-[#ff6b2b] text-black text-[10px] font-black hover:bg-[#ff7e47]"
                >
                  Pass
                </button>
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white">{party.title}</h1>
          <p className="text-sm text-zinc-400">
            Hosted by <span className="text-white font-semibold">{party.hostName}</span> • Host
            audio: <span className="uppercase text-amber-300">{party.hostMusicProvider || "youtube"}</span>{" "}
            {!currentIsFull && "(30s Preview Fallback)"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => void openQrModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-amber-500/20 text-xs font-semibold text-white transition"
          >
            <QrCode className="w-4 h-4 text-[#ff6b2b]" />
            QR Pass
          </button>

          <button
            onClick={handleWhatsAppShare}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-bold text-emerald-200 transition"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Invite
          </button>

          <button
            onClick={copyRoomLink}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? "Copied!" : "Copy Remote Link"}
          </button>

          <Link
            href={`/host/${party.code}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ff6b2b] hover:bg-[#ff7e47] text-xs font-black text-black transition"
          >
            <MonitorPlay className="w-4 h-4" />
            Host TV Display
          </Link>

          <button
            onClick={() => {
              setRecapModalOpen(true);
              if (isHost) void sendPartyAction({ action: "end_party" });
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-bold text-amber-200 transition"
          >
            <Trophy className="w-4 h-4" />
            9:16 Party Recap
          </button>
        </div>
      </div>

      {/* Host Music Source + Quick Switcher (Room Mode / Host Only) */}
      {isHost && mode === "room" && (
        <div className="glass-panel rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Host Speaker Output:
            </span>
            {(["youtube", "spotify", "preview"] as const).map((provider) => (
              <button
                key={provider}
                onClick={() =>
                  void sendPartyAction({
                    action: "set_host_provider",
                    hostMusicProvider: provider,
                  })
                }
                className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize border transition ${
                  (party.hostMusicProvider || "youtube") === provider
                    ? "bg-[#ff6b2b] text-black border-[#ff6b2b]"
                    : "bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10"
                }`}
              >
                {provider === "preview"
                  ? "30s Preview Fallback"
                  : provider === "spotify"
                  ? "Spotify Web SDK"
                  : "YouTube Full Player"}
              </button>
            ))}
            {party.hostMusicProvider === "spotify" && !spotifyConnected && (
              <button
                type="button"
                onClick={() => void connectSpotify()}
                className="px-3 py-1.5 rounded-full bg-emerald-500 text-black text-xs font-black"
              >
                Connect Spotify Premium
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              onClick={() => {
                if (!party.antakshariMode) {
                  trackGrowthEvent("game_started", { game: "antakshari", roomCode: code });
                }
                void sendPartyAction({ action: "toggle_antakshari" });
              }}
              className={`px-3.5 py-1.5 rounded-full font-bold border transition ${
                party.antakshariMode
                  ? "bg-amber-400 text-black border-amber-300"
                  : "bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10"
              }`}
            >
              <Mic2 className="w-3.5 h-3.5 inline mr-1" />
              {party.antakshariMode ? "Antakshari: ON" : "Start Antakshari"}
            </button>
            <button
              onClick={() => {
                if (party.guessEra?.status !== "active") {
                  trackGrowthEvent("game_started", { game: "guess_era", roomCode: code });
                }
                void sendPartyAction({
                  action:
                    party.guessEra?.status === "active" ? "guess_era_reveal" : "guess_era_start",
                });
              }}
              className={`px-3.5 py-1.5 rounded-full font-bold border transition ${
                party.guessEra?.status === "active"
                  ? "bg-[#ff6b2b] text-black border-[#ff6b2b]"
                  : "bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10"
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 inline mr-1" />
              {party.guessEra?.status === "active"
                ? "Reveal Era Answer"
                : "Play Guess the Era"}
            </button>
            <label className="inline-flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={followDj}
                onChange={(e) => setFollowDj(e.target.checked)}
                className="accent-[#ff6b2b]"
              />
              Auto-sync Host Speaker
            </label>
          </div>
        </div>
      )}

      {/* Between-Song Interactive Guess the Era Game Card */}
      {party.guessEra && party.guessEra.status !== "idle" && (
        <div className="ticket-stub rounded-3xl p-5 sm:p-6 border-amber-400/50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#ff6b2b]" />
              <h2 className="text-lg font-black text-white">Guess the Era Trivia</h2>
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              {party.guessEra.status === "revealed"
                ? `Answer: ${party.guessEra.correctDecade}`
                : "Tap the decade this track belongs to (+15 pts)"}
            </span>
          </div>
          <p className="text-sm text-zinc-300 font-semibold">{party.guessEra.questionTitle}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {party.guessEra.options.map((opt) => {
              const chosen = party.guessEra?.guesses[guestName || "Guest"] === opt;
              const isAnswer =
                party.guessEra?.status === "revealed" && opt === party.guessEra.correctDecade;
              return (
                <button
                  key={opt}
                  disabled={party.guessEra?.status !== "active"}
                  onClick={() => {
                    triggerFeedback("vote");
                    void sendPartyAction({ action: "guess_era_guess", decade: opt as DecadeSlug });
                  }}
                  className={`py-2.5 px-3 rounded-2xl text-xs font-black border transition ${
                    isAnswer
                      ? "bg-emerald-500 text-black border-emerald-300"
                      : chosen
                      ? "bg-[#ff6b2b] text-black border-[#ff6b2b]"
                      : "bg-white/5 hover:bg-white/10 text-white border-white/15"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Dedicated Full-Screen Poster Banner */}
      {party.currentDedication && (
        <div className="ticket-stub rounded-3xl p-6 text-center space-y-1.5 border-[#ff6b2b]/50 marquee-glow">
          <p className="text-xs font-black uppercase tracking-widest text-[#ff6b2b]">
            LIVE DEDICATION • FROM {party.currentDedication.fromName.toUpperCase()}
          </p>
          <p className="text-xl sm:text-3xl font-black text-white">
            &ldquo;{party.currentDedication.message}&rdquo;
          </p>
          <p className="text-xs text-amber-300">
            Dedicated with {party.currentDedication.trackTitle}
          </p>
        </div>
      )}

      {/* Main Split: Now Playing + Add Song vs Fair Queue + Games + Moderation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-6">
          {/* Now Playing Deck */}
          <div className="ticket-stub rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b]">
                Now Spinning on Speaker
              </span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  currentIsFull
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                }`}
              >
                {currentIsFull ? "Full Track Stream" : "30s Preview Fallback"}
              </span>
            </div>

            {party.currentTrack ? (
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="relative shrink-0">
                  <img
                    src={party.currentTrack.artworkUrl || "/icon.svg"}
                    alt={party.currentTrack.title}
                    className={`w-28 h-28 rounded-full object-cover border-2 border-[#ff6b2b]/60 shadow-xl ${
                      party.isPlaying || isPlaying
                        ? "motion-safe:animate-[spin_12s_linear_infinite]"
                        : ""
                    }`}
                  />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-5 h-5 rounded-full bg-[#0b0908] border border-amber-400" />
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left space-y-1.5">
                  <h2 className="text-xl font-black text-white truncate">
                    {party.currentTrack.title}
                  </h2>
                  <p className="text-sm text-amber-200 truncate">
                    {formatDisplayArtists(party.currentTrack.artistName)}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {party.currentTrack.albumTitle} • {party.currentTrack.releaseYear}
                  </p>

                  <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-2">
                    {mode !== "guest" && (
                      <button
                        onClick={handleSyncToSpeaker}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] text-xs font-black text-black"
                      >
                        {currentTrack?.id === party.currentTrack.id && isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        {currentTrack?.id === party.currentTrack.id && isPlaying
                          ? "Pause Speaker"
                          : "Play on Host Speaker"}
                      </button>
                    )}

                    {isHost && mode !== "guest" && (
                      <button
                        onClick={() => void handleNextTrack()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Skip Track
                      </button>
                    )}

                    <button
                      onClick={() => {
                        triggerFeedback("skip");
                        const willPass = (party.skipVotesCount || 0) + 1 >= skipNeeded;
                        if (willPass) {
                          trackGrowthEvent("skip_passed", { roomCode: code });
                        }
                        void sendPartyAction({ action: "vote_skip" });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-bold text-rose-200"
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                      Vote Skip ({party.skipVotesCount || 0}/{skipNeeded})
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-400">
                Queue is empty. Search and add any song below!
              </p>
            )}

            <AudioVisualizer isPlaying={party.isPlaying} bars={28} height={36} />

            {/* Live Reactions Bar */}
            <div className="pt-2 border-t border-amber-500/15 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  React Live to TV Screen
                </span>
                <div className="flex items-center gap-1.5">
                  {["🔥", "💃", "🕺", "❤️", "🎉", "🥂"].map((emoji) => (
                    <button
                      key={emoji}
                      aria-label={`React with ${emoji}`}
                      onClick={() => void sendReaction(emoji)}
                      className="min-w-[40px] min-h-[40px] px-2.5 py-1 rounded-full bg-white/5 hover:bg-[#ff6b2b]/25 border border-white/10 text-base transition active:scale-90"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
              {crowdReactions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {crowdReactions.slice(-8).map((r) => (
                    <span
                      key={r.id}
                      className="px-2.5 py-0.5 rounded-full bg-[#ff6b2b]/20 text-xs text-amber-200 font-semibold animate-pulse"
                    >
                      {r.emoji} {r.senderName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Search & Queue Songs + Dedication */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Search className="w-5 h-5 text-[#ff6b2b]" />
              Add Song &amp; Dedication
              {party.antakshariMode && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-black">
                  Must start with &ldquo;{party.antakshariLetter || "A"}&rdquo;
                </span>
              )}
            </h2>

            {queueError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
                {queueError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  localStorage.setItem("vibeflow_guest_name", e.target.value);
                }}
                placeholder="Your nickname"
                className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white focus:border-[#ff6b2b] focus:outline-none"
              />
              <input
                type="text"
                value={dedicationInput}
                onChange={(e) => setDedicationInput(e.target.value)}
                maxLength={100}
                placeholder="Dedication note for TV screen (optional)"
                className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white focus:border-[#ff6b2b] focus:outline-none"
              />
            </div>

            <form onSubmit={(e) => void handleSearchSongs(e)} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    party.antakshariMode
                      ? `Search a song starting with '${party.antakshariLetter || "A"}'...`
                      : "Search Hindi, Punjabi, Marathi, English songs..."
                  }
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:border-[#ff6b2b] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#ff6b2b] hover:bg-[#ff7e47] text-sm font-black text-black disabled:opacity-50"
                >
                  {searching ? "..." : "Find"}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={partyFullOnly}
                    onChange={(e) => setPartyFullOnly(e.target.checked)}
                    className="accent-[#ff6b2b] w-4 h-4"
                  />
                  <span>Full tracks only</span>
                </label>
                {searchNotice && <span className="text-amber-300">{searchNotice}</span>}
              </div>
            </form>

            {searchResults.length > 0 && (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {searchResults.map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/5 border border-white/10"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={track.artworkUrl || "/icon.svg"}
                        alt={track.title}
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{track.title}</p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {formatDisplayArtists(track.artistName)} • {track.releaseYear}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => void handleQueueSong(track)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ff6b2b]/20 hover:bg-[#ff6b2b] hover:text-black text-amber-200 text-xs font-bold transition shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Queue
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Mood & Vibe Shifter (Host Only) */}
          {isHost && mode === "room" && (
            <div className="glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#ff6b2b]" />
                  Instant Room Mood Pack
                </h3>
                {moodUpdating && <span className="text-xs text-amber-300">Refreshing queue...</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                {PARTY_MOODS.slice(0, 10).map((m) => (
                  <button
                    key={m.slug}
                    disabled={moodUpdating}
                    onClick={() => void handleMoodSwitch(m.slug)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      party.mood === m.slug
                        ? "bg-[#ff6b2b] text-black border-[#ff6b2b] font-bold"
                        : "bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10"
                    }`}
                  >
                    <MoodIcon mood={m.slug} className="w-3.5 h-3.5" />
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Fair-Queue Voting + Karaoke + Host Controls + Viral Promo */}
        <div className="lg:col-span-6 space-y-6">
          {/* Fair Queue */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <Flame className="w-5 h-5 text-[#ff6b2b]" />
                  Live Fair Queue ({party.queue.length})
                </h2>
                <p className="text-xs text-zinc-400">
                  Votes move songs up • Round-robin prevents queue hogging
                </p>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1" role="list" aria-label="Live party queue">
              {party.queue.map((item, idx) => (
                <div
                  key={item.id}
                  role="listitem"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                    }
                  }}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] border border-amber-500/15 focus:outline-none focus:ring-2 focus:ring-[#ff6b2b]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-mono font-black text-amber-400 w-5 text-center shrink-0">
                      #{idx + 1}
                    </span>
                    <img
                      src={item.track.artworkUrl || "/icon.svg"}
                      alt={item.track.title}
                      className="w-11 h-11 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.track.title}</p>
                      <p className="text-xs text-zinc-400 truncate">
                        {formatDisplayArtists(item.track.artistName)} • by{" "}
                        <span className="text-amber-300">{item.addedByName}</span>
                      </p>
                      {item.dedication && (
                        <p className="text-[11px] text-[#ff6b2b] truncate mt-0.5">
                          Dedication: &ldquo;{item.dedication}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        triggerFeedback("vote");
                        trackGrowthEvent("vote_cast", { roomCode: code });
                        void sendPartyAction({
                          action: "vote",
                          queueItemId: item.id,
                          delta: 1,
                        });
                      }}
                      aria-label={`Upvote ${item.track.title}, current votes ${item.votesCount}`}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-full bg-[#ff6b2b]/15 hover:bg-[#ff6b2b] hover:text-black text-amber-200 border border-[#ff6b2b]/40 text-xs font-black transition"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      {item.votesCount}
                    </button>
                    {isHost && (
                      <button
                        onClick={() =>
                          void sendPartyAction({
                            action: "remove_queue_item",
                            queueItemId: item.id,
                          })
                        }
                        aria-label={`Remove ${item.track.title} from queue`}
                        title="Remove from queue"
                        className="p-2 rounded-full bg-white/5 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Room Settings + Guest Moderation (Host Console) */}
          {isHost && mode === "room" && (
            <div className="glass-panel rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#ff6b2b]" />
                  Host Mix &amp; Guest Moderation
                </h3>
                <span className="text-xs text-zinc-400">
                  Crossfade: {party.crossfadeSec ?? 4}s • Skip at {party.skipThresholdPct ?? 40}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-zinc-400">Crossfade (0–12s)</span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={party.crossfadeSec ?? 4}
                    onChange={(e) =>
                      void sendPartyAction({
                        action: "update_settings",
                        crossfadeSec: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#ff6b2b]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Skip Threshold (20–90%)</span>
                  <input
                    type="range"
                    min={20}
                    max={90}
                    step={10}
                    value={party.skipThresholdPct ?? 40}
                    onChange={(e) =>
                      void sendPartyAction({
                        action: "update_settings",
                        skipThresholdPct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#ff6b2b]"
                  />
                </label>
              </div>

              {party.participants.filter((p) => p.role !== "host").length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Connected Guests
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {party.participants
                      .filter((p) => p.role !== "host")
                      .map((g) => (
                        <div
                          key={g.id}
                          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-zinc-200"
                        >
                          <span>{g.displayName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void sendPartyAction({ action: "kick_guest", participantId: g.id })
                            }
                            title={`Kick ${g.displayName} (temporary)`}
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/35"
                          >
                            Kick
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void sendPartyAction({ action: "ban_guest", participantId: g.id })
                            }
                            title={`Ban device for ${g.displayName}`}
                            className="text-rose-400 hover:text-rose-300"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Live Room Karaoke Lyrics */}
          <div className="glass-panel rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setKaraokeOpen((v) => !v)}
                className="text-sm font-black text-white flex items-center gap-2"
              >
                <Music2 className="w-4 h-4 text-[#ff6b2b]" />
                Sing-Along Room Lyrics {karaokeOpen ? "▾" : "▸"}
              </button>
              <button
                onClick={() => setRomanizeKaraoke((r) => !r)}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                  romanizeKaraoke
                    ? "bg-[#ff6b2b]/20 border-[#ff6b2b] text-amber-200"
                    : "bg-white/5 border-white/10 text-zinc-400"
                }`}
              >
                ABC Roman Hinglish
              </button>
            </div>
            {karaokeOpen && (
              <div className="max-h-44 overflow-y-auto space-y-1.5 text-sm pr-1">
                {roomLyricsSynced ? (
                  parsePartyLrc(roomLyricsSynced).map((line, i, arr) => {
                    const nextLine = arr[i + 1];
                    const active =
                      currentTime >= line.time && (!nextLine || currentTime < nextLine.time);
                    const text =
                      romanizeKaraoke && hasNonLatinScript(line.text)
                        ? transliterateToRoman(line.text)
                        : line.text;
                    return (
                      <p
                        key={`${line.time}-${i}`}
                        className={`transition ${
                          active ? "text-[#ff6b2b] font-bold" : "text-zinc-400"
                        }`}
                      >
                        {text}
                      </p>
                    );
                  })
                ) : roomLyricsPlain ? (
                  <p className="text-xs text-zinc-400 whitespace-pre-line">
                    {romanizeKaraoke && hasNonLatinScript(roomLyricsPlain)
                      ? transliterateToRoman(roomLyricsPlain)
                      : roomLyricsPlain}
                  </p>
                ) : (
                  <p className="text-xs text-zinc-500">
                    Lyrics load automatically when a track plays on the host speaker.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Viral Loop CTA on Guest Join & Host Pages */}
          <div className="ticket-stub rounded-3xl p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-[#ff6b2b]">
                Host Next Weekend
              </span>
              <h3 className="text-base font-black text-white">
                Start your own room with VibeFlow
              </h3>
              <p className="text-xs text-zinc-400">
                Free in 10 seconds • No login required for guests
              </p>
              <Link
                href="/party"
                className="inline-flex items-center gap-1 text-xs font-black text-amber-300 hover:underline pt-1"
              >
                Launch a Room →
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

      {/* QR Invite Modal */}
      {qrModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ticket-stub rounded-3xl p-6 max-w-sm w-full text-center space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b]">
                NO-AUX PASS • {party.code}
              </span>
              <button
                onClick={() => setQrModal((q) => ({ ...q, open: false }))}
                className="p-1.5 rounded-full bg-white/10 text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={qrModal.dataUrl}
              alt={`Join Room ${party.code} QR`}
              className="w-56 h-56 mx-auto rounded-2xl bg-white p-2"
            />
            <p className="text-xs text-zinc-400 break-all">{qrModal.joinUrl}</p>
            <button
              onClick={handleWhatsAppShare}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-xs"
            >
              Share on WhatsApp
            </button>
          </div>
        </div>
      )}

      {/* 9:16 Party Recap Modal */}
      {recapModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ticket-stub rounded-3xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b] flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                9:16 PARTY RECAP
              </span>
              <button
                onClick={() => setRecapModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="p-3 rounded-2xl bg-white/5 border border-amber-500/20">
                <p className="text-[11px] font-bold text-[#ff6b2b] uppercase">Top Song</p>
                <p className="font-black text-white">{recapStats.topSong}</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-white/5 border border-amber-500/20">
                  <p className="text-[11px] font-bold text-[#ff6b2b] uppercase">MVP Guest</p>
                  <p className="font-bold text-white">{recapStats.mvpGuest}</p>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-amber-500/20">
                  <p className="text-[11px] font-bold text-[#ff6b2b] uppercase">Most-Played Era</p>
                  <p className="font-bold text-white">{recapStats.mostPlayedEra}</p>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/5 border border-amber-500/20">
                <p className="text-[11px] font-bold text-[#ff6b2b] uppercase">Most-Skipped</p>
                <p className="font-semibold text-zinc-200">{recapStats.mostSkippedSong}</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                disabled={exportingRecap}
                onClick={async () => {
                  setExportingRecap(true);
                  try {
                    const blob = await exportPartyRecapStory(party);
                    if (blob) {
                      trackGrowthEvent("recap_shared", { roomCode: party.code, channel: "png" });
                    }
                  } finally {
                    setExportingRecap(false);
                  }
                }}
                className="flex-1 py-3 rounded-2xl bg-[#ff6b2b] hover:bg-[#ff7e47] text-black font-black text-sm flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                {exportingRecap ? "Rendering Story..." : "Download 9:16 Card"}
              </button>
              <a
                href={`/api/party/${party.code}/recap-og`}
                target="_blank"
                rel="noreferrer"
                onClick={() =>
                  trackGrowthEvent("recap_shared", { roomCode: party.code, channel: "og_image" })
                }
                className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-amber-200 font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4 text-[#ff6b2b]" />
                9:16 Poster
              </a>
              <button
                type="button"
                onClick={() => {
                  const summary = `🎉 ${party.title} Recap (VibeFlow)\n🏆 Top Song: ${recapStats.topSong}\n👑 MVP Guest: ${recapStats.mvpGuest}\n📼 Top Era: ${recapStats.mostPlayedEra}\n⏭ Most Skipped: ${recapStats.mostSkippedSong}\n🖼 Poster: ${window.location.origin}/api/party/${party.code}/recap-og\n\nStart your own room: ${window.location.origin}/party`;
                  trackGrowthEvent("recap_shared", { roomCode: party.code, channel: "whatsapp" });
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(summary)}`,
                    "_blank",
                    "noopener,noreferrer"
                  );
                }}
                className="px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-sm flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
