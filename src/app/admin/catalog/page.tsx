"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Database, EyeOff, FileSpreadsheet, Search } from "lucide-react";
import { LANGUAGES } from "@/lib/music/taxonomy";
import type { LanguageSlug } from "@/types/music";

interface AdminCatalogTrack {
  id: string;
  title: string;
  albumTitle: string;
  language: LanguageSlug;
  languageSource: string;
  languageConfidence: number;
  originalYear: number;
  releaseYear: number;
  playbackType: string;
  verified: boolean;
  hidden: boolean;
  artists: Array<{ id: string; name: string; role: string }>;
}

const SAMPLE_CSV = `slug,type,collection_title,title,artist,original_year,language,genre
editorial-marathi-classics,editorial,Marathi Classics & DJ Hits,Apsara Aali,Bela Shende & Ajay-Atul,2010,marathi,bollywood
editorial-marathi-classics,editorial,Marathi Classics & DJ Hits,Wajle Ki Bara,Bela Shende & Ajay-Atul,2010,marathi,bollywood`;

export default function AdminCatalogPage() {
  const [status, setStatus] = useState<"unverified" | "hidden" | "verified" | "all">("unverified");
  const [query, setQuery] = useState("");
  const [tracks, setTracks] = useState<AdminCatalogTrack[]>([]);
  const [counts, setCounts] = useState({ total: 0, verified: 0, unverified: 0, hidden: 0 });
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<
    Record<string, { language?: LanguageSlug; originalYear?: number; artistName?: string }>
  >({});
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ status });
      if (query.trim()) sp.set("q", query.trim());
      const res = await fetch(`/api/admin/catalog?${sp.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setTracks(data.tracks || []);
        if (data.counts) setCounts(data.counts);
      }
    } finally {
      setLoading(false);
    }
  }, [query, status]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const applyPatch = async (
    trackId: string,
    patch: {
      verified?: boolean;
      hidden?: boolean;
      language?: LanguageSlug;
      originalYear?: number;
      artistName?: string;
    }
  ) => {
    const res = await fetch("/api/admin/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackId, ...patch }),
    });
    if (res.ok) {
      await load();
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportStatus("Importing...");
    const res = await fetch("/api/admin/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv: csvText }),
    });
    const data = await res.json();
    if (res.ok) {
      setImportStatus(
        `Imported ${data.importedTracks} tracks across ${data.updatedCollections} editorial collection(s).`
      );
      await load();
    } else {
      setImportStatus(data.error || "Import failed");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-white mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Control Center
          </Link>
          <h1 className="text-3xl font-black text-white flex items-center gap-2.5">
            <Database className="w-6 h-6 text-[#ff6b2b]" />
            Catalog Verification &amp; Editorial CSV Import
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Review unverified tracks below confidence threshold (0.70), fix language/year/artists, or import curated editorial CSV lists.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-zinc-200">
            Total: {counts.total}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
            Verified: {counts.verified}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
            Unverified: {counts.unverified}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300">
            Hidden: {counts.hidden}
          </span>
        </div>
      </div>

      {/* Editorial CSV Import */}
      <form onSubmit={handleImportCsv} className="glass-panel rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#ff6b2b]" />
            Import Curated Editorial CSV
          </h2>
          {importStatus && <span className="text-xs text-emerald-300">{importStatus}</span>}
        </div>
        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full rounded-2xl bg-[#0e0c0a] border border-white/15 p-3 text-xs font-mono text-zinc-200 focus:border-[#ff6b2b] focus:outline-none"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] text-xs font-black text-black transition"
          >
            Import Curated Editorial List
          </button>
          <button
            type="button"
            onClick={async () => {
              setImportStatus("Syncing built-in catalog seed to Supabase...");
              const res = await fetch("/api/admin/catalog", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "seed_bundle" }),
              });
              const data = await res.json();
              setImportStatus(
                res.ok
                  ? `Synced ${data.importedTracks} tracks and ${data.updatedCollections} collections to Supabase.`
                  : data.error || "Sync failed"
              );
              await load();
            }}
            className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-amber-200 transition"
          >
            Sync Built-in Seed to Supabase
          </button>
        </div>
      </form>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 bg-white/5 p-1 rounded-full border border-white/10">
          {(["unverified", "verified", "hidden", "all"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatus(tab)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold capitalize transition ${
                status === tab ? "bg-[#ff6b2b] text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter title, artist, or language..."
            className="w-full pl-9 pr-3 py-2 rounded-full bg-white/5 border border-white/10 text-xs text-white focus:border-[#ff6b2b] focus:outline-none"
          />
        </div>
      </div>

      {/* Review List */}
      <div className="space-y-3">
        {loading ? (
          <p className="text-sm text-zinc-400">Loading tracks...</p>
        ) : tracks.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center text-sm text-zinc-400">
            No tracks in this view.
          </div>
        ) : (
          tracks.map((t) => {
            const draft = edits[t.id] || {};
            const currentArtistStr = draft.artistName ?? t.artists.map((a) => a.name).join(", ");
            const currentLang = draft.language ?? t.language;
            const currentYear = draft.originalYear ?? t.originalYear;

            return (
              <div
                key={t.id}
                className="glass-panel rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-white truncate">{t.title}</p>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-zinc-300 font-mono">
                      {t.languageSource} ({Number(t.languageConfidence).toFixed(2)})
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                      {t.playbackType}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 truncate">Album: {t.albumTitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={currentArtistStr}
                    aria-label="Artists"
                    onChange={(e) =>
                      setEdits((p) => ({
                        ...p,
                        [t.id]: { ...p[t.id], artistName: e.target.value },
                      }))
                    }
                    className="w-44 px-2.5 py-1.5 rounded-lg bg-[#0e0c0a] border border-white/15 text-xs text-white"
                  />
                  <select
                    value={currentLang}
                    aria-label="Language"
                    onChange={(e) =>
                      setEdits((p) => ({
                        ...p,
                        [t.id]: { ...p[t.id], language: e.target.value as LanguageSlug },
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e0c0a] border border-white/15 text-xs text-white"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.slug} value={l.slug}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1930}
                    max={2026}
                    value={currentYear}
                    aria-label="Original Year"
                    onChange={(e) =>
                      setEdits((p) => ({
                        ...p,
                        [t.id]: { ...p[t.id], originalYear: Number(e.target.value) },
                      }))
                    }
                    className="w-20 px-2.5 py-1.5 rounded-lg bg-[#0e0c0a] border border-white/15 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void applyPatch(t.id, {
                        verified: true,
                        hidden: false,
                        language: currentLang,
                        originalYear: currentYear,
                        artistName: currentArtistStr,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-xs font-black hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void applyPatch(t.id, { hidden: !t.hidden })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold hover:bg-rose-500/30"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    {t.hidden ? "Unhide" : "Hide"}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
