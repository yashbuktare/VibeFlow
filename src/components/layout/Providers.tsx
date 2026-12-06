"use client";

import React, { useEffect } from "react";
import { AuthProvider } from "@/context/AuthContext";
import { PlayerProvider } from "@/context/PlayerContext";
import { Navbar } from "@/components/layout/Navbar";
import { PersistentPlayer } from "@/components/player/PersistentPlayer";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <AuthProvider>
      <PlayerProvider>
        <div className="min-h-screen flex flex-col bg-[#06060b] text-zinc-100">
          <Navbar />
          <main className="flex-1 pb-28">{children}</main>
          <PersistentPlayer />
        </div>
      </PlayerProvider>
    </AuthProvider>
  );
}
