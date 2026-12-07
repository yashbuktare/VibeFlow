import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const missingSupabase =
    process.env.NODE_ENV === "production" &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (missingSupabase) {
    console.error(
      `[VibeFlow CRITICAL] Blocked ${request.nextUrl.pathname} in production: Supabase environment variables are missing. Local file-store fallback is disabled.`
    );

    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error:
            "Production service misconfigured: Supabase environment variables are missing.",
        },
        { status: 503 }
      );
    }

    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>VibeFlow — Service Configuration Error</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0908; color: #f8f5f0; font-family: system-ui, sans-serif; padding: 24px; }
      main { max-width: 520px; background: #14110f; border: 1px solid rgba(255,107,43,0.4); border-radius: 24px; padding: 32px; text-align: center; }
      h1 { margin: 0 0 12px; font-size: 24px; color: #ffffff; }
      p { margin: 0 0 10px; font-size: 14px; color: #d6d3d1; line-height: 1.5; }
      code { color: #fbbf24; }
    </style>
  </head>
  <body>
    <main>
      <h1>Service Configuration Error</h1>
      <p>VibeFlow cannot run in production without Supabase PostgreSQL credentials configured.</p>
      <p>Set <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and <code>SUPABASE_SERVICE_ROLE_KEY</code> in deployment settings.</p>
    </main>
  </body>
</html>`;

    return new NextResponse(html, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.json|sw.js).*)"],
};
