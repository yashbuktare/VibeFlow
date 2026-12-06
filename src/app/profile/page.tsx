"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Shield, User } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { GENRES, LANGUAGES } from "@/lib/music/taxonomy";
import type { GenreSlug, LanguageSlug } from "@/types/music";

export default function ProfilePage() {
  const { user, loading, refreshAuth, favorites, playlists } = useAuth();
  const [fullName, setFullName] = useState("");
  const [langs, setLangs] = useState<LanguageSlug[]>([]);
  const [genres, setGenres] = useState<GenreSlug[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setLangs(user.preferredLanguages || []);
      setGenres(user.preferredGenres || []);
    }
  }, [user]);

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-20 text-zinc-400">Loading profile...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Sign in to manage your profile</h1>
        <Link
          href="/auth"
          className="inline-block px-6 py-3 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-semibold text-white"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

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

  const handleSave = async (e: React.FormEvent) => {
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

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center">
            <User className="w-8 h-8 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white">{user.fullName}</h1>
              {user.role === "admin" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-xs font-semibold">
                  <Shield className="w-3 h-3" /> Admin
                </span>
              )}
            </div>
            <p className="text-sm text-zinc-400">{user.email}</p>
          </div>
        </div>

        <div className="flex gap-6 text-center">
          <div>
            <p className="text-2xl font-extrabold text-white">{favorites.length}</p>
            <p className="text-xs text-zinc-400">Favorites</p>
          </div>
          <div>
            <p className="text-2xl font-extrabold text-white">{playlists.length}</p>
            <p className="text-xs text-zinc-400">Playlists</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <h2 className="text-xl font-bold text-white">Taste & Recommendation Preferences</h2>

        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Display Name
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full max-w-md rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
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
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
                    active
                      ? "bg-purple-600/30 border-purple-400 text-white"
                      : "bg-white/5 border-white/10 text-zinc-400"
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
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
                    active
                      ? "bg-pink-600/30 border-pink-400 text-white"
                      : "bg-white/5 border-white/10 text-zinc-400"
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
            className="px-6 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-semibold text-white"
          >
            {saving ? "Saving..." : "Save Preferences"}
          </button>
          {savedMsg && (
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-400">
              <Check className="w-4 h-4" /> Preferences updated!
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
