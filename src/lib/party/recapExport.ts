"use client";

import { computePartyRecap, type PartyRecapStats } from "@/lib/party/partyEngine";
import type { PartySession } from "@/types/music";

export { computePartyRecap, type PartyRecapStats };

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number) {
  const words = text.split(" ");
  let line = "";
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, curY);
}

/**
 * Generates and downloads a 1080x1920 (9:16 Story) Party Recap PNG.
 */
export async function exportPartyRecapStory(party: PartySession): Promise<Blob | null> {
  if (typeof window === "undefined") return null;
  const stats = computePartyRecap(party);

  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Background
  const bg = ctx.createLinearGradient(0, 0, 1080, 1920);
  bg.addColorStop(0, "#1c130d");
  bg.addColorStop(0.55, "#0b0908");
  bg.addColorStop(1, "#2a1408");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1920);

  // Ticket stub border
  ctx.strokeStyle = "#ff6b2b";
  ctx.lineWidth = 10;
  ctx.setLineDash([28, 18]);
  ctx.strokeRect(48, 48, 984, 1824);
  ctx.setLineDash([]);

  // Header
  ctx.fillStyle = "#ff6b2b";
  ctx.font = "900 36px sans-serif";
  ctx.fillText("VIBEFLOW • PARTY RECAP", 104, 150);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 72px sans-serif";
  wrapText(ctx, party.title, 104, 250, 870, 84);

  ctx.fillStyle = "#fbbf24";
  ctx.font = "700 34px sans-serif";
  ctx.fillText(`Hosted by ${party.hostName} • Room ${party.code}`, 104, 430);

  // Stat cards
  const cards = [
    { label: "TOP CROWD SONG", value: stats.topSong },
    { label: "MVP GUEST", value: stats.mvpGuest },
    { label: "MOST-PLAYED ERA", value: stats.mostPlayedEra },
    { label: "MOST-SKIPPED SONG", value: stats.mostSkippedSong },
    { label: "CROWD ENERGY", value: `${stats.guestCount} guests • ${stats.totalVotes} upvotes` },
  ];

  let y = 520;
  for (const card of cards) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fillRect(100, y, 880, 210);
    ctx.strokeStyle = "rgba(255, 107, 43, 0.35)";
    ctx.lineWidth = 3;
    ctx.strokeRect(100, y, 880, 210);

    ctx.fillStyle = "#ff6b2b";
    ctx.font = "800 26px sans-serif";
    ctx.fillText(card.label, 140, y + 60);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 40px sans-serif";
    wrapText(ctx, card.value, 140, y + 122, 800, 48);

    y += 242;
  }

  // Viral Footer
  const hostLabel =
    (typeof window !== "undefined" ? window.location.host : "") || "vibeflow.party";
  ctx.fillStyle = "#fbbf24";
  ctx.font = "800 34px sans-serif";
  ctx.fillText("Your room. Everyone's beat. Scan, queue, vote, turn up.", 104, 1790);
  ctx.fillStyle = "#d4d4d8";
  ctx.font = "600 28px monospace";
  ctx.fillText(hostLabel, 104, 1840);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );

  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vibeflow-recap-${party.code}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    void fetch("/api/telemetry/growth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "recap_share" }),
    }).catch(() => {});
  }

  return blob;
}
