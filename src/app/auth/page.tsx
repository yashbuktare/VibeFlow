"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Disc3, Lock, Mail, Sparkles, User, Wand2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const OAUTH_PROVIDERS = [
  { id: "google", label: "Google", bg: "bg-white text-black hover:bg-zinc-200" },
  { id: "apple", label: "Apple", bg: "bg-zinc-900 text-white border border-white/15 hover:bg-zinc-800" },
  { id: "twitter", label: "X / Twitter", bg: "bg-black text-white border border-white/15 hover:bg-zinc-900" },
  { id: "github", label: "GitHub", bg: "bg-[#24292f] text-white border border-white/15 hover:bg-[#2f363d]" },
  { id: "discord", label: "Discord", bg: "bg-[#5865F2] text-white hover:bg-[#4752C4]" },
  { id: "spotify", label: "Spotify", bg: "bg-[#1DB954] text-black hover:bg-[#1aa34a]" },
];

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authMode, enabledOAuthProviders, refreshAuth, refreshLibrary } = useAuth();
  const activeProviders = OAUTH_PROVIDERS.filter((p) => enabledOAuthProviders.includes(p.id));
  const [mode, setMode] = useState<"login" | "register" | "magic">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const errParam = searchParams.get("error");
    if (errParam) {
      setError(errParam);
    }
  }, [searchParams]);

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
          setError(data.error || "Could not send login link.");
          return;
        }
        setNotice("Magic login link sent! Check your email inbox to sign in.");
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
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="glass-panel rounded-3xl p-7 sm:p-8 space-y-6 neon-glow">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-pink-500 via-purple-600 to-blue-500 flex items-center justify-center mx-auto shadow-lg">
            <Disc3 className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">
            {mode === "login"
              ? "Sign In to VibeFlow"
              : mode === "register"
              ? "Create Your Account"
              : "Passwordless Magic Link"}
          </h1>
          <p className="text-xs text-zinc-400">
            Save favorites, craft playlists, track listening history & host Party Rooms
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 rounded-xl bg-white/5 p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition ${
              mode === "login" ? "bg-purple-600 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition ${
              mode === "register" ? "bg-purple-600 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("magic");
              setError(null);
            }}
            className={`py-2 rounded-lg text-xs font-semibold transition inline-flex items-center justify-center gap-1 ${
              mode === "magic" ? "bg-purple-600 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Wand2 className="w-3 h-3" />
            Magic Link
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400 font-medium">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400 font-medium">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:border-purple-500 focus:outline-none"
              />
            </div>
          </div>

          {mode !== "magic" && (
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400 font-medium">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-bold text-white hover:opacity-95 transition disabled:opacity-60"
          >
            {submitting
              ? "Please wait..."
              : mode === "login"
              ? "Sign In"
              : mode === "register"
              ? "Create Account"
              : "Send Magic Login Link"}
          </button>
        </form>

        {/* Social OAuth Providers */}
        <div className="space-y-3 pt-3 border-t border-white/10">
          <p className="text-[11px] text-center uppercase tracking-widest text-zinc-400 font-semibold">
            Or Continue With
          </p>

          {activeProviders.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {activeProviders.map((p) => (
                <a
                  key={p.id}
                  href={`/api/auth/oauth/${p.id}`}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center transition ${p.bg}`}
                >
                  {p.label}
                </a>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 text-[11px] text-zinc-400 space-y-1">
              <p className="font-semibold text-zinc-300">
                Auth Mode: {authMode === "supabase" ? "Email & Magic Link Ready" : "Local Session Mode"}
              </p>
              <p>
                {authMode === "supabase"
                  ? "Use Email + Password or Magic Link above to sign in immediately. Social logins (Google, Apple, X, GitHub, Discord, Spotify) appear automatically once enabled in Supabase → Authentication → Providers."
                  : "Social logins activate when Supabase credentials are configured."}
              </p>
            </div>
          )}

          {authMode === "local" && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => void quickLogin("demo@vibeflow.party", "Demo@VibeFlow2026")}
                className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                Demo Listener
              </button>
              <button
                type="button"
                onClick={() => void quickLogin("admin@vibeflow.party", "Admin@VibeFlow2026")}
                className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200"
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
