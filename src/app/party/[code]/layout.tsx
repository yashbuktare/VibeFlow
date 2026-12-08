import type { Metadata } from "next";
import { db } from "@/lib/db/repository";
import { PARTY_MOODS } from "@/lib/music/taxonomy";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const normalized = code.toUpperCase();
  const party = await db.getPartyByCode(normalized);
  const moodMeta = party ? PARTY_MOODS.find((m) => m.slug === (party.occasion || party.mood)) : null;
  const occasionLabel = moodMeta?.name || party?.title || "Party";

  const title = party
    ? `${party.hostName}'s ${occasionLabel} Room — tap to join`
    : `Join Party Room ${normalized} | VibeFlow`;
  const description =
    "Pass the vibe, not the cable. Tap to queue tracks from your phone, send dedications, and vote live — no login required.";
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
