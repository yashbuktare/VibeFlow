import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { registerLocalUser } from "@/lib/auth/session";
import { checkRateLimitAsync, getClientIp } from "@/lib/security/rate-limit";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(100),
  fullName: z.string().min(2).max(80),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = await checkRateLimitAsync(`auth-reg:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a valid name, email, and password (6+ characters)." },
      { status: 400 }
    );
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Auth service unavailable" }, { status: 500 });
    }
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: { full_name: parsed.data.fullName },
      },
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({
      user: data.user
        ? {
            id: data.user.id,
            email: data.user.email,
            fullName: parsed.data.fullName,
            role: "user",
          }
        : null,
      requiresEmailConfirmation: !data.session,
    });
  }

  const result = await registerLocalUser(parsed.data);
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ user: result.user });
}
