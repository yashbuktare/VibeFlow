"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { OAuthProviderOption } from "@/lib/auth/oauthProviders";

interface OAuthEventPayload {
  type?: string;
  error?: string | null;
  ts?: number;
}

export function useOAuthPopup({
  onSuccess,
  onError,
}: {
  onSuccess: () => void | Promise<void>;
  onError: (msg: string) => void;
}) {
  const [pendingProvider, setPendingProvider] = useState<OAuthProviderOption | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  }, [onSuccess, onError]);

  const stopWaiting = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    try {
      if (popupRef.current && !popupRef.current.closed) {
        popupRef.current.close();
      }
    } catch {
      // Cross-origin window ref may throw under strict COOP
    }
    popupRef.current = null;
    setPendingProvider(null);
  }, []);

  useEffect(() => {
    if (!pendingProvider) return;

    let handled = false;
    const handleResult = (payload: OAuthEventPayload | null | undefined) => {
      if (handled || !payload || payload.type !== "vibeflow-oauth-done") return;
      handled = true;
      stopWaiting();
      if (payload.error) {
        const msg = payload.error.toLowerCase().includes("access_denied")
          ? "Sign-in was cancelled. Select another account or go back."
          : payload.error;
        onErrorRef.current(msg);
      } else {
        void onSuccessRef.current();
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel("vibeflow_oauth");
        bc.onmessage = (ev) => handleResult(ev.data as OAuthEventPayload);
      }
    } catch {
      // ignore
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key !== "vibeflow_oauth_event" || !e.newValue) return;
      try {
        handleResult(JSON.parse(e.newValue) as OAuthEventPayload);
      } catch {
        // ignore
      }
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      handleResult(e.data as OAuthEventPayload);
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("message", onMessage);

    pollRef.current = setInterval(() => {
      try {
        if (popupRef.current && popupRef.current.closed) {
          stopWaiting();
        }
      } catch {
        // Ignore cross-origin COOP closed access restrictions
      }
    }, 600);

    return () => {
      bc?.close();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("message", onMessage);
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [pendingProvider, stopWaiting]);

  useEffect(() => () => stopWaiting(), [stopWaiting]);

  const startOAuth = useCallback((provider: OAuthProviderOption) => {
    const width = 500;
    const height = 660;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
    const popupUrl = `/api/auth/oauth/${provider.id}?popup=1`;

    const win = window.open(
      popupUrl,
      "vibeflow_oauth_popup",
      `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!win) {
      // Popup blocked by browser: cleanly fall back to full-page navigation
      window.location.href = `/api/auth/oauth/${provider.id}`;
      return;
    }

    popupRef.current = win;
    setPendingProvider(provider);
    try {
      win.focus();
    } catch {
      // ignore
    }
  }, []);

  return {
    pendingProvider,
    startOAuth,
    cancelOAuth: stopWaiting,
  };
}
