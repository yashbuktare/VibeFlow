import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { env } from "@/lib/env";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = code.trim().toUpperCase();
  const origin = req.nextUrl.origin || env.appUrl;
  const joinUrl =
    cleanCode === "START" || cleanCode === "HOME"
      ? `${origin}/party`
      : `${origin}/r/${cleanCode}`;

  const dataUrl = await QRCode.toDataURL(joinUrl, {
    width: 360,
    margin: 2,
    color: {
      dark: "#0b0908",
      light: "#ffffff",
    },
  });

  return NextResponse.json({ joinUrl, dataUrl });
}
