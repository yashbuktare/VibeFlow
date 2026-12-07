import React from "react";
import Link from "next/link";
import { Check, Radio, Sparkles } from "lucide-react";

const PLANS = [
  {
    name: "House Party Free",
    price: "₹0",
    period: "forever for hosts & guests",
    highlight: false,
    ctaLabel: "Start a Room Free",
    ctaHref: "/party",
    features: [
      "10-second instant room setup (no guest login)",
      "QR phone remote (/r/CODE) & Host TV Mode (/host/CODE)",
      "Fair round-robin queue + 40% Vote-to-Skip",
      "Antakshari & Guess the Era party games",
      "Live TV Dedication Posters & 9:16 PNG Recap export",
      "YouTube IFrame, Spotify SDK & 30s Preview Fallback",
    ],
  },
  {
    name: "Host Pro",
    price: "₹199",
    period: "/ month (or ₹99 weekend pass)",
    highlight: true,
    ctaLabel: "Launch Party Hub",
    ctaHref: "/party",
    features: [
      "Everything in House Party Free",
      "Custom Host TV marquee badge & occasion themes",
      "Unlimited saved room templates & seasonal packs",
      "Deep party recap stats & replay-this-party archive",
      "Priority guest moderation, ban lists & skip tuning",
      "Early access to custom wedding & college fest overlays",
    ],
  },
];

export default function PricingPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ff6b2b]/15 border border-[#ff6b2b]/35 text-xs font-black uppercase tracking-widest text-amber-200">
          <Sparkles className="w-3.5 h-3.5 text-[#ff6b2b]" />
          Simple Host Pricing
        </span>
        <h1 className="text-3xl sm:text-5xl font-black text-white">
          Free for Every Guest. Built for Indian House Parties.
        </h1>
        <p className="text-sm sm:text-base text-zinc-400">
          Guests never pay and never install an app. Hosts can start unlimited casual parties for free or unlock Pro marquee features.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {PLANS.map((plan) => (
          <div
            key={plan.name}
            className={`rounded-3xl p-7 flex flex-col justify-between space-y-6 ${
              plan.highlight
                ? "ticket-stub border-[#ff6b2b] marquee-glow"
                : "glass-panel border border-white/10"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black text-white">{plan.name}</h2>
                {plan.highlight && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ff6b2b] text-black text-[11px] font-black uppercase">
                    Popular
                  </span>
                )}
              </div>
              <div>
                <span className="text-4xl font-black text-white">{plan.price}</span>
                <span className="text-xs text-zinc-400 ml-2">{plan.period}</span>
              </div>
              <ul className="space-y-2.5 pt-2">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-sm text-zinc-200">
                    <Check className="w-4 h-4 text-[#ff6b2b] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href={plan.ctaHref}
              className={`w-full py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition ${
                plan.highlight
                  ? "bg-[#ff6b2b] hover:bg-[#ff7e47] text-black"
                  : "bg-white/10 hover:bg-white/15 text-white border border-white/10"
              }`}
            >
              <Radio className="w-4 h-4" />
              {plan.ctaLabel}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
