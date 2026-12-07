"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  HardDrive,
  Keyboard,
  Link2,
  LogOut,
  Mic2,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  User,
  Volume2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { GENRES, LANGUAGES } from "@/lib/music/taxonomy";
import { getActiveOAuthProviders } from "@/lib/auth/oauthProviders";
import { OAuthBrandLogo } from "@/components/auth/OAuthBrandButton";
import {
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  saveAppSettings,
  type StreamingQuality,
  type VibeFlowAppSettings,
} from "@/lib/settings/appSettings";
import type { GenreSlug, LanguageSlug } from "@/types/music";

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-[#1ED760]" : "bg-zinc-700"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-black shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

const KEYBOARD_SHORTCUTS = [
  { keys: "Space", action: "Play / Pause current track" },
  { keys: "ArrowRight / ArrowLeft", action: "Seek forward / back 5 seconds" },
  { keys: "N", action: "Next track in queue" },
  { keys: "P", action: "Previous track or restart song" },
  { keys: "M", action: "Mute / Unmute audio" },
];

export default function ProfileSettingsPage() {
  const { user, loading, refreshAuth, logout, favorites, playlists, enabledOAuthProviders } =
    useAuth();
  const { volume, setVolume, queue, clearQueue } = usePlayer();

  const [fullName, setFullName] = useState("");
  const [langs, setLangs] = useState<LanguageSlug[]>([]);
  const [genres, setGenres] = useState<GenreSlug[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  const [appSettings, setAppSettings] = useState<VibeFlowAppSettings>(DEFAULT_APP_SETTINGS);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState<string | null>(null);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setAppSettings(loadAppSettings()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (user) {
      const t = setTimeout(() => {
        setFullName(user.fullName);
        setLangs(user.preferredLanguages || []);
        setGenres(user.preferredGenres || []);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [user]);

  const activeProviders = getActiveOAuthProviders(enabledOAuthProviders);

  const updateSetting = <K extends keyof VibeFlowAppSettings>(
    key: K,
    value: VibeFlowAppSettings[K]
  ) => {
    const merged = saveAppSettings({ [key]: value });
    setAppSettings(merged);
    setSettingsSavedNotice("Playback setting updated");
    setTimeout(() => setSettingsSavedNotice(null), 1800);
  };

  const toggleLang = (slug: LanguageSlug) => {
    setLangs((prev) =>
      prev.includes(slug) ? prev.filter((l) => l !== slug) : [...prev, slug]
    );
  };

  const toggleGenre = (slug: GenreSlug) => {
    setGenres((prev) =>
      prev.includes(slug) ? prev.filter((g) => g !== slug) : [...prev, slug]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          preferredLanguages: langs,
          preferredGenres: genres,
        }),
      });
      if (res.ok) {
        await refreshAuth();
        setSavedMsg(true);
        setTimeout(() => setSavedMsg(false), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleClearCache = () => {
    clearQueue();
    try {
      localStorage.removeItem("vibeflow_player_queue_v1");
    } catch {
      // ignore
    }
    setCacheNotice("Playback queue and local player cache cleared.");
    setTimeout(() => setCacheNotice(null), 2600);
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-20 text-zinc-400">
        Loading account &amp; settings...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-white">Settings</h1>
          <p className="text-sm text-zinc-400">
            Manage your account, audio quality, playback behavior &amp; music taste
          </p>
        </div>
        {settingsSavedNotice && (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/40 text-xs font-semibold text-[#1ED760]">
            <Check className="w-3.5 h-3.5" /> {settingsSavedNotice}
          </span>
        )}
      </div>

      {/* Account Overview Card */}
      {user ? (
        <div className="rounded-3xl bg-[#121218]/90 border border-white/10 p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#1ED760] via-emerald-500 to-purple-600 flex items-center justify-center text-black font-black text-2xl shadow-lg">
              {user.fullName?.charAt(0).toUpperCase() || <User className="w-7 h-7" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-extrabold text-white">{user.fullName}</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#1ED760]/15 border border-[#1ED760]/30 text-[#1ED760] text-[11px] font-bold">
                  Unlimited Streaming
                </span>
                {user.role === "admin" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[11px] font-semibold">
                    <Shield className="w-3 h-3" /> Admin
                  </span>
                )}
              </div>
              <p className="text-sm text-zinc-400">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="text-center">
              <p className="text-xl font-extrabold text-white">{favorites.length}</p>
              <p className="text-[11px] text-zinc-400">Liked Songs</p>
            </div>
            <div className="text-center">
              <p className="text-xl font-extrabold text-white">{playlists.length}</p>
              <p className="text-[11px] text-zinc-400">Playlists</p>
            </div>
            {user.role === "admin" && (
              <Link
                href="/admin"
                className="px-4 py-2 rounded-full bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-xs font-bold text-purple-200 transition"
              >
                Admin Console
              </Link>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-xs font-bold text-zinc-200 hover:text-rose-200 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log out
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-[#121218]/90 border border-white/10 p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-white">Sign in to unlock your full account</h2>
            <p className="text-xs text-zinc-400">
              Sync playlists, liked songs, custom taste algorithms, and unlimited Party Mode across
              devices.
            </p>
          </div>
          <Link
            href="/auth"
            className="px-6 py-2.5 rounded-full bg-[#1ED760] hover:bg-[#1fdf64] text-sm font-extrabold text-black shrink-0 transition"
          >
            Log In / Sign Up
          </Link>
        </div>
      )}

      {/* Spotify-style Grid: Audio & Playback + Display & Connected Apps */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Audio & Playback */}
        <section className="rounded-3xl bg-[#121218]/90 border border-white/10 p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Volume2 className="w-5 h-5 text-[#1ED760]" />
            <h2 className="text-lg font-bold text-white">Audio &amp; Playback</h2>
          </div>

          {/* Streaming Quality */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Streaming Quality</p>
              <span className="text-xs text-[#1ED760] font-semibold capitalize">
                {appSettings.streamingQuality.replace("-", " ")}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "high", title: "High", sub: "Full tracks" },
                  { id: "balanced", title: "Balanced", sub: "Adaptive" },
                  { id: "data-saver", title: "Data Saver", sub: "30s audio" },
                ] as Array<{ id: StreamingQuality; title: string; sub: string }>
              ).map((q) => {
                const active = appSettings.streamingQuality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => updateSetting("streamingQuality", q.id)}
                    className={`p-3 rounded-2xl border text-left transition ${
                      active
                        ? "bg-[#1ED760]/15 border-[#1ED760] text-white"
                        : "bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white"
                    }`}
                  >
                    <p className="text-xs font-bold">{q.title}</p>
                    <p className="text-[11px] opacity-75">{q.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Master Player Volume */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-white">Player Volume</span>
              <span className="text-xs text-zinc-400">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-full accent-[#1ED760] cursor-pointer"
            />
          </div>

          {/* Toggles */}
          <div className="space-y-4 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">Autoplay Queue</p>
                <p className="text-xs text-zinc-400">
                  Automatically continue to the next song when a track finishes
                </p>
              </div>
              <ToggleSwitch
                checked={appSettings.autoplayQueue}
                onChange={(v) => updateSetting("autoplayQueue", v)}
                label="Autoplay Queue"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">Prefer Full-Length Audio</p>
                <p className="text-xs text-zinc-400">
                  Stream complete tracks via YouTube &amp; Audius when available
                </p>
              </div>
              <ToggleSwitch
                checked={appSettings.preferFullTracks}
                onChange={(v) => updateSetting("preferFullTracks", v)}
                label="Prefer Full-Length Audio"
              />
            </div>
          </div>
        </section>

        {/* Display, Lyrics & Connected Login Providers */}
        <section className="rounded-3xl bg-[#121218]/90 border border-white/10 p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Mic2 className="w-5 h-5 text-purple-400" />
            <h2 className="text-lg font-bold text-white">Display, Lyrics &amp; Social Sign-In</h2>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">Auto-Open Synced Lyrics</p>
                <p className="text-xs text-zinc-400">
                  Jump straight to live karaoke lyrics when expanding Now Playing
                </p>
              </div>
              <ToggleSwitch
                checked={appSettings.autoShowLyrics}
                onChange={(v) => updateSetting("autoShowLyrics", v)}
                label="Auto-Open Synced Lyrics"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">Volume Normalization</p>
                <p className="text-xs text-zinc-400">
                  Balance loudness across previews and full streams
                </p>
              </div>
              <ToggleSwitch
                checked={appSettings.normalizeVolume}
                onChange={(v) => updateSetting("normalizeVolume", v)}
                label="Volume Normalization"
              />
            </div>
          </div>

          {/* Connected Auth Methods */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
              <Link2 className="w-3.5 h-3.5 text-[#1ED760]" />
              Enabled Sign-In Providers
            </div>
            {activeProviders.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {activeProviders.map((p) => (
                  <span
                    key={p.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold ${p.compactButtonClass}`}
                  >
                    <OAuthBrandLogo id={p.id} className="w-3.5 h-3.5" />
                    {p.label}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">Email + Password &amp; Magic Link active.</p>
            )}
          </div>

          {/* Storage & Cache */}
          <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HardDrive className="w-4 h-4 text-zinc-400" />
              <div>
                <p className="text-sm font-semibold text-white">Local Cache &amp; Queue</p>
                <p className="text-xs text-zinc-400">
                  {queue.length} track{queue.length === 1 ? "" : "s"} currently queued
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearCache}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 transition"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              Clear Queue Cache
            </button>
          </div>
          {cacheNotice && <p className="text-xs text-[#1ED760]">{cacheNotice}</p>}
        </section>
      </div>

      {/* Keyboard Shortcuts Reference */}
      <section className="rounded-3xl bg-[#121218]/90 border border-white/10 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Keyboard className="w-5 h-5 text-pink-400" />
          <h2 className="text-lg font-bold text-white">Keyboard Shortcuts</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {KEYBOARD_SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.03] border border-white/10 px-4 py-3"
            >
              <span className="text-xs text-zinc-300">{s.action}</span>
              <kbd className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] font-mono font-bold text-white shrink-0">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      {/* Taste & Recommendation Preferences (Authenticated Users) */}
      {user && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-3xl bg-[#121218]/90 border border-white/10 p-6 sm:p-7 space-y-6"
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#1ED760]" />
            <div>
              <h2 className="text-lg font-bold text-white">
                Taste &amp; Recommendation Algorithm
              </h2>
              <p className="text-xs text-zinc-400">
                Personalizes Discover feeds across Indian &amp; global scenes
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Display Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full max-w-md rounded-xl bg-white/5 border border-white/15 focus:border-white focus:outline-none px-4 py-2.5 text-sm text-white"
            />
          </div>

          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Preferred Languages
            </label>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((l) => {
                const active = langs.includes(l.slug);
                return (
                  <button
                    type="button"
                    key={l.slug}
                    onClick={() => toggleLang(l.slug)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? "bg-[#1ED760]/20 border-[#1ED760] text-[#1ED760]"
                        : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {l.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Preferred Genres
            </label>
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g) => {
                const active = genres.includes(g.slug);
                return (
                  <button
                    type="button"
                    key={g.slug}
                    onClick={() => toggleGenre(g.slug)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? "bg-purple-600/30 border-purple-400 text-white"
                        : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-4 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#1ED760] hover:bg-[#1fdf64] text-sm font-extrabold text-black transition disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {saving ? "Saving..." : "Save Taste Profile"}
            </button>
            {savedMsg && (
              <span className="inline-flex items-center gap-1.5 text-sm text-[#1ED760] font-semibold">
                <Check className="w-4 h-4" /> Preferences updated!
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
