import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { assertProductionDatabase, env, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { readLocalStore, writeLocalStore } from "@/lib/db/local-store";
import type { UserProfile } from "@/types/music";

const LOCAL_COOKIE_NAME = "vibeflow_session";

function getJwtKey(): Uint8Array {
  return new TextEncoder().encode(env.authJwtSecret);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export async function signLocalSessionToken(user: UserProfile): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getJwtKey());
}

export async function setLocalSessionCookie(user: UserProfile): Promise<void> {
  const token = await signLocalSessionToken(user);
  const cookieStore = await cookies();
  const hdrs = await headers();
  const proto = hdrs.get("x-forwarded-proto") || "";
  const isHttps = proto === "https" || env.appUrl.startsWith("https://");
  cookieStore.set(LOCAL_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearLocalSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(LOCAL_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  // 1. Supabase Auth path when configured
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const admin = createSupabaseAdminClient();
        let profileRow: Record<string, unknown> | null = null;
        if (admin) {
          const { data } = await admin
            .from("users")
            .select("*")
            .eq("id", user.id)
            .maybeSingle();
          profileRow = data;
        }
        const email = (user.email || "").toLowerCase();
        const isAdminEmail = env.adminEmails.includes(email);
        const role =
          profileRow?.role === "admin" || isAdminEmail ? "admin" : "user";

        return {
          id: user.id,
          email: user.email || "",
          fullName:
            (profileRow?.full_name as string) ||
            (user.user_metadata?.full_name as string) ||
            email.split("@")[0] ||
            "Listener",
          avatarUrl:
            (profileRow?.avatar_url as string | null) ||
            (user.user_metadata?.avatar_url as string | null) ||
            null,
          role,
          preferredLanguages:
            (profileRow?.preferred_languages as UserProfile["preferredLanguages"]) || [
              "hindi",
              "punjabi",
              "english",
            ],
          preferredGenres:
            (profileRow?.preferred_genres as UserProfile["preferredGenres"]) || [
              "bollywood",
              "pop",
              "party-anthems",
            ],
          createdAt: user.created_at,
        };
      }
    }
  }

  // 2. Local fallback session cookie path (development only)
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(LOCAL_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getJwtKey());
    const userId = payload.sub;
    if (!userId) return null;
    const store = readLocalStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) return null;
    const { passwordHash: _pw, ...profile } = user;
    return profile;
  } catch {
    return null;
  }
}

export async function registerLocalUser(input: {
  email: string;
  password: string;
  fullName: string;
}): Promise<{ user?: UserProfile; error?: string }> {
  assertProductionDatabase();
  const email = input.email.trim().toLowerCase();
  const store = readLocalStore();
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    return { error: "An account with this email already exists." };
  }

  const isAdmin = env.adminEmails.includes(email);
  const newUser = {
    id: `user-${crypto.randomUUID()}`,
    email,
    fullName: input.fullName.trim() || email.split("@")[0],
    avatarUrl: null,
    role: (isAdmin ? "admin" : "user") as "admin" | "user",
    preferredLanguages: ["hindi", "punjabi", "english"] as UserProfile["preferredLanguages"],
    preferredGenres: ["bollywood", "pop", "party-anthems"] as UserProfile["preferredGenres"],
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(input.password),
  };

  store.users.push(newUser);
  writeLocalStore(store);
  const { passwordHash: _pw, ...profile } = newUser;
  await setLocalSessionCookie(profile);
  return { user: profile };
}

export async function loginLocalUser(input: {
  email: string;
  password: string;
}): Promise<{ user?: UserProfile; error?: string }> {
  assertProductionDatabase();
  const email = input.email.trim().toLowerCase();
  const store = readLocalStore();
  const found = store.users.find((u) => u.email.toLowerCase() === email);
  if (!found || !verifyPassword(input.password, found.passwordHash)) {
    return { error: "Invalid email or password." };
  }
  const { passwordHash: _pw, ...profile } = found;
  await setLocalSessionCookie(profile);
  return { user: profile };
}
