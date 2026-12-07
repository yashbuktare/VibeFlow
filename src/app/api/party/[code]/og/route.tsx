import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { db } from "@/lib/db/repository";
import { PARTY_MOODS } from "@/lib/music/taxonomy";
import { env } from "@/lib/env";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const party = await db.getPartyByCode(code);

  const roomCode = (party?.code || code).toUpperCase();
  const hostName = party?.hostName || "DJ Host";
  const moodMeta = PARTY_MOODS.find((m) => m.slug === (party?.occasion || party?.mood));
  const occasionLabel = moodMeta?.name || party?.title || "House Party";
  const subtitle = `${hostName}'s ${occasionLabel} Room — tap to join`;
  const displayHost = env.appUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #16110e 0%, #0b0908 60%, #26160c 100%)",
          color: "#f8f5f0",
          fontFamily: "sans-serif",
          border: "8px solid #ff6b2b",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 30,
              fontWeight: 900,
              color: "#ff6b2b",
              letterSpacing: "0.08em",
            }}
          >
            {"VIBEFLOW • NO-AUX PASS"}
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 22px",
              borderRadius: 999,
              background: "#ff6b2b",
              color: "#0b0908",
              fontSize: 28,
              fontWeight: 900,
              letterSpacing: "0.14em",
            }}
          >
            {`CODE: ${roomCode}`}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              fontSize: 60,
              fontWeight: 900,
              lineHeight: 1.08,
              color: "#ffffff",
            }}
          >
            {subtitle}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#d6cec2" }}>
            {"Aux ki ladai khatam. Scan, add songs from your phone & vote live!"}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            borderTop: "2px solid rgba(255,159,67,0.3)",
            paddingTop: "24px",
            fontSize: 24,
            color: "#fbbf24",
            fontWeight: 700,
          }}
        >
          <span>No app install • No guest login required</span>
          <span>{displayHost}</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
