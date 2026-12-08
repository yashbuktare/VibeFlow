"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  Disc3,
  Home,
  Library,
  RadioTower,
  Headphones,
  LogOut,
  Menu,
  Moon,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const timer = window.setTimeout(() => setMobileOpen(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = localStorage.getItem("vibeflow_theme") === "light" ? "light" : "dark";
        setTheme(saved);
        document.documentElement.dataset.theme = saved;
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("vibeflow_theme", next);
    } catch {
      // ignore
    }
  };

  const navItems = [
    { href: "/", label: "Home", icon: Home },
    { href: "/discover", label: "Discover", icon: Compass },
    { href: "/party", label: "Party Mode", icon: Radio, highlight: true },
    { href: "/live", label: "Live Wall", icon: RadioTower },
    { href: "/indie", label: "Indie Drop", icon: Headphones },
    { href: "/search", label: "Search", icon: Search },
    { href: "/library", label: "Library", icon: Library },
    { href: "/pricing", label: "Pricing", icon: Sparkles },
  ];

  if (user?.role === "admin") {
    navItems.push({ href: "/admin", label: "Admin", icon: ShieldCheck, highlight: false });
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#0b0908]/90 backdrop-blur-xl border-b border-amber-500/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#ff6b2b] to-amber-500 flex items-center justify-center shadow-lg shadow-orange-600/30 group-hover:scale-105 transition">
            <Disc3 className="w-5 h-5 text-black motion-safe:animate-[spin_8s_linear_infinite]" />
          </div>
          <div>
            <span className="text-lg font-black tracking-tight bg-gradient-to-r from-amber-100 via-orange-300 to-[#ff6b2b] bg-clip-text text-transparent">
              VibeFlow
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? "bg-[#ff6b2b]/20 text-amber-200 border border-[#ff6b2b]/40"
                    : item.highlight
                    ? "text-orange-300 hover:bg-orange-500/15 border border-orange-500/30"
                    : "text-zinc-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Quick Search + Account */}
        <div className="flex items-center gap-2.5">
          <form onSubmit={handleSearchSubmit} className="hidden lg:flex items-center relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search songs, artists, 90s..."
              className="w-56 xl:w-64 pl-9 pr-3 py-1.5 rounded-full bg-white/5 border border-white/10 focus:border-[#ff6b2b]/60 focus:outline-none text-sm text-white placeholder:text-zinc-500 transition"
            />
          </form>

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition"
                title={theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme"}
                aria-label="Toggle theme"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 transition"
                title="Account & Settings"
              >
                <User className="w-3.5 h-3.5 text-[#1ED760]" />
                <span className="max-w-[100px] truncate">{user.fullName}</span>
                <Settings className="w-3.5 h-3.5 text-zinc-400" />
              </Link>
              <button
                onClick={() => void logout()}
                className="p-2 rounded-full bg-white/5 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 transition"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition"
                title={theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme"}
                aria-label="Toggle theme"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <Link
                href="/auth"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#ff6b2b] hover:bg-orange-500 text-xs font-extrabold text-white transition shadow-md shadow-orange-600/25"
              >
                Log In
              </Link>
            </div>
          )}

          <button
            onClick={() => setMobileOpen((o) => !o)}
            className="md:hidden p-2 rounded-xl bg-white/5 text-zinc-300"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#090912] px-4 py-4 space-y-3">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search songs, artists, albums..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white"
            />
          </form>

          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm transition-colors duration-150 ${
                    active
                      ? "bg-[#ff6b2b]/20 text-amber-200 border border-[#ff6b2b]/40"
                      : "bg-white/5 text-zinc-200 hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-4 h-4 text-[#ff6b2b]" />
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            {user ? (
              <>
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="text-sm text-purple-300 font-medium"
                >
                  Profile: {user.fullName}
                </Link>
                <button
                  onClick={() => {
                    void logout();
                    setMobileOpen(false);
                  }}
                  className="text-sm text-rose-400"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 w-full">
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm font-medium text-zinc-200 flex items-center gap-1.5"
                >
                  <Settings className="w-4 h-4" />
                  Settings
                </Link>
                <Link
                  href="/auth"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center py-2.5 rounded-full bg-[#ff6b2b] text-sm font-extrabold text-black"
                >
                  Host Sign In
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
