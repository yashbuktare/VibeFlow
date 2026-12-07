export type DecadeSlug =
  | "1930-1959"
  | "1960-1969"
  | "1970-1979"
  | "1980-1989"
  | "1990-1999"
  | "2000-2009"
  | "2010-2019"
  | "2020-2026";

export type LanguageSlug =
  | "hindi"
  | "punjabi"
  | "english"
  | "tamil"
  | "telugu"
  | "malayalam"
  | "kannada"
  | "bengali"
  | "marathi"
  | "gujarati"
  | "bhojpuri"
  | "haryanvi"
  | "rajasthani"
  | "odia"
  | "assamese"
  | "kashmiri"
  | "konkani"
  | "manipuri"
  | "nepali"
  | "urdu"
  | "tulu"
  | "maithili"
  | "sanskrit"
  | "spanish"
  | "korean"
  | "japanese"
  | "arabic"
  | "french"
  | "portuguese"
  | "turkish"
  | "african"
  | "german"
  | "international";

export type GenreSlug =
  | "bollywood"
  | "pop"
  | "hip-hop"
  | "rap"
  | "rock"
  | "edm"
  | "house"
  | "punjabi-beats"
  | "rnb"
  | "indie"
  | "classical"
  | "retro"
  | "party-anthems"
  | "romantic"
  | "sad-songs";

export type PartyMoodSlug =
  | "house-party"
  | "late-night-drive"
  | "college-party"
  | "birthday-celebration"
  | "bollywood-night"
  | "punjabi-night"
  | "chill-evening"
  | "romantic-evening"
  | "workout-session"
  | "retro-night"
  | "navratri-garba"
  | "diwali-night"
  | "holi-party"
  | "ipl-match-night"
  | "new-year-eve"
  | "wedding-sangeet";

export type ProviderType = "itunes" | "youtube" | "spotify" | "audius" | "local";

export interface Track {
  id: string;
  externalId: string;
  provider: ProviderType;
  title: string;
  artistId: string;
  artistName: string;
  albumId: string;
  albumTitle: string;
  artworkUrl: string;
  previewUrl: string | null;
  youtubeVideoId?: string | null;
  spotifyUri?: string | null;
  externalUrl: string;
  durationMs: number;
  isFullTrack?: boolean;
  releaseDate: string;
  releaseYear: number;
  decade: DecadeSlug;
  language: LanguageSlug;
  genre: GenreSlug;
  moodTags: string[];
  hookStartSec: number;
  energyScore?: number;
}

export interface ArtistSummary {
  id: string;
  externalId: string;
  provider: ProviderType;
  name: string;
  imageUrl: string;
  genres: string[];
  externalUrl: string;
  topTracks?: Track[];
  albums?: AlbumSummary[];
}

export interface AlbumSummary {
  id: string;
  externalId: string;
  provider: ProviderType;
  title: string;
  artistId: string;
  artistName: string;
  artworkUrl: string;
  releaseDate: string;
  releaseYear: number;
  decade: DecadeSlug;
  genre: string;
  trackCount: number;
  externalUrl: string;
  tracks?: Track[];
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: "user" | "admin";
  preferredLanguages: LanguageSlug[];
  preferredGenres: GenreSlug[];
  createdAt: string;
}

export interface UserPlaylist {
  id: string;
  userId: string;
  title: string;
  description: string;
  coverUrl: string | null;
  isPublic: boolean;
  isFeatured: boolean;
  category: string;
  mood?: string;
  decade?: string;
  language?: string;
  tracks: Track[];
  createdAt: string;
  updatedAt: string;
}

export interface FavoriteItem {
  id: string;
  userId: string;
  itemType: "song" | "album";
  externalKey: string;
  track?: Track;
  album?: AlbumSummary;
  createdAt: string;
}

export interface ListeningHistoryEntry {
  id: string;
  userId: string;
  track: Track;
  playedAt: string;
  completed: boolean;
  sourceContext: string;
}

export type PartyPlaybackMode = "full" | "hook_drop";

export interface PartyQueueItem {
  id: string;
  sessionId: string;
  track: Track;
  addedByName: string;
  addedByUserId: string | null;
  status: "queued" | "playing" | "played" | "skipped";
  votesCount: number;
  position: number;
  createdAt: string;
  voters: string[];
  dedication?: string;
  skipVoters?: string[];
  skipVotes?: number;
}

export interface PartyParticipant {
  id: string;
  sessionId: string;
  token: string;
  displayName: string;
  role: "host" | "guest";
  isOnline: boolean;
  joinedAt: string;
  lastSeenAt: string;
}

export interface PartyReaction {
  id: string;
  emoji: string;
  senderName: string;
  createdAt: string;
}

export interface PartySession {
  id: string;
  code: string;
  title: string;
  hostUserId: string | null;
  hostName: string;
  mood: PartyMoodSlug;
  atmospherePrompt: string;
  isActive: boolean;
  isPlaying: boolean;
  currentTrack: Track | null;
  currentPositionSec: number;
  playbackMode: PartyPlaybackMode;
  settings: {
    allowGuestAdd: boolean;
    allowGuestVote: boolean;
    allowGuestSkip: boolean;
  };
  queue: PartyQueueItem[];
  participants: PartyParticipant[];
  reactions?: PartyReaction[];
  antakshariMode?: boolean;
  antakshariLetter?: string;
  antakshariTurnName?: string;
  antakshariTurnStartedAt?: string;
  antakshariScores?: Record<string, number>;
  hostMusicProvider?: "youtube" | "spotify" | "apple" | "preview";
  mostSkippedTrack?: Track | null;
  mostSkippedCount?: number;
  playedTracks?: Array<{ track: Track; votes: number; addedByName: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface ApiUsageLog {
  id: string;
  provider: string;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  createdAt: string;
}

export interface PlaybackErrorLog {
  id: string;
  userId: string | null;
  songExternalId: string;
  provider: string;
  errorMessage: string;
  createdAt: string;
}
