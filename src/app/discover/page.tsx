import React from "react";
import { searchCatalog } from "@/lib/music/catalog";
import { DiscoverClient } from "@/components/discover/DiscoverClient";
import type { DecadeSlug, GenreSlug, LanguageSlug, PartyMoodSlug } from "@/types/music";

export const dynamic = "force-dynamic";

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{
    decade?: string;
    language?: string;
    genre?: string;
    mood?: string;
    fullOnly?: string;
  }>;
}) {
  const sp = await searchParams;
  const decade = (sp.decade || "") as DecadeSlug | "";
  const language = (sp.language || "") as LanguageSlug | "";
  const genre = (sp.genre || "") as GenreSlug | "";
  const mood = (sp.mood || "") as PartyMoodSlug | "";
  const fullOnly = sp.fullOnly === "1";

  const initialTracks = await searchCatalog({
    decade,
    language,
    genre,
    mood,
    fullOnly,
    limit: 24,
    offset: 0,
  });

  return (
    <DiscoverClient
      initialTracks={initialTracks}
      initialDecade={decade}
      initialLanguage={language}
      initialGenre={genre}
      initialMood={mood}
      initialFullOnly={fullOnly}
    />
  );
}
