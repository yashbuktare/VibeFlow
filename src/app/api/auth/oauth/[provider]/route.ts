import { NextRequest, NextResponse } from "next/server";
import type { Provider } from "@supabase/supabase-js";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_PROVIDERS: Record<string, Provider> = {
  google: "google",
  apple: "apple",
  twitter: "twitter",
  x: "x",
  github: "github",
  discord: "discord",
  spotify: "spotify",
  facebook: "facebook",
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await context.params;
  const provider = ALLOWED_PROVIDERS[rawProvider.toLowerCase()];

  if (!provider) {
    return NextResponse.redirect(
      new URL("/auth?error=Unsupported+sign-in+provider", req.nextUrl.origin)
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(
      new URL(
        `/auth?error=${encodeURIComponent(
          `${rawProvider} login requires Supabase Auth configuration.`
        )}`,
        req.nextUrl.origin
      )
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      new URL("/auth?error=Authentication+service+unavailable", req.nextUrl.origin)
    );
  }

  const origin = req.nextUrl.origin || env.appUrl;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback`,
      queryParams: provider === "google" ? { prompt: "select_account" } : undefined,
    },
  });

  if (error || !data.url) {
    const msg =
      error?.message ||
      `${rawProvider} login is not enabled yet in Supabase Authentication > Providers.`;
    return NextResponse.redirect(
      new URL(`/auth?error=${encodeURIComponent(msg)}`, req.nextUrl.origin)
    );
  }

  // Verify Supabase accepts this provider before redirecting the browser (prevents raw JSON 400 page)
  try {
    const check = await fetch(data.url, { method: "GET", redirect: "manual" });
    if (check.status >= 400) {
      return NextResponse.redirect(
        new URL(
          `/auth?error=${encodeURIComponent(
            `${rawProvider.toUpperCase()} sign-in is not enabled yet in Supabase Dashboard (Authentication → Providers). Use Email + Password or Magic Link below.`
          )}`,
          req.nextUrl.origin
        )
      );
    }
  } catch {
    // Allow redirect if preflight network check cannot run
  }

  const res = NextResponse.redirect(data.url);
  if (req.nextUrl.searchParams.get("popup") === "1") {
    res.cookies.set("vibeflow_oauth_popup", "1", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 300,
    });
  } else {
    res.cookies.delete("vibeflow_oauth_popup");
  }
  return res;
}
