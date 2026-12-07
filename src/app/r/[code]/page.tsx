"use client";

import { useParams } from "next/navigation";
import { PartyRoomClient } from "@/components/party/PartyRoomClient";

export default function GuestRemotePage() {
  const params = useParams<{ code: string }>();
  return <PartyRoomClient code={params.code || ""} mode="guest" />;
}
