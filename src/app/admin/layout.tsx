import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth?next=/admin");
  }

  if (user.role !== "admin") {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
        <h1 className="text-2xl font-black text-white">403 — Admin Access Required</h1>
        <p className="text-sm text-zinc-400">
          Your account does not have administrator privileges.
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-2.5 rounded-full bg-[#ff6b2b] text-sm font-black text-black"
        >
          Return Home
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
