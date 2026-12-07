import type { Metadata } from "next";
import { db } from "@/lib/db/repository";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const normalized = code.toUpperCase();
  const party = await db.getPartyByCode(normalized);

  const title = party
    ? `${party.hostName}'s ${party.title} — Tap to Join | VibeFlow`
    : `Join Party Room ${normalized} | VibeFlow`;
  const description =
    "Aux ki ladai khatam. Tap to queue Bollywood, Punjabi & Desi hits from your phone and vote live — no login required.";
  const ogImage = `/api/party/${encodeURIComponent(normalized)}/og`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default function PartyRoomLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
