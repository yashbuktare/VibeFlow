import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const errorDesc =
    req.nextUrl.searchParams.get("error_description") ||
    req.nextUrl.searchParams.get("error");
  const next = req.nextUrl.searchParams.get("next") || "/library";

  if (errorDesc) {
    return NextResponse.redirect(
      new URL(`/auth?error=${encodeURIComponent(errorDesc)}`, req.nextUrl.origin)
    );
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        return NextResponse.redirect(
          new URL(`/auth?error=${encodeURIComponent(error.message)}`, req.nextUrl.origin)
        );
      }
    }
  }

  return NextResponse.redirect(new URL(next, req.nextUrl.origin));
}
