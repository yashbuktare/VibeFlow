"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Disc3, Play, RotateCcw } from "lucide-react";
import { DECADES } from "@/lib/music/taxonomy";
import { TrackCard } from "@/components/player/TrackCard";
import { usePlayer } from "@/context/PlayerContext";
import { recordEraExplored } from "@/lib/retention/badgesAndHistory";
import type { DecadeSlug, Track } from "@/types/music";

const ERA_SKIN_LABELS: Record<DecadeSlug, { badge: string; prop: string }> = {
  "1930-1959": { badge: "Vintage Nitrate Reel", prop: "Warm Sepia & Vinyl Grain" },
  "1960-1969": { badge: "60s Film-Reel Sepia", prop: "Cinema Projector Glow" },
  "1970-1979": { badge: "70s Disco Floor", prop: "Warm Amber Spotlight" },
  "1980-1989": { badge: "80s Synth Neon", prop: "Bappi Disco & Synth Glow" },
  "1990-1999": { badge: "90s Cassette Walkman", prop: "Magnetic Tape & TDK Gold" },
  "2000-2009": { badge: "2000s Y2K Chrome", prop: "iPod Metallic Sheen" },
  "2010-2019": { badge: "2010s Streaming Boom", prop: "Bollywood & Club Gold" },
  "2020-2026": { badge: "2020s Clean Modern", prop: "VibeFlow Warm Charcoal" },
};

export function EraTimeMachine({
  selectedDecade,
  onSelectDecade,
  showTracks = true,
}: {
  selectedDecade?: DecadeSlug | "";
  onSelectDecade?: (decade: DecadeSlug | "") => void;
  showTracks?: boolean;
}) {
  const { playTrack } = usePlayer();
  const [internalDecade, setInternalDecade] = useState<DecadeSlug | "">(selectedDecade || "");
  const [eraTracks, setEraTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);

  const activeDecade = selectedDecade !== undefined ? selectedDecade : internalDecade;
  const activeIdx = activeDecade ? DECADES.findIndex((d) => d.slug === activeDecade) : -1;
  const activeMeta = activeIdx >= 0 ? DECADES[activeIdx] : DECADES[DECADES.length - 1];

  const applyEra = (nextDecade: DecadeSlug | "") => {
    if (onSelectDecade) onSelectDecade(nextDecade);
    else setInternalDecade(nextDecade);

    if (typeof document !== "undefined") {
      if (nextDecade) {
        document.documentElement.dataset.era = nextDecade;
        recordEraExplored(nextDecade);
      } else {
        delete document.documentElement.dataset.era;
      }
    }
  };

  useEffect(() => {
    if (!showTracks || !activeDecade) return;
    let cancelled = false;
    const load = async () => {
      await Promise.resolve();
      if (!cancelled) setLoading(true);
      try {
        const res = await fetch(`/api/music/search?decade=${encodeURIComponent(activeDecade)}&limit=6`);
        const data = res.ok ? await res.json() : null;
        if (!cancelled) setEraTracks(data?.tracks || []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeDecade, showTracks]);

  const skin = ERA_SKIN_LABELS[activeMeta.slug];

  return (
    <section className="ticket-stub rounded-3xl p-5 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-[#ff6b2b] flex items-center gap-1.5">
            <Disc3 className="w-3.5 h-3.5" />
            Interactive 1930 → 2026 Time Machine
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
            {activeDecade ? `${activeMeta.label} • ${skin.badge}` : "Scrub Any Indian & World Era Live"}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            {activeDecade ? `${skin.prop} — ${activeMeta.tagline}` : "Drag the slider below to re-skin VibeFlow by era and preview top tracks live."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeDecade && (
            <button
              type="button"
              onClick={() => applyEra("")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Skin
            </button>
          )}
          <Link
            href={activeDecade ? `/discover?decade=${activeDecade}` : "/discover"}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] text-xs font-black text-black"
          >
            Open in Discover →
          </Link>
        </div>
      </div>

      {/* Single Draggable 1930 -> 2026 Scrubber (with era labels underneath) */}
      <div className="space-y-2">
        <div className="flex items-center min-h-[44px]">
          <input
            type="range"
            min={0}
            max={DECADES.length - 1}
            step={1}
            value={activeIdx >= 0 ? activeIdx : DECADES.length - 1}
            onChange={(e) => {
              const dec = DECADES[Number(e.target.value)];
              if (dec) applyEra(dec.slug);
            }}
            aria-label="Era Time Machine 1930 to 2026 Scrubber"
            className="w-full h-2.5 accent-[#ff6b2b] cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-8 gap-1 text-center select-none" aria-hidden="true">
          {DECADES.map((dec) => {
            const active = activeDecade === dec.slug;
            return (
              <div
                key={dec.slug}
                className={`text-[10px] sm:text-xs font-mono transition ${
                  active ? "text-[#ff6b2b] font-black" : "text-zinc-400"
                }`}
              >
                {dec.label.split(" ")[0]}s
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact 6-Track Live Era List */}
      {showTracks && activeDecade && (
        <div className="space-y-3 pt-2 border-t border-amber-500/15">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Top {activeMeta.label} Picks (6)
            </p>
            {eraTracks.length > 0 && (
              <button
                type="button"
                onClick={() => playTrack(eraTracks[0], eraTracks, `era:${activeDecade}`)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-bold text-[#ff6b2b] hover:underline"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Play Era Radio
              </button>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-xl bg-white/5 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {eraTracks.slice(0, 6).map((track) => (
                <TrackCard
                  key={`era-${track.id}`}
                  track={track}
                  queueContext={eraTracks}
                  sourceContext={`era:${activeDecade}`}
                  compact
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
