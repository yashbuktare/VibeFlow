"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { exchangeSpotifyCode } from "@/lib/music/spotifySdk";

function SpotifyCallbackInner() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get("code");
  const err = params.get("error");
  const [status, setStatus] = useState(
    err || !code
      ? "Spotify authorization cancelled or unavailable."
      : "Connecting your Spotify Premium host deck..."
  );

  useEffect(() => {
    if (err || !code) {
      const t = setTimeout(() => router.push("/party"), 1600);
      return () => clearTimeout(t);
    }
    void exchangeSpotifyCode(code).then((ok) => {
      if (ok) {
        setStatus("Spotify Premium connected! Returning to your room...");
        const activeCode = localStorage.getItem("vibeflow_active_party");
        router.push(activeCode ? `/party/${activeCode}` : "/party");
      } else {
        setStatus("Could not complete Spotify token exchange.");
      }
    });
  }, [code, err, router]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 text-center text-sm text-zinc-300">
      {status}
    </div>
  );
}

export default function SpotifyCallbackPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-zinc-400">Connecting...</div>}>
      <SpotifyCallbackInner />
    </Suspense>
  );
}
