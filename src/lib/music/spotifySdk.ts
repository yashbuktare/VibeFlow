"use client";

const SPOTIFY_TOKEN_KEY = "vibeflow_spotify_token_v1";
const SPOTIFY_VERIFIER_KEY = "vibeflow_spotify_pkce_verifier";

export interface StoredSpotifyToken {
  accessToken: string;
  expiresAt: number;
}

export function getSpotifyClientId(): string {
  return process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || "";
}

export function getStoredSpotifyToken(): StoredSpotifyToken | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SPOTIFY_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSpotifyToken;
    if (!parsed.accessToken || parsed.expiresAt <= Date.now() + 15_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSpotifyToken(accessToken: string, expiresInSec: number): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    SPOTIFY_TOKEN_KEY,
    JSON.stringify({
      accessToken,
      expiresAt: Date.now() + Math.max(60, expiresInSec) * 1000,
    })
  );
}

export function clearSpotifyToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(SPOTIFY_TOKEN_KEY);
}

async function sha256Base64Url(plain: string): Promise<string> {
  const data = new TextEncoder().encode(plain);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function beginSpotifyPkceAuth(): Promise<{ ok: boolean; error?: string }> {
  const clientId = getSpotifyClientId();
  if (!clientId) {
    return {
      ok: false,
      error: "Set NEXT_PUBLIC_SPOTIFY_CLIENT_ID in environment to enable Spotify Premium host playback.",
    };
  }
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const verifier = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem(SPOTIFY_VERIFIER_KEY, verifier);
  const challenge = await sha256Base64Url(verifier);

  const redirectUri = `${window.location.origin}/auth/spotify/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    scope:
      "streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state",
    code_challenge_method: "S256",
    code_challenge: challenge,
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
  return { ok: true };
}

export async function exchangeSpotifyCode(code: string): Promise<boolean> {
  const clientId = getSpotifyClientId();
  const verifier = sessionStorage.getItem(SPOTIFY_VERIFIER_KEY);
  if (!clientId || !verifier) return false;

  const redirectUri = `${window.location.origin}/auth/spotify/callback`;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return false;
  saveSpotifyToken(data.access_token, data.expires_in || 3600);
  sessionStorage.removeItem(SPOTIFY_VERIFIER_KEY);
  return true;
}

export async function loadSpotifyWebPlaybackSdk(): Promise<void> {
  if (typeof window === "undefined") return;
  if ((window as unknown as { Spotify?: unknown }).Spotify) return;
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://sdk.scdn.co/spotify-player.js"]');
    (window as unknown as { onSpotifyWebPlaybackSDKReady?: () => void }).onSpotifyWebPlaybackSDKReady =
      () => resolve();
    if (!existing) {
      const s = document.createElement("script");
      s.src = "https://sdk.scdn.co/spotify-player.js";
      s.async = true;
      document.head.appendChild(s);
    }
  });
}
