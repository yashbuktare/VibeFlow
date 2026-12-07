"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Disc3,
  Flame,
  Radio,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  Zap,
} from "lucide-react";
import { DECADES, LANGUAGES, PARTY_MOODS } from "@/lib/music/taxonomy";
import {
  deleteRoomTemplate,
  listRoomTemplates,
  saveRoomTemplate,
  type SavedRoomTemplate,
} from "@/lib/retention/badgesAndHistory";
import { triggerFeedback } from "@/lib/audio/feedback";
import { trackGrowthEvent } from "@/lib/analytics/posthogClient";
import { MoodIcon } from "@/components/icons/MoodIcon";
import { useAuth } from "@/context/AuthContext";
import type { PartyMoodSlug, PartySession } from "@/types/music";

function PartyHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const initialMood = (searchParams.get("mood") as PartyMoodSlug) || "house-party";
  const [selectedMood, setSelectedMood] = useState<PartyMoodSlug>(initialMood);
  const [title, setTitle] = useState("Friday Night House Party");
  const [hostName, setHostName] = useState("");
  const [atmospherePrompt, setAtmospherePrompt] = useState("");
  const [language, setLanguage] = useState("");
  const [decade, setDecade] = useState("");
  const [playbackMode, setPlaybackMode] = useState<"hook_drop" | "full">("hook_drop");
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeParties, setActiveParties] = useState<PartySession[]>([]);
  const [templates, setTemplates] = useState<SavedRoomTemplate[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setTemplates(listRoomTemplates()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (user?.fullName && !hostName) {
      const t = setTimeout(() => setHostName(user.fullName), 0);
      return () => clearTimeout(t);
    }
  }, [user, hostName]);

  useEffect(() => {
    fetch("/api/party")
      .then((r) => r.json())
      .then((data) => setActiveParties(data.parties || []))
      .catch(() => {});
  }, []);

  const handleCreateParty = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerFeedback("join");
    setCreating(true);
    setError(null);
    const startMs = Date.now();
    try {
      const res = await fetch("/api/party", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || "VibeFlow Party",
          hostName: hostName.trim() || user?.fullName || "DJ Host",
          mood: selectedMood,
          atmospherePrompt: atmospherePrompt.trim(),
          language,
          decade,
          playbackMode,
          timeToFirstRoomMs: Math.max(400, Date.now() - startMs + 900),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create party session.");
        return;
      }
      if (data.hostToken && data.party?.code) {
        localStorage.setItem(`vibeflow_host_token_${data.party.code}`, data.hostToken);
      }
      trackGrowthEvent("room_created", { mood: selectedMood });
      router.push(`/party/${data.party.code}`);
    } catch {
      setError("Network error while creating party room.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (!cleaned) return;
    router.push(`/r/${cleaned}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ff6b2b]/15 border border-[#ff6b2b]/35 text-xs font-semibold text-amber-200">
            <Radio className="w-3.5 h-3.5 animate-pulse text-[#ff6b2b]" />
            Collaborative No-Aux Party Mode
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            Launch a Live Party Room
          </h1>
          <p className="text-zinc-400 text-base">
            Pick a mood or describe your room’s atmosphere. VibeFlow builds an instant crowd-ready
            set, generates a shareable link & QR code, and lets friends add songs and vote live.
          </p>
        </div>

        {/* Join by Code Box */}
        <form
          onSubmit={handleJoinCode}
          className="glass-panel rounded-2xl p-3 flex items-center gap-2 w-full lg:w-auto"
        >
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Enter 6-digit Room Code"
            maxLength={10}
            className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm font-mono uppercase tracking-widest text-white placeholder:text-zinc-500 placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:border-[#ff6b2b] w-full sm:w-56"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition shrink-0"
          >
            Join Room
          </button>
        </form>
      </div>

      {/* Main Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form onSubmit={handleCreateParty} className="lg:col-span-8 glass-panel rounded-3xl p-6 sm:p-8 space-y-7">
          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {/* Step 1: Select Mood / Occasion Pack */}
          <div className="space-y-3">
            <label className="text-sm font-semibold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#ff6b2b]" />
              1. Choose Party Mood or Occasion Pack
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PARTY_MOODS.map((mood) => {
                const active = selectedMood === mood.slug;
                return (
                  <button
                    type="button"
                    key={mood.slug}
                    onClick={() => {
                      setSelectedMood(mood.slug);
                      setPlaybackMode(mood.defaultHookMode ? "hook_drop" : "full");
                      setTitle(`${mood.name} Session`);
                    }}
                    className={`p-3 rounded-2xl text-left border transition ${
                      active
                        ? "bg-gradient-to-br from-[#ff6b2b]/35 to-amber-500/25 border-[#ff6b2b] shadow-lg shadow-orange-600/20"
                        : "bg-white/[0.03] border-white/10 hover:bg-white/[0.07]"
                    }`}
                  >
                    <MoodIcon mood={mood.slug} className="w-5 h-5 text-[#ff6b2b]" />
                    <div className="text-xs font-bold text-white mt-2">{mood.name}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">{mood.energy}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Room Details & Custom Atmosphere */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Party Room Name
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white focus:border-[#ff6b2b] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Host / DJ Name
              </label>
              <input
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white focus:border-[#ff6b2b] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-[#ff6b2b]" />
              Describe the Atmosphere (Optional AI Queue Steering)
            </label>
            <input
              type="text"
              value={atmospherePrompt}
              onChange={(e) => setAtmospherePrompt(e.target.value)}
              placeholder="e.g., Rooftop Delhi party with 2000s Bollywood + Diljit + AP Dhillon"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#ff6b2b] focus:outline-none"
            />
          </div>

          {/* Step 3: Era, Language & Drop Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Language Focus
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl bg-[#0e0e18] border border-white/10 px-3 py-3 text-sm text-white focus:border-[#ff6b2b] focus:outline-none"
              >
                <option value="">All Languages (Mix)</option>
                {LANGUAGES.map((l) => (
                  <option key={l.slug} value={l.slug}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Decade Focus
              </label>
              <select
                value={decade}
                onChange={(e) => setDecade(e.target.value)}
                className="w-full rounded-xl bg-[#0e0e18] border border-white/10 px-3 py-3 text-sm text-white focus:border-[#ff6b2b] focus:outline-none"
              >
                <option value="">1930 – 2026 (All Cinema Eras)</option>
                {DECADES.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.label} ({d.shortLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                No-Aux DJ Mode
              </label>
              <button
                type="button"
                onClick={() =>
                  setPlaybackMode((m) => (m === "hook_drop" ? "full" : "hook_drop"))
                }
                className={`w-full rounded-xl px-3 py-3 text-sm font-semibold border flex items-center justify-center gap-2 transition ${
                  playbackMode === "hook_drop"
                    ? "bg-[#ff6b2b]/20 border-[#ff6b2b] text-amber-200"
                    : "bg-white/5 border-white/10 text-zinc-300"
                }`}
              >
                <Zap className="w-4 h-4 text-[#ff6b2b]" />
                {playbackMode === "hook_drop" ? "Hook / Drop Mode" : "Standard Playback"}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              disabled={creating}
              className="flex-1 py-4 rounded-2xl bg-gradient-to-r from-[#ff6b2b] to-amber-500 text-white font-black text-base shadow-xl shadow-orange-600/25 hover:opacity-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-5 h-5" />
              {creating ? "Generating Live Queue & Room..." : "Start a Room & Generate Queue"}
            </button>
            <button
              type="button"
              onClick={() =>
                setTemplates(
                  saveRoomTemplate({
                    title: title.trim() || "Saved Party Pack",
                    mood: selectedMood,
                    atmospherePrompt: atmospherePrompt.trim(),
                    language,
                    decade,
                    playbackMode,
                  })
                )
              }
              className="px-5 py-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-amber-500/25 text-sm font-bold text-amber-200 inline-flex items-center justify-center gap-2 transition"
            >
              <Bookmark className="w-4 h-4" />
              Save Template
            </button>
          </div>

          {templates.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Saved Room Templates
              </p>
              <div className="flex flex-wrap gap-2">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-amber-500/25 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(tpl.title);
                        setSelectedMood(tpl.mood);
                        setAtmospherePrompt(tpl.atmospherePrompt);
                        setLanguage(tpl.language);
                        setDecade(tpl.decade);
                        setPlaybackMode(tpl.playbackMode);
                      }}
                      className="font-semibold text-amber-200 hover:text-white"
                    >
                      {tpl.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplates(deleteRoomTemplate(tpl.id))}
                      className="text-zinc-400 hover:text-rose-400"
                      aria-label={`Delete template ${tpl.title}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        {/* Active Live Parties Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#ff6b2b]" />
                Active Party Rooms
              </h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {activeParties.length} Live
              </span>
            </div>

            {activeParties.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-5 text-center space-y-2">
                <Disc3 className="w-8 h-8 text-zinc-500 mx-auto" />
                <p className="text-sm text-zinc-400">
                  No active rooms yet. Start the first party on the left!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeParties.map((party) => (
                  <Link
                    key={party.id}
                    href={`/party/${party.code}`}
                    className="block rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 p-4 transition group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#ff6b2b]/20 text-amber-300">
                        {party.code}
                      </span>
                      <span className="text-xs text-zinc-400">
                        {party.participants.length} joined • {party.queue.length} queued
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white mt-2 group-hover:text-[#ff6b2b]">
                      {party.title}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Host: {party.hostName} • {party.mood}
                    </p>
                    {party.currentTrack && (
                      <p className="text-xs text-amber-300 mt-2 truncate flex items-center gap-1">
                        <ArrowRight className="w-3 h-3" /> Now: {party.currentTrack.title}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PartyPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-16 text-zinc-400">Loading Party Hub...</div>
      }
    >
      <PartyHubContent />
    </Suspense>
  );
}
