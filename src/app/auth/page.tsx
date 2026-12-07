"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Disc3, Eye, EyeOff, Lock, Mail, Sparkles, User, Wand2, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getActiveOAuthProviders } from "@/lib/auth/oauthProviders";
import { useOAuthPopup } from "@/lib/auth/useOAuthPopup";
import { OAuthBrandButton, OAuthBrandLogo } from "@/components/auth/OAuthBrandButton";

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authMode, enabledOAuthProviders, refreshAuth, refreshLibrary } = useAuth();
  const activeProviders = getActiveOAuthProviders(enabledOAuthProviders);

  const [mode, setMode] = useState<"login" | "register" | "magic">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { pendingProvider, startOAuth, cancelOAuth } = useOAuthPopup({
    onSuccess: async () => {
      await refreshAuth();
      await refreshLibrary();
      router.push("/library");
    },
    onError: (msg) => setError(msg),
  });

  useEffect(() => {
    const errParam = searchParams.get("error");
    if (!errParam) return;
    const t = setTimeout(() => {
      if (errParam.toLowerCase().includes("access_denied")) {
        setError("Sign-in was cancelled. Select another account or go back.");
      } else {
        setError(errParam);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [searchParams]);

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      if (mode === "magic") {
        const res = await fetch("/api/auth/magic-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not send sign-in link");
          return;
        }
        setNotice("Sign-in link sent! Check your email inbox.");
        return;
      }

      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, fullName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }

      if (data.requiresEmailConfirmation) {
        setNotice("Account created! Please check your email to confirm before signing in.");
        return;
      }

      await refreshAuth();
      await refreshLibrary();
      router.push("/library");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPassword: string) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, password: demoPassword }),
      });
      if (res.ok) {
        await refreshAuth();
        await refreshLibrary();
        router.push("/library");
      } else {
        const d = await res.json();
        setError(d.error || "Login failed");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-[440px] rounded-[2rem] bg-[#121218]/95 border border-white/10 p-7 sm:p-9 space-y-6 shadow-2xl shadow-black/70">
        {/* Top Back Navigation */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handleGoBack}
            aria-label="Go back"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          {error && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setEmail("");
                setPassword("");
              }}
              className="text-xs font-semibold text-[#1ED760] hover:underline"
            >
              Use different account
            </button>
          )}
        </div>

        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#ff6b2b] to-amber-500 flex items-center justify-center mx-auto shadow-lg shadow-orange-600/25">
            <Disc3 className="w-7 h-7 text-black" />
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white">
            {mode === "login"
              ? "Host Sign In — VibeFlow"
              : mode === "register"
              ? "Create Host Account"
              : "Passwordless Host Sign In"}
          </h1>
          <p className="text-xs text-zinc-400">
            Hosts sign in to save party history &amp; templates. Party guests never need an account.
          </p>
        </div>

        {/* Social Logins FIRST (Spotify-App Style) */}
        {pendingProvider ? (
          <div className="rounded-2xl bg-white/[0.04] border border-white/15 p-5 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center mx-auto">
              <OAuthBrandLogo id={pendingProvider.id} className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">
                Waiting for {pendingProvider.label} sign-in...
              </p>
              <p className="text-xs text-zinc-400">
                Choose your account in the {pendingProvider.label} popup, or go back anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={cancelOAuth}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to sign-in options
            </button>
          </div>
        ) : activeProviders.length > 0 ? (
          <div className="space-y-2.5">
            {activeProviders.map((provider) => (
              <OAuthBrandButton
                key={provider.id}
                provider={provider}
                variant="full"
                onSelectProvider={startOAuth}
              />
            ))}
          </div>
        ) : null}

        {activeProviders.length > 0 && (
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/15" />
            <span className="px-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              or
            </span>
            <div className="flex-grow border-t border-white/15" />
          </div>
        )}

        {/* Alerts */}
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 leading-relaxed flex items-start justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="text-rose-300 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/30 text-xs text-emerald-200 leading-relaxed">
            {notice}
          </div>
        )}

        {/* Email / Password / Register Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-200">Full name</label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Yash"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/[0.06] border border-white/15 focus:border-white focus:outline-none text-sm text-white placeholder:text-zinc-500 transition"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-200">Email address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="name@domain.com"
                className="w-full pl-10 pr-10 py-3 rounded-xl bg-white/[0.06] border border-white/15 focus:border-white focus:outline-none text-sm text-white placeholder:text-zinc-500 transition"
              />
              {email && (
                <button
                  type="button"
                  onClick={() => {
                    setEmail("");
                    setError(null);
                  }}
                  aria-label="Clear email"
                  className="absolute right-3.5 top-3 text-zinc-400 hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {mode !== "magic" && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-200">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-11 py-3 rounded-xl bg-white/[0.06] border border-white/15 focus:border-white focus:outline-none text-sm text-white placeholder:text-zinc-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3.5 top-3 text-zinc-400 hover:text-white transition"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-full bg-[#ff6b2b] hover:bg-[#ff7e47] active:scale-[0.99] text-sm font-extrabold text-black shadow-lg shadow-orange-600/25 transition disabled:opacity-50"
          >
            {submitting
              ? "Please wait..."
              : mode === "login"
              ? "Log In"
              : mode === "register"
              ? "Create Account"
              : "Send Sign-In Link"}
          </button>
        </form>

        {/* Mode Switcher */}
        <div className="pt-2 border-t border-white/10 space-y-3 text-center">
          <div className="flex items-center justify-center gap-2 text-xs">
            {mode !== "login" && (
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="text-white font-semibold underline underline-offset-4 hover:text-[#1ED760] transition"
              >
                Already have an account? Log in
              </button>
            )}
            {mode === "login" && (
              <>
                <span className="text-zinc-400">Don&apos;t have an account?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className="text-white font-bold underline underline-offset-4 hover:text-[#1ED760] transition"
                >
                  Sign up for VibeFlow
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === "magic" ? "login" : "magic"));
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
          >
            <Wand2 className="w-3.5 h-3.5 text-[#1ED760]" />
            {mode === "magic" ? "Use email & password instead" : "Email me a one-tap sign-in link"}
          </button>

          {authMode === "local" && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => void quickLogin("demo@vibeflow.party", "Demo@VibeFlow2026")}
                className="py-2 px-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1ED760]" />
                Demo Listener
              </button>
              <button
                type="button"
                onClick={() => void quickLogin("admin@vibeflow.party", "Admin@VibeFlow2026")}
                className="py-2 px-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200"
              >
                Demo Admin
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="max-w-md mx-auto px-4 py-16 text-zinc-400">Loading...</div>}>
      <AuthContent />
    </Suspense>
  );
}
