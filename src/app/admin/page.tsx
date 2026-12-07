"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Radio,
  Settings,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type {
  ApiUsageLog,
  PartySession,
  PlaybackErrorLog,
  UserPlaylist,
  UserProfile,
} from "@/types/music";

interface AdminOverviewData {
  mode: string;
  integrations: {
    supabase: boolean;
    youtube: boolean;
    spotify: boolean;
    itunes: boolean;
    lrclib: boolean;
  };
  counts: {
    users: number;
    activeParties: number;
    playlists: number;
    cachedTracks: number;
    apiCallsLogged: number;
    playbackErrors: number;
  };
  growth?: {
    avgTimeToFirstRoomMs: number;
    guestsPerRoom: number;
    songsQueuedPerGuest: number;
    recapShares: number;
    roomsHostedPerUser: number;
    votesCast: number;
    dedicationsSent: number;
    antakshariRounds: number;
  };
  users: UserProfile[];
  parties: PartySession[];
  playlists: UserPlaylist[];
  apiUsageLogs: ApiUsageLog[];
  playbackErrors: PlaybackErrorLog[];
  platformSettings: {
    defaultPlaybackMode: "hook_drop" | "full";
    maxQueueSize: number;
    featuredHeadline: string;
    partyModeEnabled: boolean;
  };
}

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    fetch("/api/admin/overview")
      .then(async (r) => {
        if (!r.ok) throw new Error("Forbidden");
        return r.json();
      })
      .then((json) => setData(json))
      .catch(() => setError("Unable to load admin telemetry."));
  }, [user]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data.platformSettings),
      });
      if (res.ok) {
        setSettingsMsg("Platform settings saved.");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  if (authLoading) {
    return <div className="max-w-7xl mx-auto px-4 py-20 text-zinc-400">Checking permissions...</div>;
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <ShieldCheck className="w-12 h-12 text-rose-400 mx-auto" />
        <h1 className="text-2xl font-bold text-white">Admin Access Required</h1>
        <p className="text-sm text-zinc-400">
          Sign in with an administrator account configured in <code className="text-amber-300">ADMIN_EMAILS</code> or assigned role <code className="text-amber-300">admin</code> in Supabase.
        </p>
        <Link
          href="/auth"
          className="inline-block px-6 py-2.5 rounded-full bg-purple-600 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-zinc-400">
        {error || "Loading Admin Dashboard..."}
      </div>
    );
  }

  const statCards = [
    { label: "Registered Users", value: data.counts.users, icon: Users },
    { label: "Active Party Rooms", value: data.counts.activeParties, icon: Radio },
    { label: "Cached Catalog Tracks", value: data.counts.cachedTracks, icon: Database },
    { label: "API Calls Logged", value: data.counts.apiCallsLogged, icon: Activity },
    { label: "Playback Errors", value: data.counts.playbackErrors, icon: AlertTriangle },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-purple-400">
            Admin Control Center
          </span>
          <h1 className="text-3xl font-extrabold text-white mt-1">
            Platform Telemetry & Operations
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/catalog"
            className="px-4 py-2 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] text-xs font-black text-black transition"
          >
            Review Catalog &amp; CSV Import →
          </Link>
          <span className="px-3.5 py-1.5 rounded-full bg-white/10 text-xs font-mono text-zinc-200">
            Storage Mode: {data.mode.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="glass-panel rounded-2xl p-5 space-y-2">
              <Icon className="w-5 h-5 text-[#ff6b2b]" />
              <p className="text-2xl font-extrabold text-white">{s.value}</p>
              <p className="text-xs text-zinc-400">{s.label}</p>
            </div>
          );
        })}
      </div>

      {/* Viral Growth & Engagement Telemetry */}
      {data.growth && (
        <div className="ticket-stub rounded-3xl p-6 space-y-4">
          <div>
            <span className="text-xs font-black uppercase tracking-widest text-[#ff6b2b]">
              Viral Growth Telemetry
            </span>
            <h2 className="text-xl font-bold text-white mt-0.5">
              Room Funnel, Retention &amp; Share Metrics
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: "Avg Time to 1st Room",
                val: data.growth.avgTimeToFirstRoomMs
                  ? `${(data.growth.avgTimeToFirstRoomMs / 1000).toFixed(1)}s`
                  : "—",
              },
              { label: "Guests / Room", val: data.growth.guestsPerRoom },
              { label: "Songs Queued / Guest", val: data.growth.songsQueuedPerGuest },
              { label: "9:16 Recap Shares", val: data.growth.recapShares },
              { label: "Rooms Hosted / User", val: data.growth.roomsHostedPerUser },
              { label: "Crowd Votes Cast", val: data.growth.votesCast },
              { label: "Dedications Sent", val: data.growth.dedicationsSent },
              { label: "Antakshari Rounds", val: data.growth.antakshariRounds },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-2xl bg-white/[0.04] border border-amber-500/20 p-4"
              >
                <p className="text-xl font-black text-white">{m.val}</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">{m.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* API Integrations Health */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-white">External Provider & Database Status</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {Object.entries(data.integrations).map(([key, enabled]) => (
            <div
              key={key}
              className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 flex items-center justify-between"
            >
              <span className="text-sm font-semibold capitalize text-white">{key}</span>
              {enabled ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-amber-400" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Platform Settings + Users */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-5 glass-panel rounded-3xl p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Settings className="w-4 h-4 text-purple-400" />
            Platform Settings
          </h2>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400">Featured Hero Headline</label>
            <input
              type="text"
              value={data.platformSettings.featuredHeadline}
              onChange={(e) =>
                setData({
                  ...data,
                  platformSettings: {
                    ...data.platformSettings,
                    featuredHeadline: e.target.value,
                  },
                })
              }
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Default Party Mode</label>
              <select
                value={data.platformSettings.defaultPlaybackMode}
                onChange={(e) =>
                  setData({
                    ...data,
                    platformSettings: {
                      ...data.platformSettings,
                      defaultPlaybackMode: e.target.value as "hook_drop" | "full",
                    },
                  })
                }
                className="w-full rounded-xl bg-[#0e0e18] border border-white/10 px-3 py-2 text-sm text-white"
              >
                <option value="hook_drop">Hook / Drop</option>
                <option value="full">Standard Full</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Max Queue Size</label>
              <input
                type="number"
                min={10}
                max={500}
                value={data.platformSettings.maxQueueSize}
                onChange={(e) =>
                  setData({
                    ...data,
                    platformSettings: {
                      ...data.platformSettings,
                      maxQueueSize: Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-semibold text-white"
          >
            {savingSettings ? "Saving..." : "Save Settings"}
          </button>
          {settingsMsg && <p className="text-xs text-emerald-400">{settingsMsg}</p>}
        </form>

        {/* Users Table */}
        <div className="lg:col-span-7 glass-panel rounded-3xl p-6 space-y-4 overflow-x-auto">
          <h2 className="text-lg font-bold text-white">Users ({data.users.length})</h2>
          <table className="w-full text-left text-xs">
            <thead className="text-zinc-400 border-b border-white/10">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 font-medium text-white">{u.fullName}</td>
                  <td className="py-2.5 pr-4 text-zinc-300">{u.email}</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        u.role === "admin"
                          ? "bg-purple-500/20 text-purple-300"
                          : "bg-white/10 text-zinc-300"
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 text-zinc-500">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* API Logs & Playback Errors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-3xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-white">Recent API Usage Logs</h2>
          <div className="max-h-72 overflow-y-auto space-y-2 text-xs">
            {data.apiUsageLogs.length === 0 ? (
              <p className="text-zinc-500">No external API calls logged yet.</p>
            ) : (
              data.apiUsageLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03]"
                >
                  <div>
                    <span className="font-semibold text-purple-300 uppercase">{log.provider}</span>{" "}
                    <span className="text-zinc-300">{log.endpoint}</span>
                  </div>
                  <div className="font-mono text-zinc-400">
                    {log.statusCode} • {log.latencyMs}ms
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-white">Playback Error Monitor</h2>
          <div className="max-h-72 overflow-y-auto space-y-2 text-xs">
            {data.playbackErrors.length === 0 ? (
              <p className="text-zinc-500">Zero playback errors recorded.</p>
            ) : (
              data.playbackErrors.map((err) => (
                <div
                  key={err.id}
                  className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 space-y-1"
                >
                  <div className="flex justify-between">
                    <span className="font-semibold text-rose-300">{err.provider}</span>
                    <span className="text-zinc-400">Track: {err.songExternalId}</span>
                  </div>
                  <p className="text-zinc-200">{err.errorMessage}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
