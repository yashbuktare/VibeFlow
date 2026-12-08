import type { MetadataRoute } from "next";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://vibe-flow-kappa.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin/", "/api/", "/profile/", "/library/", "/auth/"] }], sitemap: `${baseUrl}/sitemap.xml` };
}
