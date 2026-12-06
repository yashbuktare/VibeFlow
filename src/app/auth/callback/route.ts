import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function buildPopupCompletionResponse(errorMsg: string | null, redirectPath: string) {
  const payload = JSON.stringify({
    type: "vibeflow-oauth-done",
    error: errorMsg,
    ts: Date.now(),
  }).replace(/</g, "\\u003c");
  const safeRedirect = JSON.stringify(redirectPath).replace(/</g, "\\u003c");

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>VibeFlow Sign In</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #090912; color: #fff; font-family: system-ui, sans-serif; }
      .box { text-align: center; padding: 24px; max-width: 340px; }
      a { color: #1ED760; font-weight: 700; text-decoration: none; }
    </style>
  </head>
  <body>
    <div class="box">
      <p id="msg">${errorMsg ? "Sign-in did not complete." : "Sign-in complete! Returning to VibeFlow..."}</p>
      <p><a id="back" href="/">Return to VibeFlow</a></p>
    </div>
    <script>
      (function () {
        var data = ${payload};
        var fallbackUrl = ${safeRedirect};
        document.getElementById("back").setAttribute("href", fallbackUrl);
        try {
          if (typeof BroadcastChannel !== "undefined") {
            var bc = new BroadcastChannel("vibeflow_oauth");
            bc.postMessage(data);
            bc.close();
          }
        } catch (e) {}
        try {
          localStorage.setItem("vibeflow_oauth_event", JSON.stringify(data));
        } catch (e) {}
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(data, window.location.origin);
          }
        } catch (e) {}
        setTimeout(function () {
          window.close();
        }, 120);
      })();
    </script>
  </body>
</html>`;

  const res = new NextResponse(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
  res.cookies.delete("vibeflow_oauth_popup");
  return res;
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const errorDesc =
    req.nextUrl.searchParams.get("error_description") ||
    req.nextUrl.searchParams.get("error");
  const next = req.nextUrl.searchParams.get("next") || "/library";
  const isPopup = req.cookies.get("vibeflow_oauth_popup")?.value === "1";

  let finalError: string | null = errorDesc;

  if (!finalError && code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        finalError = error.message;
      }
    }
  }

  if (isPopup) {
    const fallbackUrl = finalError
      ? `/auth?error=${encodeURIComponent(finalError)}`
      : next;
    return buildPopupCompletionResponse(finalError, fallbackUrl);
  }

  if (finalError) {
    return NextResponse.redirect(
      new URL(`/auth?error=${encodeURIComponent(finalError)}`, req.nextUrl.origin)
    );
  }

  return NextResponse.redirect(new URL(next, req.nextUrl.origin));
}
