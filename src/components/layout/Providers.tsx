"use client";

import React, { useEffect } from "react";
import { AuthProvider } from "@/context/AuthContext";
import { PlayerProvider } from "@/context/PlayerContext";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PersistentPlayer } from "@/components/player/PersistentPlayer";
import { initPostHog } from "@/lib/analytics/posthogClient";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    initPostHog();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <AuthProvider>
      <PlayerProvider>
        <div className="min-h-screen flex flex-col bg-[#0b0908] text-stone-100">
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
          <PersistentPlayer />
        </div>
      </PlayerProvider>
    </AuthProvider>
  );
}
