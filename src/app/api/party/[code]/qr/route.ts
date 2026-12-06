import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { env } from "@/lib/env";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const origin = req.nextUrl.origin || env.appUrl;
  const joinUrl = `${origin}/party/${code.toUpperCase()}`;

  const dataUrl = await QRCode.toDataURL(joinUrl, {
    width: 360,
    margin: 2,
    color: {
      dark: "#f5f3ff",
      light: "#0b0a14",
    },
  });

  return NextResponse.json({ joinUrl, dataUrl });
}
