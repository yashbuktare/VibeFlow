import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { db } from "@/lib/db/repository";
import { computePartyRecap } from "@/lib/party/partyEngine";
import { env } from "@/lib/env";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const party = await db.getPartyByCode(code);
  const roomCode = (party?.code || code).toUpperCase();
  const displayHost = env.appUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

  const stats = party
    ? computePartyRecap(party)
    : {
        topSong: "No-Aux House Anthems",
        topSongVotes: 0,
        mostSkippedSong: "Zero skips",
        mvpGuest: "DJ Crowd",
        mostPlayedEra: "2020-2026",
        totalVotes: 0,
        guestCount: 1,
      };

  const title = party?.title || `Room ${roomCode}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "88px 68px",
          background: "linear-gradient(160deg, #1b110d 0%, #0b0908 55%, #2b140c 100%)",
          color: "#f8f5f0",
          fontFamily: "sans-serif",
          border: "12px solid #ff6b2b",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 900, color: "#ff6b2b", letterSpacing: "0.1em" }}>
            {"VIBEFLOW • 9:16 PARTY RECAP"}
          </div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 900, lineHeight: 1.08, color: "#ffffff" }}>
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#fbbf24" }}>
            {`Room ${roomCode} • ${stats.guestCount} Guests • ${stats.totalVotes} Votes`}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "36px",
              borderRadius: "28px",
              background: "rgba(255, 107, 43, 0.14)",
              border: "2px solid rgba(255, 107, 43, 0.55)",
            }}
          >
            <div style={{ display: "flex", fontSize: 22, fontWeight: 800, color: "#ff6b2b", letterSpacing: "0.08em" }}>
              {"TOP SONG"}
            </div>
            <div style={{ display: "flex", fontSize: 40, fontWeight: 900, color: "#ffffff", marginTop: "10px" }}>
              {stats.topSong}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "36px",
              borderRadius: "28px",
              background: "rgba(251, 191, 36, 0.1)",
              border: "2px solid rgba(251, 191, 36, 0.4)",
            }}
          >
            <div style={{ display: "flex", fontSize: 22, fontWeight: 800, color: "#fbbf24", letterSpacing: "0.08em" }}>
              {"MVP GUEST"}
            </div>
            <div style={{ display: "flex", fontSize: 40, fontWeight: 900, color: "#ffffff", marginTop: "10px" }}>
              {stats.mvpGuest}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "36px",
              borderRadius: "28px",
              background: "rgba(255, 255, 255, 0.05)",
              border: "2px solid rgba(255, 255, 255, 0.14)",
            }}
          >
            <div style={{ display: "flex", fontSize: 22, fontWeight: 800, color: "#fdba74", letterSpacing: "0.08em" }}>
              {"MOST-PLAYED ERA"}
            </div>
            <div style={{ display: "flex", fontSize: 40, fontWeight: 900, color: "#ffffff", marginTop: "10px" }}>
              {stats.mostPlayedEra}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "36px",
              borderRadius: "28px",
              background: "rgba(244, 63, 94, 0.12)",
              border: "2px solid rgba(244, 63, 94, 0.45)",
            }}
          >
            <div style={{ display: "flex", fontSize: 22, fontWeight: 800, color: "#fda4af", letterSpacing: "0.08em" }}>
              {"MOST-SKIPPED SONG"}
            </div>
            <div style={{ display: "flex", fontSize: 34, fontWeight: 800, color: "#ffe4e6", marginTop: "10px" }}>
              {stats.mostSkippedSong}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px", borderTop: "2px solid rgba(255,255,255,0.12)", paddingTop: "32px" }}>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 900, color: "#fbbf24" }}>
            {"Start your own room with VibeFlow"}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#a1a1aa" }}>
            {`${displayHost}/party`}
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1920,
    }
  );
}
