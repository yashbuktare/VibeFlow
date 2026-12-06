import { NextRequest, NextResponse } from "next/server";
import type { Provider } from "@supabase/supabase-js";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_PROVIDERS: Record<string, Provider> = {
  google: "google",
  apple: "apple",
  twitter: "twitter",
  x: "twitter",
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
    },
  });

  if (error || !data.url) {
    const msg =
      error?.message ||
      `${rawProvider} provider is not enabled yet in Supabase Authentication > Providers.`;
    return NextResponse.redirect(
      new URL(`/auth?error=${encodeURIComponent(msg)}`, req.nextUrl.origin)
    );
  }

  return NextResponse.redirect(data.url);
}
