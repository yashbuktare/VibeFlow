import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Sans_Devanagari, Syne } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { Providers } from "@/components/layout/Providers";
import { isProductionMissingSupabase } from "@/lib/env";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "600", "700", "800"],
});

const syneDisplay = Syne({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://vibe-flow-kappa.vercel.app"),
  title: "VibeFlow — Drop the Aux. Rule the Night.",
  description:
    "Your room, everyone's beat. Scan a QR, queue songs from any phone, send shoutouts, and let the crowd run the party across every era.",
  manifest: "/manifest.json",
  applicationName: "VibeFlow",
  category: "music",
  openGraph: {
    title: "VibeFlow — Drop the Aux. Rule the Night.",
    description: "Discover music across eras and build collaborative party rooms where everyone gets a vote.",
    siteName: "VibeFlow",
    type: "website",
    images: [{ url: "/icon.svg", width: 512, height: 512, alt: "VibeFlow" }],
  },
  twitter: {
    card: "summary",
    title: "VibeFlow — Drop the Aux. Rule the Night.",
    description: "Discover music across eras and build collaborative party rooms.",
    images: ["/icon.svg"],
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#ff6b2b",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (isProductionMissingSupabase()) {
    console.error(
      "[VibeFlow CRITICAL] Missing Supabase production environment variables (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY)."
    );
    return (
      <html
        lang="en"
        data-scroll-behavior="smooth"
        className={`${geistSans.variable} ${geistMono.variable} ${notoDevanagari.variable} ${syneDisplay.variable} dark h-full antialiased`}
      >
        <body className="min-h-full bg-[#0b0908] text-stone-100 font-sans flex items-center justify-center p-6">
          <main className="max-w-lg w-full rounded-3xl border border-amber-500/30 bg-[#14110f] p-8 text-center space-y-3">
            <h1 className="text-2xl font-black text-white">Service Configuration Error</h1>
            <p className="text-sm text-zinc-300">
              VibeFlow cannot start in production without Supabase PostgreSQL credentials configured.
            </p>
            <p className="text-xs text-zinc-400">
              Administrators: set <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code> in deployment settings.
            </p>
          </main>
        </body>
      </html>
    );
  }

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} ${notoDevanagari.variable} ${syneDisplay.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#0b0908] text-stone-100 font-sans selection:bg-orange-500/30 selection:text-white">
        <Providers>{children}</Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
