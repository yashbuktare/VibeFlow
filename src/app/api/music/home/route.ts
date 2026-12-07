import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/repository";
import { getHomeCollections, getPersonalizedRecommendations } from "@/lib/music/catalog";

export async function GET() {
  const [sections, user] = await Promise.all([
    getHomeCollections(),
    getCurrentUser(),
  ]);

  let recommended: Awaited<ReturnType<typeof getPersonalizedRecommendations>> = [];
  let recentlyPlayed: Awaited<ReturnType<typeof db.listHistory>> = [];

  if (user) {
    const [history, favorites] = await Promise.all([
      db.listHistory(user.id, 15),
      db.listFavorites(user.id),
    ]);
    recentlyPlayed = history.slice(0, 8);
    if (history.length > 0 || favorites.length > 0 || user.preferredLanguages.length > 0) {
      recommended = await getPersonalizedRecommendations({
        history,
        favorites,
        preferredLanguages: user.preferredLanguages,
        preferredGenres: user.preferredGenres,
      });
    }
  }

  return NextResponse.json({
    sections,
    recommended,
    recentlyPlayed,
  });
}
