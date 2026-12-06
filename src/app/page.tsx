import { getHomeCollections } from "@/lib/music/catalog";
import { HomeClient } from "@/components/home/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const sections = await getHomeCollections();
  return <HomeClient initialSections={sections} />;
}
