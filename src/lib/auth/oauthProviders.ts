export interface OAuthProviderOption {
  id: string;
  label: string;
  authButtonClass: string;
}

export const OAUTH_PROVIDER_OPTIONS: OAuthProviderOption[] = [
  { id: "google", label: "Google", authButtonClass: "bg-white text-black hover:bg-zinc-200" },
  { id: "apple", label: "Apple", authButtonClass: "bg-zinc-900 text-white border border-white/15 hover:bg-zinc-800" },
  { id: "x", label: "X / Twitter", authButtonClass: "bg-black text-white border border-white/15 hover:bg-zinc-900" },
  { id: "twitter", label: "X / Twitter", authButtonClass: "bg-black text-white border border-white/15 hover:bg-zinc-900" },
  { id: "github", label: "GitHub", authButtonClass: "bg-[#24292f] text-white border border-white/15 hover:bg-[#2f363d]" },
  { id: "discord", label: "Discord", authButtonClass: "bg-[#5865F2] text-white hover:bg-[#4752C4]" },
  { id: "spotify", label: "Spotify", authButtonClass: "bg-[#1DB954] text-black hover:bg-[#1aa34a]" },
];

/** Returns enabled OAuth providers without showing duplicate X / Twitter buttons. */
export function getActiveOAuthProviders(enabledIds: string[]): OAuthProviderOption[] {
  const seenLabels = new Set<string>();
  return OAUTH_PROVIDER_OPTIONS.filter((provider) => {
    if (!enabledIds.includes(provider.id)) return false;
    if (seenLabels.has(provider.label)) return false;
    seenLabels.add(provider.label);
    return true;
  });
}
