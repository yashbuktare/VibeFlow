import type { MetadataRoute } from "next";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://vibe-flow-kappa.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/about", "/discover", "/search", "/party", "/live", "/antakshari", "/indie", "/wrapped", "/pricing", "/privacy", "/terms", "/contact"];
  return routes.map((route) => ({ url: `${baseUrl}${route}`, changeFrequency: route === "" ? "daily" : "weekly", priority: route === "" ? 1 : route === "/discover" || route === "/party" ? 0.9 : 0.6 }));
}
