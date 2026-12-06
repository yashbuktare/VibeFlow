"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { FavoriteItem, Track, AlbumSummary, UserPlaylist, UserProfile } from "@/types/music";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authMode: "supabase" | "local";
  googleOAuthEnabled: boolean;
  enabledOAuthProviders: string[];
  favorites: FavoriteItem[];
  playlists: UserPlaylist[];
  refreshAuth: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  toggleFavoriteSong: (track: Track) => Promise<boolean>;
  toggleFavoriteAlbum: (album: AlbumSummary) => Promise<boolean>;
  isSongFavorited: (trackId: string) => boolean;
  isAlbumFavorited: (albumId: string) => boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"supabase" | "local">("local");
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [enabledOAuthProviders, setEnabledOAuthProviders] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);

  const refreshLibrary = useCallback(async () => {
    try {
      const [favRes, plRes] = await Promise.all([
        fetch("/api/library/favorites"),
        fetch("/api/library/playlists"),
      ]);
      if (favRes.ok) {
        const favData = await favRes.json();
        setFavorites(favData.favorites || []);
      }
      if (plRes.ok) {
        const plData = await plRes.json();
        setPlaylists(plData.playlists || []);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setAuthMode(data.authMode || "local");
        setGoogleOAuthEnabled(Boolean(data.googleOAuthEnabled));
        setEnabledOAuthProviders(Array.isArray(data.enabledOAuthProviders) ? data.enabledOAuthProviders : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth().then(() => refreshLibrary());
  }, [refreshAuth, refreshLibrary]);

  const toggleFavoriteSong = useCallback(async (track: Track): Promise<boolean> => {
    const res = await fetch("/api/library/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemType: "song", track }),
    });
    if (res.status === 401) {
      window.location.href = "/auth";
      return false;
    }
    if (res.ok) {
      const data = await res.json();
      setFavorites(data.favorites || []);
      return Boolean(data.saved);
    }
    return false;
  }, []);

  const toggleFavoriteAlbum = useCallback(async (album: AlbumSummary): Promise<boolean> => {
    const res = await fetch("/api/library/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemType: "album", album }),
    });
    if (res.status === 401) {
      window.location.href = "/auth";
      return false;
    }
    if (res.ok) {
      const data = await res.json();
      setFavorites(data.favorites || []);
      return Boolean(data.saved);
    }
    return false;
  }, []);

  const isSongFavorited = useCallback(
    (trackId: string) => favorites.some((f) => f.itemType === "song" && f.externalKey === trackId),
    [favorites]
  );

  const isAlbumFavorited = useCallback(
    (albumId: string) => favorites.some((f) => f.itemType === "album" && f.externalKey === albumId),
    [favorites]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setFavorites([]);
    await refreshLibrary();
  }, [refreshLibrary]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authMode,
        googleOAuthEnabled,
        enabledOAuthProviders,
        favorites,
        playlists,
        refreshAuth,
        refreshLibrary,
        toggleFavoriteSong,
        toggleFavoriteAlbum,
        isSongFavorited,
        isAlbumFavorited,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
