"use client";

import { useParams } from "next/navigation";
import { HostTvClient } from "@/components/party/HostTvClient";

export default function HostDisplayPage() {
  const params = useParams<{ code: string }>();
  return <HostTvClient code={params.code || ""} />;
}
