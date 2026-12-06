export interface OAuthProviderOption {
  id: string;
  label: string;
  authButtonClass: string;
  compactButtonClass: string;
}

export const OAUTH_PROVIDER_OPTIONS: OAuthProviderOption[] = [
  {
    id: "google",
    label: "Google",
    authButtonClass:
      "bg-white text-[#1F1F1F] hover:bg-zinc-100 border border-white/80 shadow-md shadow-black/20",
    compactButtonClass:
      "bg-white text-[#1F1F1F] hover:bg-zinc-100 border border-white/80 shadow-sm",
  },
  {
    id: "github",
    label: "GitHub",
    authButtonClass:
      "bg-[#24292F] text-white hover:bg-[#2F363D] border border-white/20 shadow-md shadow-black/25",
    compactButtonClass:
      "bg-[#24292F] text-white hover:bg-[#2F363D] border border-white/25",
  },
  {
    id: "apple",
    label: "Apple",
    authButtonClass:
      "bg-[#161618] text-white hover:bg-[#232327] border border-white/25",
    compactButtonClass:
      "bg-[#161618] text-white hover:bg-[#232327] border border-white/25",
  },
  {
    id: "x",
    label: "X / Twitter",
    authButtonClass:
      "bg-black text-white hover:bg-zinc-900 border border-white/25",
    compactButtonClass:
      "bg-black text-white hover:bg-zinc-900 border border-white/25",
  },
  {
    id: "twitter",
    label: "X / Twitter",
    authButtonClass:
      "bg-black text-white hover:bg-zinc-900 border border-white/25",
    compactButtonClass:
      "bg-black text-white hover:bg-zinc-900 border border-white/25",
  },
  {
    id: "discord",
    label: "Discord",
    authButtonClass:
      "bg-[#5865F2] text-white hover:bg-[#4752C4] border border-[#5865F2]",
    compactButtonClass:
      "bg-[#5865F2] text-white hover:bg-[#4752C4] border border-[#5865F2]",
  },
  {
    id: "spotify",
    label: "Spotify",
    authButtonClass:
      "bg-[#1DB954] text-black hover:bg-[#1ED760] border border-[#1DB954]",
    compactButtonClass:
      "bg-[#1DB954] text-black hover:bg-[#1ED760] border border-[#1DB954]",
  },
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
