import crypto from "crypto";
import { assertProductionDatabase, env, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { readLocalStore, writeLocalStore } from "@/lib/db/local-store";
import {
  createGuessEraQuestion,
  extractNextAntakshariLetter,
  getSkipThreshold,
  sortFairQueue,
} from "@/lib/party/partyEngine";
import type {
  AlbumSummary,
  ApiUsageLog,
  DecadeSlug,
  FavoriteItem,
  GuessEraState,
  ListeningHistoryEntry,
  PartyMoodSlug,
  PartyPlaybackMode,
  PartyQueueItem,
  PartyReaction,
  PartySession,
  PlaybackErrorLog,
  Track,
  UserPlaylist,
  UserProfile,
} from "@/types/music";

function generatePartyCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

export const db = {
  // ---------------- USERS ----------------
  async listUsers(): Promise<UserProfile[]> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data } = await admin
        .from("users")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      return (data || []).map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.full_name || u.email,
        avatarUrl: u.avatar_url || null,
        role: u.role === "admin" ? "admin" : "user",
        preferredLanguages: u.preferred_languages || ["hindi", "english"],
        preferredGenres: u.preferred_genres || ["bollywood", "pop"],
        createdAt: u.created_at,
      }));
    }

    const store = readLocalStore();
    return store.users.map(({ passwordHash: _pw, ...profile }) => profile);
  },

  async updateUserPreferences(
    userId: string,
    updates: Partial<Pick<UserProfile, "fullName" | "preferredLanguages" | "preferredGenres" | "role">>
  ): Promise<UserProfile | null> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (updates.fullName !== undefined) payload.full_name = updates.fullName;
      if (updates.preferredLanguages !== undefined) payload.preferred_languages = updates.preferredLanguages;
      if (updates.preferredGenres !== undefined) payload.preferred_genres = updates.preferredGenres;
      if (updates.role !== undefined) payload.role = updates.role;

      const { data, error } = await admin
        .from("users")
        .update(payload)
        .eq("id", userId)
        .select("*")
        .single();
      if (error || !data) return null;
      return {
        id: data.id,
        email: data.email,
        fullName: data.full_name,
        avatarUrl: data.avatar_url,
        role: data.role,
        preferredLanguages: data.preferred_languages || [],
        preferredGenres: data.preferred_genres || [],
        createdAt: data.created_at,
      };
    }

    const store = readLocalStore();
    const idx = store.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    store.users[idx] = { ...store.users[idx], ...updates };
    writeLocalStore(store);
    const { passwordHash: _pw, ...profile } = store.users[idx];
    return profile;
  },

  // ---------------- TRACK CACHE ----------------
  async cacheTracks(tracks: Track[]): Promise<void> {
    if (!tracks.length) return;
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const rows = tracks.slice(0, 25).map((t) => ({
        external_id: t.externalId,
        source_provider: t.provider,
        title: t.title,
        artist_name: t.artistName,
        album_title: t.albumTitle,
        artwork_url: t.artworkUrl,
        preview_url: t.previewUrl,
        youtube_video_id: t.youtubeVideoId || null,
        spotify_uri: t.spotifyUri || null,
        external_url: t.externalUrl,
        duration_ms: t.durationMs,
        release_date: t.releaseDate,
        release_year: t.releaseYear,
        decade: t.decade,
        language_slug: t.language,
        genre_slug: t.genre,
        mood_tags: t.moodTags,
        hook_start_sec: t.hookStartSec,
      }));
      await admin.from("songs").upsert(rows, { onConflict: "source_provider,external_id" });
      return;
    }

    assertProductionDatabase();
    const store = readLocalStore();
    for (const t of tracks) {
      store.cachedTracks[t.id] = t;
    }
    writeLocalStore(store);
  },

  async getCachedTrack(id: string): Promise<Track | null> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      return null;
    }
    assertProductionDatabase();
    const store = readLocalStore();
    return store.cachedTracks[id] || null;
  },

  async getCachedYouTubeIds(cacheKey: string): Promise<string[] | null> {
    const admin = createSupabaseAdminClient();
    const parts = cacheKey.split("::");
    const titlePart = parts.length >= 2 && /^v\d+$/.test(parts[0]) ? parts[1] : parts[0];

    if (isSupabaseConfigured() && admin) {
      if (titlePart) {
        // Check permanent owned catalog first, then legacy songs cache
        const { data: catHit } = await admin
          .from("tracks")
          .select("youtube_video_id")
          .ilike("normalized_title", titlePart)
          .not("youtube_video_id", "is", null)
          .limit(1)
          .maybeSingle();
        if (catHit?.youtube_video_id) {
          return [catHit.youtube_video_id];
        }

        const { data } = await admin
          .from("songs")
          .select("youtube_video_id")
          .ilike("title", titlePart)
          .not("youtube_video_id", "is", null)
          .limit(1)
          .maybeSingle();
        if (data?.youtube_video_id) {
          return [data.youtube_video_id];
        }
      }
      return null;
    }

    assertProductionDatabase();
    const store = readLocalStore();
    const hit = store.youtubeVideoCache?.[cacheKey];
    return hit && hit.length > 0 ? hit : null;
  },

  async saveCachedYouTubeIds(cacheKey: string, ids: string[]): Promise<void> {
    if (!ids.length) return;
    const admin = createSupabaseAdminClient();
    const parts = cacheKey.split("::");
    const titlePart = parts.length >= 2 && /^v\d+$/.test(parts[0]) ? parts[1] : parts[0];

    if (isSupabaseConfigured() && admin) {
      if (titlePart) {
        await admin
          .from("songs")
          .update({ youtube_video_id: ids[0] })
          .ilike("title", titlePart)
          .is("youtube_video_id", null);
      }
      return;
    }

    assertProductionDatabase();
    const store = readLocalStore();
    if (!store.youtubeVideoCache) store.youtubeVideoCache = {};
    store.youtubeVideoCache[cacheKey] = ids;
    writeLocalStore(store);
  },

  // ---------------- PLAYLISTS ----------------
  async listPlaylists(userId?: string): Promise<UserPlaylist[]> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      let query = admin
        .from("playlists")
        .select("*, playlist_tracks(id, position, song_snapshot)")
        .order("updated_at", { ascending: false });

      if (userId) {
        query = query.or(`user_id.eq.${userId},is_public.eq.true`);
      } else {
        query = query.eq("is_public", true);
      }

      const { data } = await query.limit(50);
      return (data || []).map((p) => ({
        id: p.id,
        userId: p.user_id,
        title: p.title,
        description: p.description || "",
        coverUrl: p.cover_url,
        isPublic: p.is_public,
        isFeatured: p.is_featured,
        category: p.category || "custom",
        mood: p.mood,
        decade: p.decade,
        language: p.language_slug,
        tracks: ((p.playlist_tracks || []) as Array<{ position: number; song_snapshot: Track }>)
          .sort((a, b) => a.position - b.position)
          .map((pt) => pt.song_snapshot)
          .filter(Boolean),
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      }));
    }

    const store = readLocalStore();
    return store.playlists.filter((p) => p.isPublic || (userId && p.userId === userId));
  },

  async createPlaylist(input: {
    userId: string;
    title: string;
    description?: string;
    isPublic?: boolean;
    isFeatured?: boolean;
    category?: string;
    mood?: string;
    tracks?: Track[];
  }): Promise<UserPlaylist> {
    const now = new Date().toISOString();
    const tracks = input.tracks || [];
    const coverUrl = tracks[0]?.artworkUrl || null;

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: pl, error } = await admin
        .from("playlists")
        .insert({
          user_id: input.userId,
          title: input.title,
          description: input.description || "",
          cover_url: coverUrl,
          is_public: input.isPublic ?? true,
          is_featured: input.isFeatured ?? false,
          category: input.category || "custom",
          mood: input.mood || null,
        })
        .select("*")
        .single();

      if (!error && pl) {
        if (tracks.length > 0) {
          await admin.from("playlist_tracks").insert(
            tracks.map((t, idx) => ({
              playlist_id: pl.id,
              song_snapshot: t,
              position: idx,
              added_by: input.userId,
            }))
          );
        }
        return {
          id: pl.id,
          userId: pl.user_id,
          title: pl.title,
          description: pl.description || "",
          coverUrl: pl.cover_url,
          isPublic: pl.is_public,
          isFeatured: pl.is_featured,
          category: pl.category,
          mood: pl.mood,
          tracks,
          createdAt: pl.created_at,
          updatedAt: pl.updated_at,
        };
      }
    }

    const store = readLocalStore();
    const playlist: UserPlaylist = {
      id: `pl-${crypto.randomUUID()}`,
      userId: input.userId,
      title: input.title,
      description: input.description || "",
      coverUrl,
      isPublic: input.isPublic ?? true,
      isFeatured: input.isFeatured ?? false,
      category: input.category || "custom",
      mood: input.mood,
      tracks,
      createdAt: now,
      updatedAt: now,
    };
    store.playlists.unshift(playlist);
    writeLocalStore(store);
    return playlist;
  },

  async addTrackToPlaylist(playlistId: string, userId: string, track: Track): Promise<UserPlaylist | null> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: pl } = await admin.from("playlists").select("*").eq("id", playlistId).single();
      if (!pl || pl.user_id !== userId) return null;
      const { count } = await admin
        .from("playlist_tracks")
        .select("*", { count: "exact", head: true })
        .eq("playlist_id", playlistId);
      await admin.from("playlist_tracks").insert({
        playlist_id: playlistId,
        song_snapshot: track,
        position: count || 0,
        added_by: userId,
      });
      if (!pl.cover_url && track.artworkUrl) {
        await admin.from("playlists").update({ cover_url: track.artworkUrl }).eq("id", playlistId);
      }
      const list = await this.listPlaylists(userId);
      return list.find((p) => p.id === playlistId) || null;
    }

    const store = readLocalStore();
    const pl = store.playlists.find((p) => p.id === playlistId && p.userId === userId);
    if (!pl) return null;
    if (!pl.tracks.some((t) => t.id === track.id)) {
      pl.tracks.push(track);
      if (!pl.coverUrl && track.artworkUrl) pl.coverUrl = track.artworkUrl;
      pl.updatedAt = new Date().toISOString();
      writeLocalStore(store);
    }
    return pl;
  },

  async removeTrackFromPlaylist(playlistId: string, userId: string, trackId: string): Promise<UserPlaylist | null> {
    const store = readLocalStore();
    const pl = store.playlists.find((p) => p.id === playlistId && p.userId === userId);
    if (!pl) return null;
    pl.tracks = pl.tracks.filter((t) => t.id !== trackId);
    pl.updatedAt = new Date().toISOString();
    writeLocalStore(store);
    return pl;
  },

  async deletePlaylist(playlistId: string, userId: string, isAdmin = false): Promise<boolean> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const query = admin.from("playlists").delete().eq("id", playlistId);
      if (!isAdmin) query.eq("user_id", userId);
      const { error } = await query;
      return !error;
    }
    const store = readLocalStore();
    const before = store.playlists.length;
    store.playlists = store.playlists.filter(
      (p) => !(p.id === playlistId && (isAdmin || p.userId === userId))
    );
    writeLocalStore(store);
    return store.playlists.length < before;
  },

  // ---------------- FAVORITES ----------------
  async listFavorites(userId: string): Promise<FavoriteItem[]> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data } = await admin
        .from("favorites")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      return (data || []).map((f) => ({
        id: f.id,
        userId: f.user_id,
        itemType: f.item_type,
        externalKey: f.external_key,
        track: f.item_type === "song" ? (f.item_snapshot as Track) : undefined,
        album: f.item_type === "album" ? (f.item_snapshot as AlbumSummary) : undefined,
        createdAt: f.created_at,
      }));
    }

    const store = readLocalStore();
    return store.favorites.filter((f) => f.userId === userId);
  },

  async toggleFavorite(input: {
    userId: string;
    itemType: "song" | "album";
    track?: Track;
    album?: AlbumSummary;
  }): Promise<{ saved: boolean }> {
    const externalKey =
      input.itemType === "song" ? input.track?.id || "" : input.album?.id || "";
    if (!externalKey) throw new Error("Missing item identifier");

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: existing } = await admin
        .from("favorites")
        .select("id")
        .eq("user_id", input.userId)
        .eq("item_type", input.itemType)
        .eq("external_key", externalKey)
        .maybeSingle();

      if (existing) {
        await admin.from("favorites").delete().eq("id", existing.id);
        return { saved: false };
      }

      await admin.from("favorites").insert({
        user_id: input.userId,
        item_type: input.itemType,
        external_key: externalKey,
        item_snapshot: input.itemType === "song" ? input.track : input.album,
      });
      return { saved: true };
    }

    const store = readLocalStore();
    const idx = store.favorites.findIndex(
      (f) =>
        f.userId === input.userId &&
        f.itemType === input.itemType &&
        f.externalKey === externalKey
    );
    if (idx !== -1) {
      store.favorites.splice(idx, 1);
      writeLocalStore(store);
      return { saved: false };
    }

    store.favorites.unshift({
      id: `fav-${crypto.randomUUID()}`,
      userId: input.userId,
      itemType: input.itemType,
      externalKey,
      track: input.track,
      album: input.album,
      createdAt: new Date().toISOString(),
    });
    writeLocalStore(store);
    return { saved: true };
  },

  // ---------------- LISTENING HISTORY ----------------
  async listHistory(userId: string, limit = 40): Promise<ListeningHistoryEntry[]> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data } = await admin
        .from("listening_history")
        .select("*")
        .eq("user_id", userId)
        .order("played_at", { ascending: false })
        .limit(limit);
      return (data || []).map((h) => ({
        id: h.id,
        userId: h.user_id,
        track: h.song_snapshot as Track,
        playedAt: h.played_at,
        completed: h.completed,
        sourceContext: h.source_context || "discover",
      }));
    }

    const store = readLocalStore();
    return store.history.filter((h) => h.userId === userId).slice(0, limit);
  },

  async recordHistory(input: {
    userId: string;
    track: Track;
    completed?: boolean;
    sourceContext?: string;
  }): Promise<void> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("listening_history").insert({
        user_id: input.userId,
        song_snapshot: input.track,
        completed: input.completed ?? false,
        source_context: input.sourceContext || "discover",
      });
      return;
    }

    const store = readLocalStore();
    store.history.unshift({
      id: `hist-${crypto.randomUUID()}`,
      userId: input.userId,
      track: input.track,
      playedAt: new Date().toISOString(),
      completed: input.completed ?? false,
      sourceContext: input.sourceContext || "discover",
    });
    if (store.history.length > 500) {
      store.history = store.history.slice(0, 500);
    }
    writeLocalStore(store);
  },

  // ---------------- PARTY SESSIONS ----------------
  async listActiveParties(): Promise<PartySession[]> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data } = await admin
        .from("party_sessions")
        .select("*")
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(20);
      const sessions: PartySession[] = [];
      for (const row of data || []) {
        const full = await this.getPartyByCode(row.code);
        if (full) sessions.push(full);
      }
      return sessions;
    }

    const store = readLocalStore();
    return store.parties.filter((p) => p.isActive);
  },

  async createPartySession(input: {
    title: string;
    hostUserId: string | null;
    hostName: string;
    mood: PartyMoodSlug;
    occasion?: string;
    atmospherePrompt: string;
    playbackMode: PartyPlaybackMode;
    initialTracks: Track[];
  }): Promise<PartySession> {
    const code = generatePartyCode();
    const hostToken = `host-${crypto.randomBytes(12).toString("hex")}`;
    const now = new Date().toISOString();
    const firstTrack = input.initialTracks[0] || null;
    const remainingTracks = input.initialTracks.slice(1);
    const occasion = input.occasion || input.mood;

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: sessionRow, error } = await admin
        .from("party_sessions")
        .insert({
          code,
          title: input.title,
          host_user_id: input.hostUserId,
          host_name: input.hostName,
          mood: input.mood,
          occasion,
          status: "active",
          host_token: hostToken,
          host_music_provider: "youtube",
          skip_threshold_pct: 40,
          crossfade_sec: 4,
          atmosphere_prompt: input.atmospherePrompt,
          is_active: true,
          is_playing: Boolean(firstTrack),
          current_song: firstTrack,
          current_position_sec:
            firstTrack && input.playbackMode === "hook_drop"
              ? firstTrack.hookStartSec
              : 0,
          playback_mode: input.playbackMode,
        })
        .select("*")
        .single();

      // Fallback insert if V2 columns aren't migrated yet on remote Supabase
      const resolvedRow =
        !error && sessionRow
          ? sessionRow
          : (
              await admin
                .from("party_sessions")
                .insert({
                  code,
                  title: input.title,
                  host_user_id: input.hostUserId,
                  host_name: input.hostName,
                  mood: input.mood,
                  atmosphere_prompt: input.atmospherePrompt,
                  is_active: true,
                  is_playing: Boolean(firstTrack),
                  current_song: firstTrack,
                  current_position_sec:
                    firstTrack && input.playbackMode === "hook_drop"
                      ? firstTrack.hookStartSec
                      : 0,
                  playback_mode: input.playbackMode,
                })
                .select("*")
                .single()
            ).data;

      if (resolvedRow) {
        if (remainingTracks.length > 0) {
          await admin.from("shared_queues").insert(
            remainingTracks.map((t, i) => ({
              session_id: resolvedRow.id,
              song_snapshot: t,
              added_by_user_id: input.hostUserId,
              added_by_name: input.hostName,
              status: "queued",
              votes_count: 1,
              position: i,
            }))
          );
        }
        await admin.from("party_participants").insert({
          session_id: resolvedRow.id,
          user_id: input.hostUserId,
          participant_token: hostToken,
          display_name: input.hostName,
          role: "host",
        });
        const hydrated = await this.getPartyByCode(code);
        if (hydrated) return { ...hydrated, hostToken };
      }
    }

    const store = readLocalStore();
    const sessionId = `party-${crypto.randomUUID()}`;
    const queue: PartyQueueItem[] = remainingTracks.map((t, i) => ({
      id: `pq-${crypto.randomUUID()}`,
      sessionId,
      track: t,
      addedByName: input.hostName,
      addedByUserId: input.hostUserId,
      status: "queued",
      votesCount: 1,
      position: i,
      createdAt: now,
      voters: [],
      skipVoters: [],
      skipVotes: 0,
    }));

    const party: PartySession = {
      id: sessionId,
      code,
      title: input.title,
      hostUserId: input.hostUserId,
      hostToken,
      hostName: input.hostName,
      mood: input.mood,
      occasion,
      status: "active",
      atmospherePrompt: input.atmospherePrompt,
      isActive: true,
      isPlaying: Boolean(firstTrack),
      currentTrack: firstTrack,
      currentPositionSec:
        firstTrack && input.playbackMode === "hook_drop"
          ? firstTrack.hookStartSec
          : 0,
      playbackMode: input.playbackMode,
      skipThresholdPct: 40,
      crossfadeSec: 4,
      hostMusicProvider: "youtube",
      settings: {
        allowGuestAdd: true,
        allowGuestVote: true,
        allowGuestSkip: false,
      },
      queue,
      participants: [
        {
          id: `pp-${crypto.randomUUID()}`,
          sessionId,
          token: hostToken,
          displayName: input.hostName,
          role: "host",
          isBanned: false,
          isOnline: true,
          joinedAt: now,
          lastSeenAt: now,
        },
      ],
      reactions: [],
      currentDedication: null,
      skipVoters: [],
      skipVotesCount: 0,
      antakshariMode: false,
      antakshariLetter: firstTrack ? extractNextAntakshariLetter(firstTrack.title) : "A",
      antakshariTurnName: "Anyone",
      antakshariTurnStartedAt: now,
      antakshariScores: {},
      guessEra: {
        status: "idle",
        questionTrackId: null,
        questionTitle: "",
        correctDecade: null,
        options: [],
        guesses: {},
        scores: {},
        startedAt: now,
      },
      playedTracks: firstTrack
        ? [{ track: firstTrack, votes: 1, addedByName: input.hostName, addedAt: now }]
        : [],
      mostSkippedTrack: null,
      mostSkippedCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    store.parties.unshift(party);
    writeLocalStore(store);
    return party;
  },

  async getPartyByCode(code: string): Promise<PartySession | null> {
    const cleanCode = code.trim().toUpperCase();
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: session } = await admin
        .from("party_sessions")
        .select("*")
        .eq("code", cleanCode)
        .maybeSingle();
      if (!session) return null;

      const cutoffIso = new Date(Date.now() - 18_000).toISOString();
      const [
        { data: queueRows },
        { data: playedRows },
        { data: partRows },
        { data: voteRows },
        { data: reactionRows },
        { data: gameRows },
      ] = await Promise.all([
        admin
          .from("shared_queues")
          .select("*")
          .eq("session_id", session.id)
          .eq("status", "queued")
          .order("votes_count", { ascending: false })
          .order("position", { ascending: true }),
        admin
          .from("shared_queues")
          .select("*")
          .eq("session_id", session.id)
          .in("status", ["played", "skipped"])
          .order("created_at", { ascending: false })
          .limit(60),
        admin
          .from("party_participants")
          .select("*")
          .eq("session_id", session.id)
          .order("joined_at", { ascending: true }),
        admin
          .from("votes")
          .select("queue_item_id, voter_identifier, vote_value, vote_type")
          .eq("session_id", session.id),
        admin
          .from("reactions")
          .select("*")
          .eq("session_id", session.id)
          .gte("created_at", cutoffIso)
          .order("created_at", { ascending: true })
          .limit(24),
        admin
          .from("games")
          .select("*")
          .eq("session_id", session.id),
      ]);

      const voterMap = new Map<string, string[]>();
      for (const v of voteRows || []) {
        if (v.vote_type === "skip") continue;
        const list = voterMap.get(v.queue_item_id) || [];
        list.push(`${v.voter_identifier}:${v.vote_value ?? 1}`);
        voterMap.set(v.queue_item_id, list);
      }

      const rawSettings = (session.settings || {}) as Record<string, unknown>;
      const antakshariGame = (gameRows || []).find((g) => g.game_type === "antakshari");
      const guessEraGame = (gameRows || []).find((g) => g.game_type === "guess_era");

      const antState = (antakshariGame?.state || rawSettings._antakshari || {}) as Record<string, unknown>;
      const skipVoters = Array.isArray(rawSettings._skipVoters)
        ? (rawSettings._skipVoters as string[])
        : [];
      const currentDedication =
        (rawSettings._currentDedication as PartySession["currentDedication"]) || null;

      const mappedQueue: PartyQueueItem[] = sortFairQueue(
        (queueRows || []).map((q) => ({
          id: q.id,
          sessionId: q.session_id,
          track: q.song_snapshot as Track,
          addedByName: q.added_by_name,
          addedByUserId: q.added_by_user_id,
          status: q.status,
          votesCount: q.votes_count,
          position: q.position,
          createdAt: q.created_at,
          voters: voterMap.get(q.id) || [],
          dedication: (q.dedication as string | null) || undefined,
          skipVotes: Number(q.skip_votes_count || 0),
        }))
      );

      const currentTrack = session.current_song as Track | null;
      const skippedRows = (playedRows || []).filter((r) => r.status === "skipped");
      const mostSkippedRow = [...skippedRows].sort(
        (a, b) => Number(b.skip_votes_count || 0) - Number(a.skip_votes_count || 0)
      )[0];

      return {
        id: session.id,
        code: session.code,
        title: session.title,
        hostUserId: session.host_user_id,
        hostToken: session.host_token || null,
        hostName: session.host_name,
        mood: session.mood,
        occasion: session.occasion || session.mood,
        status: session.status || (session.is_active ? "active" : "ended"),
        atmospherePrompt: session.atmosphere_prompt || "",
        isActive: session.is_active,
        isPlaying: session.is_playing,
        currentTrack,
        currentPositionSec: session.current_position_sec || 0,
        playbackMode: session.playback_mode,
        skipThresholdPct: Number(session.skip_threshold_pct || 40),
        crossfadeSec: Number(session.crossfade_sec ?? 4),
        hostMusicProvider: session.host_music_provider || "youtube",
        settings: {
          allowGuestAdd: Boolean(rawSettings.allowGuestAdd ?? true),
          allowGuestVote: Boolean(rawSettings.allowGuestVote ?? true),
          allowGuestSkip: Boolean(rawSettings.allowGuestSkip ?? false),
        },
        queue: mappedQueue,
        participants: (partRows || []).map((p) => ({
          id: p.id,
          sessionId: p.session_id,
          token: p.participant_token,
          displayName: p.display_name,
          role: p.role,
          isBanned: Boolean(p.is_banned),
          isOnline: p.is_online,
          joinedAt: p.joined_at,
          lastSeenAt: p.last_seen_at,
        })),
        reactions: (reactionRows || []).map((r) => ({
          id: r.id,
          emoji: r.emoji,
          senderName: r.sender_name,
          createdAt: r.created_at,
        })),
        currentDedication,
        skipVoters,
        skipVotesCount: skipVoters.length,
        antakshariMode: antakshariGame
          ? antakshariGame.status === "active"
          : Boolean(antState.active),
        antakshariLetter:
          (antState.letter as string) ||
          (currentTrack ? extractNextAntakshariLetter(currentTrack.title) : "A"),
        antakshariTurnName: (antState.turnName as string) || "Anyone",
        antakshariTurnStartedAt:
          (antState.turnStartedAt as string) || session.updated_at,
        antakshariScores: (antState.scores as Record<string, number>) || {},
        guessEra: (guessEraGame?.state as GuessEraState) || (rawSettings._guessEra as GuessEraState) || undefined,
        mostSkippedTrack:
          (rawSettings._mostSkippedTrack as Track | null) ||
          (mostSkippedRow?.song_snapshot as Track | undefined) ||
          null,
        mostSkippedCount:
          Number(rawSettings._mostSkippedCount || 0) ||
          Number(mostSkippedRow?.skip_votes_count || 0),
        playedTracks: (playedRows || []).map((r) => ({
          track: r.song_snapshot as Track,
          votes: r.votes_count,
          addedByName: r.added_by_name,
          addedAt: r.created_at,
        })),
        endedAt: session.ended_at || null,
        createdAt: session.created_at,
        updatedAt: session.updated_at,
      };
    }

    const store = readLocalStore();
    const party = store.parties.find((p) => p.code === cleanCode);
    if (!party) return null;
    const cutoff = Date.now() - 18_000;
    party.reactions = (party.reactions || []).filter(
      (r) => new Date(r.createdAt).getTime() >= cutoff
    );
    party.queue = sortFairQueue(party.queue);
    party.skipVotesCount = (party.skipVoters || []).length;
    return party;
  },

  async joinParty(code: string, token: string, displayName: string): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const existingMember = party.participants.find((p) => p.token === token);
    if (existingMember?.isBanned) {
      throw new Error("BANNED_FROM_ROOM");
    }
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { error: upsertErr } = await admin.from("party_participants").upsert(
        {
          session_id: party.id,
          participant_token: token,
          device_id: token,
          display_name: displayName,
          role: existingMember?.role || "guest",
          is_online: true,
          last_seen_at: now,
        },
        { onConflict: "session_id,participant_token" }
      );
      if (upsertErr) {
        await admin.from("party_participants").upsert(
          {
            session_id: party.id,
            participant_token: token,
            display_name: displayName,
            role: existingMember?.role || "guest",
            is_online: true,
            last_seen_at: now,
          },
          { onConflict: "session_id,participant_token" }
        );
      }
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;
    const existing = target.participants.find((p) => p.token === token);
    if (existing) {
      existing.displayName = displayName;
      existing.isOnline = true;
      existing.lastSeenAt = now;
    } else {
      target.participants.push({
        id: `pp-${crypto.randomUUID()}`,
        sessionId: target.id,
        token,
        displayName,
        role: "guest",
        isBanned: false,
        isOnline: true,
        joinedAt: now,
        lastSeenAt: now,
      });
    }
    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async addSongToPartyQueue(
    code: string,
    track: Track,
    addedByName: string,
    addedByUserId: string | null,
    dedication?: string
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();
    const cleanDedication = dedication?.trim().slice(0, 120) || undefined;

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      if (!party.currentTrack) {
        await admin
          .from("party_sessions")
          .update({
            current_song: track,
            is_playing: true,
            current_position_sec:
              party.playbackMode === "hook_drop" ? track.hookStartSec : 0,
            updated_at: now,
          })
          .eq("id", party.id);

        if (cleanDedication) {
          await this.updateSessionInternalSettings(admin, party.id, {
            _currentDedication: {
              message: cleanDedication,
              fromName: addedByName,
              trackTitle: track.title,
            },
          });
        }
        return this.getPartyByCode(code);
      }

      const insertRes = await admin.from("shared_queues").insert({
        session_id: party.id,
        song_snapshot: track,
        added_by_user_id: addedByUserId,
        added_by_name: addedByName,
        dedication: cleanDedication || null,
        status: "queued",
        votes_count: 1,
        position: party.queue.length + 1,
      });
      if (insertRes.error) {
        await admin.from("shared_queues").insert({
          session_id: party.id,
          song_snapshot: track,
          added_by_user_id: addedByUserId,
          added_by_name: addedByName,
          status: "queued",
          votes_count: 1,
          position: party.queue.length + 1,
        });
      }

      await admin.from("party_sessions").update({ updated_at: now }).eq("id", party.id);
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;

    if (!target.currentTrack) {
      target.currentTrack = track;
      target.isPlaying = true;
      target.currentDedication = cleanDedication
        ? { message: cleanDedication, fromName: addedByName, trackTitle: track.title }
        : null;
      target.playedTracks = target.playedTracks || [];
      target.playedTracks.unshift({ track, votes: 1, addedByName, addedAt: now });
    } else {
      target.queue.push({
        id: `pq-${crypto.randomUUID()}`,
        sessionId: target.id,
        track,
        addedByName,
        addedByUserId,
        status: "queued",
        votesCount: 1,
        position: target.queue.length + 1,
        createdAt: now,
        voters: [],
        dedication: cleanDedication,
        skipVoters: [],
        skipVotes: 0,
      });
    }
    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async updateSessionInternalSettings(
    admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
    sessionId: string,
    patch: Record<string, unknown>
  ) {
    const { data } = await admin
      .from("party_sessions")
      .select("settings")
      .eq("id", sessionId)
      .single();
    const merged = { ...((data?.settings as Record<string, unknown>) || {}), ...patch };
    await admin
      .from("party_sessions")
      .update({ settings: merged, updated_at: new Date().toISOString() })
      .eq("id", sessionId);
  },

  async votePartyQueueItem(
    code: string,
    queueItemId: string,
    voterToken: string,
    delta: 1 | -1
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: existingVote } = await admin
        .from("votes")
        .select("*")
        .eq("queue_item_id", queueItemId)
        .eq("voter_identifier", voterToken)
        .in("vote_type", ["up", "down"])
        .maybeSingle();

      const { data: qItem } = await admin
        .from("shared_queues")
        .select("votes_count")
        .eq("id", queueItemId)
        .single();

      if (qItem) {
        let countDelta: number = delta;
        if (existingVote) {
          if (existingVote.vote_value === delta) {
            await admin.from("votes").delete().eq("id", existingVote.id);
            countDelta = -delta;
          } else {
            await admin
              .from("votes")
              .update({ vote_value: delta, vote_type: delta === 1 ? "up" : "down" })
              .eq("id", existingVote.id);
            countDelta = delta * 2;
          }
        } else {
          await admin.from("votes").insert({
            queue_item_id: queueItemId,
            session_id: party.id,
            voter_identifier: voterToken,
            vote_value: delta,
            vote_type: delta === 1 ? "up" : "down",
          });
        }
        await admin
          .from("shared_queues")
          .update({ votes_count: qItem.votes_count + countDelta })
          .eq("id", queueItemId);
        await admin.from("party_sessions").update({ updated_at: now }).eq("id", party.id);
      }
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;
    const item = target.queue.find((q) => q.id === queueItemId);
    if (!item) return this.getPartyByCode(code);

    const voteKey = `${voterToken}:${delta}`;
    const oppositeKey = `${voterToken}:${delta === 1 ? -1 : 1}`;
    if (item.voters.includes(voteKey)) {
      item.voters = item.voters.filter((v) => v !== voteKey);
      item.votesCount -= delta;
    } else {
      if (item.voters.includes(oppositeKey)) {
        item.voters = item.voters.filter((v) => v !== oppositeKey);
        item.votesCount += delta * 2;
      } else {
        item.votesCount += delta;
      }
      item.voters.push(voteKey);
    }
    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async addPartyReaction(
    code: string,
    emoji: string,
    senderName: string,
    voterToken: string
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const cleanEmoji = emoji.slice(0, 8) || "🔥";
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("reactions").insert({
        session_id: party.id,
        voter_identifier: voterToken,
        sender_name: senderName,
        emoji: cleanEmoji,
      });
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;
    const nextReaction: PartyReaction = {
      id: `rx-${crypto.randomUUID()}`,
      emoji: cleanEmoji,
      senderName,
      createdAt: now,
    };
    target.reactions = [...(target.reactions || []), nextReaction].slice(-24);
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async voteSkipTrack(code: string, voterToken: string): Promise<{
    party: PartySession | null;
    skipped: boolean;
  }> {
    const party = await this.getPartyByCode(code);
    if (!party) return { party: null, skipped: false };

    const activeGuests = party.participants.filter((p) => !p.isBanned && p.isOnline).length;
    const threshold = getSkipThreshold(activeGuests, party.skipThresholdPct || 40);
    const currentSkipVoters = new Set(party.skipVoters || []);
    currentSkipVoters.add(voterToken);
    const updatedVoters = [...currentSkipVoters];
    const shouldSkip = updatedVoters.length >= threshold;

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      if (shouldSkip) {
        const current = party.currentTrack;
        const prevMostCount = Number(party.mostSkippedCount || 0);
        await this.updateSessionInternalSettings(admin, party.id, {
          _skipVoters: [],
          ...(current && updatedVoters.length >= prevMostCount
            ? { _mostSkippedTrack: current, _mostSkippedCount: updatedVoters.length }
            : {}),
        });
        const nextParty = await this.controlPartySession(code, { type: "next" });
        return { party: nextParty, skipped: true };
      } else {
        await this.updateSessionInternalSettings(admin, party.id, {
          _skipVoters: updatedVoters,
        });
        return { party: await this.getPartyByCode(code), skipped: false };
      }
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return { party: null, skipped: false };
    target.skipVoters = updatedVoters;
    target.skipVotesCount = updatedVoters.length;
    if (shouldSkip) {
      if (target.currentTrack && updatedVoters.length >= (target.mostSkippedCount || 0)) {
        target.mostSkippedTrack = target.currentTrack;
        target.mostSkippedCount = updatedVoters.length;
      }
      target.skipVoters = [];
      target.skipVotesCount = 0;
      writeLocalStore(store);
      const nextParty = await this.controlPartySession(code, { type: "next" });
      return { party: nextParty, skipped: true };
    }
    writeLocalStore(store);
    return { party: await this.getPartyByCode(code), skipped: false };
  },

  async moderateGuest(
    code: string,
    participantId: string,
    action: "kick" | "ban"
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      if (action === "ban") {
        await admin
          .from("party_participants")
          .update({ is_banned: true, is_online: false })
          .eq("id", participantId)
          .eq("session_id", party.id);
      } else {
        await admin
          .from("party_participants")
          .delete()
          .eq("id", participantId)
          .eq("session_id", party.id);
      }
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;
    if (action === "ban") {
      const m = target.participants.find((p) => p.id === participantId);
      if (m) {
        m.isBanned = true;
        m.isOnline = false;
      }
    } else {
      target.participants = target.participants.filter((p) => p.id !== participantId);
    }
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async updatePartySettings(
    code: string,
    updates: {
      hostMusicProvider?: "youtube" | "spotify" | "apple" | "preview";
      skipThresholdPct?: number;
      crossfadeSec?: number;
      allowGuestAdd?: boolean;
      allowGuestVote?: boolean;
      allowGuestSkip?: boolean;
    }
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: row } = await admin
        .from("party_sessions")
        .select("settings")
        .eq("id", party.id)
        .single();
      const mergedSettings = {
        ...((row?.settings as Record<string, unknown>) || {}),
        ...(updates.allowGuestAdd !== undefined ? { allowGuestAdd: updates.allowGuestAdd } : {}),
        ...(updates.allowGuestVote !== undefined ? { allowGuestVote: updates.allowGuestVote } : {}),
        ...(updates.allowGuestSkip !== undefined ? { allowGuestSkip: updates.allowGuestSkip } : {}),
      };
      await admin
        .from("party_sessions")
        .update({
          ...(updates.hostMusicProvider ? { host_music_provider: updates.hostMusicProvider } : {}),
          ...(typeof updates.skipThresholdPct === "number"
            ? { skip_threshold_pct: Math.min(90, Math.max(20, updates.skipThresholdPct)) }
            : {}),
          ...(typeof updates.crossfadeSec === "number"
            ? { crossfade_sec: Math.min(12, Math.max(0, updates.crossfadeSec)) }
            : {}),
          settings: mergedSettings,
          updated_at: now,
        })
        .eq("id", party.id);
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;
    if (updates.hostMusicProvider) target.hostMusicProvider = updates.hostMusicProvider;
    if (typeof updates.skipThresholdPct === "number") {
      target.skipThresholdPct = Math.min(90, Math.max(20, updates.skipThresholdPct));
    }
    if (typeof updates.crossfadeSec === "number") {
      target.crossfadeSec = Math.min(12, Math.max(0, updates.crossfadeSec));
    }
    target.settings = {
      ...target.settings,
      ...(updates.allowGuestAdd !== undefined ? { allowGuestAdd: updates.allowGuestAdd } : {}),
      ...(updates.allowGuestVote !== undefined ? { allowGuestVote: updates.allowGuestVote } : {}),
      ...(updates.allowGuestSkip !== undefined ? { allowGuestSkip: updates.allowGuestSkip } : {}),
    };
    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async updatePartyGame(
    code: string,
    payload:
      | { game: "antakshari"; op: "toggle" | "pass" | "score"; playerName?: string; nextLetter?: string }
      | { game: "guess_era"; op: "start" | "guess" | "reveal" | "stop"; playerName?: string; decade?: DecadeSlug }
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();

    const antState = {
      active: Boolean(party.antakshariMode),
      letter:
        party.antakshariLetter ||
        (party.currentTrack ? extractNextAntakshariLetter(party.currentTrack.title) : "S"),
      turnName: party.antakshariTurnName || "Anyone",
      turnStartedAt: party.antakshariTurnStartedAt || now,
      scores: { ...(party.antakshariScores || {}) },
    };

    let guessState: GuessEraState = party.guessEra || {
      status: "idle",
      questionTrackId: null,
      questionTitle: "",
      correctDecade: null,
      options: [],
      guesses: {},
      scores: {},
      startedAt: now,
    };

    if (payload.game === "antakshari") {
      if (payload.op === "toggle") {
        antState.active = !antState.active;
        antState.letter = party.currentTrack
          ? extractNextAntakshariLetter(party.currentTrack.title)
          : "S";
        antState.turnStartedAt = now;
      } else if (payload.op === "pass") {
        const letters = "AKMNPRSTBDGJLV";
        antState.letter = payload.nextLetter || letters[Math.floor(Math.random() * letters.length)];
        antState.turnName = payload.playerName || "Next Guest";
        antState.turnStartedAt = now;
      } else if (payload.op === "score" && payload.playerName) {
        antState.scores[payload.playerName] = (antState.scores[payload.playerName] || 0) + 10;
        if (payload.nextLetter) antState.letter = payload.nextLetter;
        antState.turnStartedAt = now;
      }
    } else if (payload.game === "guess_era") {
      if (payload.op === "start" && party.currentTrack) {
        guessState = createGuessEraQuestion(party.currentTrack, guessState.scores);
      } else if (payload.op === "guess" && payload.playerName && payload.decade && guessState.status === "active") {
        if (!guessState.guesses[payload.playerName]) {
          guessState.guesses = { ...guessState.guesses, [payload.playerName]: payload.decade };
          if (payload.decade === guessState.correctDecade) {
            guessState.scores = {
              ...guessState.scores,
              [payload.playerName]: (guessState.scores[payload.playerName] || 0) + 15,
            };
          }
        }
      } else if (payload.op === "reveal") {
        guessState = { ...guessState, status: "revealed" };
      } else if (payload.op === "stop") {
        guessState = { ...guessState, status: "idle" };
      }
    }

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      if (payload.game === "antakshari") {
        await admin.from("games").upsert(
          {
            session_id: party.id,
            game_type: "antakshari",
            status: antState.active ? "active" : "idle",
            state: antState,
            updated_at: now,
          },
          { onConflict: "session_id,game_type" }
        );
        await this.updateSessionInternalSettings(admin, party.id, { _antakshari: antState });
      } else {
        await admin.from("games").upsert(
          {
            session_id: party.id,
            game_type: "guess_era",
            status: guessState.status,
            state: guessState,
            updated_at: now,
          },
          { onConflict: "session_id,game_type" }
        );
        await this.updateSessionInternalSettings(admin, party.id, { _guessEra: guessState });
      }
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;
    target.antakshariMode = antState.active;
    target.antakshariLetter = antState.letter;
    target.antakshariTurnName = antState.turnName;
    target.antakshariTurnStartedAt = antState.turnStartedAt;
    target.antakshariScores = antState.scores;
    target.guessEra = guessState;
    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async savePartyRecap(code: string, data: Record<string, unknown>, endRoom = false): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("recaps").upsert(
        {
          session_id: party.id,
          data,
        },
        { onConflict: "session_id" }
      );
      if (endRoom) {
        await admin
          .from("party_sessions")
          .update({ is_active: false, is_playing: false, status: "ended", ended_at: now, updated_at: now })
          .eq("id", party.id);
      }
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;
    if (endRoom) {
      target.isActive = false;
      target.isPlaying = false;
      target.status = "ended";
      target.endedAt = now;
    }
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  async controlPartySession(
    code: string,
    action: {
      type: "toggle_play" | "next" | "change_mood" | "toggle_hook_mode" | "remove_queue_item" | "replace_queue";
      mood?: PartyMoodSlug;
      atmospherePrompt?: string;
      queueItemId?: string;
      newTracks?: Track[];
    }
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      if (action.type === "toggle_play") {
        await admin
          .from("party_sessions")
          .update({ is_playing: !party.isPlaying, updated_at: now })
          .eq("id", party.id);
      } else if (action.type === "toggle_hook_mode") {
        const nextMode: PartyPlaybackMode =
          party.playbackMode === "hook_drop" ? "full" : "hook_drop";
        await admin
          .from("party_sessions")
          .update({ playback_mode: nextMode, updated_at: now })
          .eq("id", party.id);
      } else if (action.type === "next") {
        const nextItem = party.queue[0];
        if (nextItem) {
          await admin
            .from("shared_queues")
            .update({ status: "played", played_at: now })
            .eq("id", nextItem.id);
        }
        await this.updateSessionInternalSettings(admin, party.id, {
          _skipVoters: [],
          _currentDedication: nextItem?.dedication
            ? {
                message: nextItem.dedication,
                fromName: nextItem.addedByName,
                trackTitle: nextItem.track.title,
              }
            : null,
        });
        await admin
          .from("party_sessions")
          .update({
            current_song: nextItem ? nextItem.track : null,
            is_playing: Boolean(nextItem),
            current_position_sec:
              nextItem && party.playbackMode === "hook_drop"
                ? nextItem.track.hookStartSec
                : 0,
            updated_at: now,
          })
          .eq("id", party.id);
      } else if (action.type === "remove_queue_item" && action.queueItemId) {
        await admin
          .from("shared_queues")
          .update({ status: "skipped" })
          .eq("id", action.queueItemId);
        await admin.from("party_sessions").update({ updated_at: now }).eq("id", party.id);
      } else if (action.type === "change_mood" && action.mood) {
        await this.updateSessionInternalSettings(admin, party.id, {
          _skipVoters: [],
          _currentDedication: null,
        });
        await admin
          .from("party_sessions")
          .update({
            mood: action.mood,
            occasion: action.mood,
            atmosphere_prompt: action.atmospherePrompt ?? party.atmospherePrompt,
            updated_at: now,
          })
          .eq("id", party.id);
        if (action.newTracks && action.newTracks.length > 0) {
          await admin
            .from("shared_queues")
            .update({ status: "skipped" })
            .eq("session_id", party.id)
            .eq("status", "queued");
          const [first, ...rest] = action.newTracks;
          await admin
            .from("party_sessions")
            .update({ current_song: first, is_playing: true, updated_at: now })
            .eq("id", party.id);
          if (rest.length > 0) {
            await admin.from("shared_queues").insert(
              rest.map((t, i) => ({
                session_id: party.id,
                song_snapshot: t,
                added_by_name: "VibeFlow Auto-DJ",
                status: "queued",
                votes_count: 1,
                position: i,
              }))
            );
          }
        }
      }
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;

    if (action.type === "toggle_play") {
      target.isPlaying = !target.isPlaying;
    } else if (action.type === "toggle_hook_mode") {
      target.playbackMode = target.playbackMode === "hook_drop" ? "full" : "hook_drop";
    } else if (action.type === "next") {
      target.queue = sortFairQueue(target.queue);
      const nextItem = target.queue.shift();
      target.currentTrack = nextItem ? nextItem.track : null;
      target.isPlaying = Boolean(nextItem);
      target.skipVoters = [];
      target.skipVotesCount = 0;
      target.currentDedication = nextItem?.dedication
        ? {
            message: nextItem.dedication,
            fromName: nextItem.addedByName,
            trackTitle: nextItem.track.title,
          }
        : null;
      if (nextItem) {
        target.playedTracks = target.playedTracks || [];
        target.playedTracks.unshift({
          track: nextItem.track,
          votes: nextItem.votesCount,
          addedByName: nextItem.addedByName,
          addedAt: now,
        });
        if (target.antakshariMode) {
          target.antakshariLetter = extractNextAntakshariLetter(nextItem.track.title);
          target.antakshariTurnStartedAt = now;
        }
      }
      target.currentPositionSec =
        nextItem && target.playbackMode === "hook_drop"
          ? nextItem.track.hookStartSec
          : 0;
    } else if (action.type === "remove_queue_item" && action.queueItemId) {
      target.queue = target.queue.filter((q) => q.id !== action.queueItemId);
    } else if (action.type === "change_mood" && action.mood) {
      target.mood = action.mood;
      target.occasion = action.mood;
      target.skipVoters = [];
      target.skipVotesCount = 0;
      target.currentDedication = null;
      if (action.atmospherePrompt !== undefined) {
        target.atmospherePrompt = action.atmospherePrompt;
      }
      if (action.newTracks && action.newTracks.length > 0) {
        const [first, ...rest] = action.newTracks;
        target.currentTrack = first;
        target.isPlaying = true;
        target.queue = rest.map((t, i) => ({
          id: `pq-${crypto.randomUUID()}`,
          sessionId: target.id,
          track: t,
          addedByName: "VibeFlow Auto-DJ",
          addedByUserId: null,
          status: "queued",
          votesCount: 1,
          position: i,
          createdAt: now,
          voters: [],
          skipVoters: [],
          skipVotes: 0,
        }));
      }
    }

    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  // ---------------- TELEMETRY & ADMIN ----------------
  async logApiUsage(entry: Omit<ApiUsageLog, "id" | "createdAt">): Promise<void> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("api_usage_logs").insert({
        provider: entry.provider,
        endpoint: entry.endpoint,
        status_code: entry.statusCode,
        latency_ms: entry.latencyMs,
      });
      return;
    }

    assertProductionDatabase();
    const store = readLocalStore();
    store.apiUsageLogs.unshift({
      id: `api-${crypto.randomUUID()}`,
      ...entry,
      createdAt: new Date().toISOString(),
    });
    if (store.apiUsageLogs.length > 200) {
      store.apiUsageLogs = store.apiUsageLogs.slice(0, 200);
    }
    writeLocalStore(store);
  },

  async logPlaybackError(entry: Omit<PlaybackErrorLog, "id" | "createdAt">): Promise<void> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("playback_errors").insert({
        user_id: entry.userId,
        song_external_id: entry.songExternalId,
        provider: entry.provider,
        error_message: entry.errorMessage,
      });
      return;
    }

    assertProductionDatabase();
    const store = readLocalStore();
    store.playbackErrors.unshift({
      id: `err-${crypto.randomUUID()}`,
      ...entry,
      createdAt: new Date().toISOString(),
    });
    if (store.playbackErrors.length > 200) {
      store.playbackErrors = store.playbackErrors.slice(0, 200);
    }
    writeLocalStore(store);
  },

  async recordGrowthMetric(input: {
    event:
      | "time_to_first_room"
      | "recap_share"
      | "vote"
      | "dedication"
      | "antakshari_round"
      | "room_hosted"
      | "skip_passed"
      | "game_started";
    valueMs?: number;
    hostKey?: string;
  }): Promise<void> {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("analytics_events").insert({
        event_name: input.event,
        properties: {
          valueMs: input.valueMs ?? null,
          hostKey: input.hostKey ?? null,
        },
      });
      return;
    }

    assertProductionDatabase();
    const store = readLocalStore();
    const gm = store.growthMetrics;
    if (input.event === "time_to_first_room" && typeof input.valueMs === "number") {
      gm.timeToFirstRoomMsSamples.push(Math.max(100, Math.min(120_000, Math.round(input.valueMs))));
      if (gm.timeToFirstRoomMsSamples.length > 200) {
        gm.timeToFirstRoomMsSamples = gm.timeToFirstRoomMsSamples.slice(-200);
      }
    } else if (input.event === "recap_share") {
      gm.recapShares += 1;
    } else if (input.event === "vote") {
      gm.votesCast += 1;
    } else if (input.event === "dedication") {
      gm.dedicationsSent += 1;
    } else if (input.event === "antakshari_round") {
      gm.antakshariRounds += 1;
    } else if (input.event === "room_hosted" && input.hostKey) {
      gm.roomsHostedByUser[input.hostKey] = (gm.roomsHostedByUser[input.hostKey] || 0) + 1;
    }
    writeLocalStore(store);
  },

  async getAdminOverview() {
    const users = await this.listUsers();
    const parties = await this.listActiveParties();
    const playlists = await this.listPlaylists();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const [
        { data: events },
        { data: apiLogs },
        { data: pbErrors },
        { data: settingsRow },
        { count: cachedSongsCount },
      ] = await Promise.all([
        admin
          .from("analytics_events")
          .select("event_name, properties")
          .order("created_at", { ascending: false })
          .limit(500),
        admin
          .from("api_usage_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(40),
        admin
          .from("playback_errors")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(40),
        admin
          .from("platform_settings")
          .select("value")
          .eq("key", "party_mode_defaults")
          .maybeSingle(),
        admin.from("songs").select("id", { count: "exact", head: true }),
      ]);

      const samples: number[] = [];
      const hosts: Record<string, number> = {};
      let recapShares = 0;
      let votesCast = 0;
      let dedicationsSent = 0;
      let antakshariRounds = 0;
      for (const ev of events || []) {
        const props = (ev.properties || {}) as Record<string, unknown>;
        if (ev.event_name === "time_to_first_room" && typeof props.valueMs === "number") {
          samples.push(props.valueMs);
        } else if (ev.event_name === "recap_share") recapShares += 1;
        else if (ev.event_name === "vote") votesCast += 1;
        else if (ev.event_name === "dedication") dedicationsSent += 1;
        else if (ev.event_name === "antakshari_round") antakshariRounds += 1;
        else if (ev.event_name === "room_hosted" && typeof props.hostKey === "string") {
          hosts[props.hostKey] = (hosts[props.hostKey] || 0) + 1;
        }
      }
      const gm = {
        timeToFirstRoomMsSamples: samples,
        recapShares,
        votesCast,
        dedicationsSent,
        antakshariRounds,
        roomsHostedByUser: hosts,
      };
      const avgTimeToFirstRoomMs =
        gm.timeToFirstRoomMsSamples.length > 0
          ? Math.round(
              gm.timeToFirstRoomMsSamples.reduce((a, b) => a + b, 0) /
                gm.timeToFirstRoomMsSamples.length
            )
          : 0;
      const totalParticipants = parties.reduce((acc, p) => acc + p.participants.length, 0);
      const totalQueued = parties.reduce((acc, p) => acc + p.queue.length, 0);
      const hostEntries = Object.values(gm.roomsHostedByUser);

      return {
        mode: "supabase",
        integrations: {
          supabase: true,
          youtube: Boolean(env.youtubeApiKey),
          spotify: Boolean(env.spotifyClientId && env.spotifyClientSecret),
          itunes: true,
          lrclib: true,
        },
        counts: {
          users: users.length,
          activeParties: parties.length,
          playlists: playlists.length,
          cachedTracks: cachedSongsCount || 0,
          apiCallsLogged: (apiLogs || []).length,
          playbackErrors: (pbErrors || []).length,
        },
        growth: {
          avgTimeToFirstRoomMs,
          guestsPerRoom:
            parties.length > 0 ? Number((totalParticipants / parties.length).toFixed(1)) : 0,
          songsQueuedPerGuest:
            totalParticipants > 0 ? Number((totalQueued / totalParticipants).toFixed(1)) : 0,
          recapShares: gm.recapShares,
          roomsHostedPerUser:
            hostEntries.length > 0
              ? Number((hostEntries.reduce((a, b) => a + b, 0) / hostEntries.length).toFixed(1))
              : 0,
          votesCast: gm.votesCast,
          dedicationsSent: gm.dedicationsSent,
          antakshariRounds: gm.antakshariRounds,
        },
        users,
        parties,
        playlists,
        apiUsageLogs: (apiLogs || []).map((l) => ({
          id: l.id,
          provider: l.provider,
          endpoint: l.endpoint,
          statusCode: l.status_code,
          latencyMs: l.latency_ms,
          createdAt: l.created_at,
        })),
        playbackErrors: (pbErrors || []).map((e) => ({
          id: e.id,
          userId: e.user_id,
          songExternalId: e.song_external_id,
          provider: e.provider,
          errorMessage: e.error_message,
          createdAt: e.created_at,
        })),
        platformSettings: (settingsRow?.value as {
          defaultPlaybackMode: "hook_drop" | "full";
          maxQueueSize: number;
          featuredHeadline: string;
          partyModeEnabled: boolean;
        }) || {
          defaultPlaybackMode: "hook_drop",
          maxQueueSize: 100,
          featuredHeadline: "Turn Any Room Into The Main Stage",
          partyModeEnabled: true,
        },
      };
    }

    assertProductionDatabase();
    const store = readLocalStore();
    const gm = store.growthMetrics;

    const avgTimeToFirstRoomMs =
      gm.timeToFirstRoomMsSamples.length > 0
        ? Math.round(
            gm.timeToFirstRoomMsSamples.reduce((a, b) => a + b, 0) /
              gm.timeToFirstRoomMsSamples.length
          )
        : 0;
    const totalParticipants = parties.reduce((acc, p) => acc + p.participants.length, 0);
    const totalQueued = parties.reduce((acc, p) => acc + p.queue.length, 0);
    const guestsPerRoom =
      parties.length > 0 ? Number((totalParticipants / parties.length).toFixed(1)) : 0;
    const songsQueuedPerGuest =
      totalParticipants > 0 ? Number((totalQueued / totalParticipants).toFixed(1)) : 0;
    const hostEntries = Object.values(gm.roomsHostedByUser);
    const roomsHostedPerUser =
      hostEntries.length > 0
        ? Number((hostEntries.reduce((a, b) => a + b, 0) / hostEntries.length).toFixed(1))
        : 0;

    return {
      mode: "local",
      integrations: {
        supabase: false,
        youtube: Boolean(env.youtubeApiKey),
        spotify: Boolean(env.spotifyClientId && env.spotifyClientSecret),
        itunes: true,
        lrclib: true,
      },
      counts: {
        users: users.length,
        activeParties: parties.length,
        playlists: playlists.length,
        cachedTracks: Object.keys(store.cachedTracks).length,
        apiCallsLogged: store.apiUsageLogs.length,
        playbackErrors: store.playbackErrors.length,
      },
      growth: {
        avgTimeToFirstRoomMs,
        guestsPerRoom,
        songsQueuedPerGuest,
        recapShares: gm.recapShares,
        roomsHostedPerUser,
        votesCast: gm.votesCast,
        dedicationsSent: gm.dedicationsSent,
        antakshariRounds: gm.antakshariRounds,
      },
      users,
      parties,
      playlists,
      apiUsageLogs: store.apiUsageLogs.slice(0, 40),
      playbackErrors: store.playbackErrors.slice(0, 40),
      platformSettings: store.platformSettings,
    };
  },

  async updatePlatformSettings(
    settings: Partial<ReturnType<typeof readLocalStore>["platformSettings"]>
  ) {
    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const { data: row } = await admin
        .from("platform_settings")
        .select("value")
        .eq("key", "party_mode_defaults")
        .maybeSingle();
      const merged = {
        ...((row?.value as Record<string, unknown>) || {
          defaultPlaybackMode: "hook_drop",
          maxQueueSize: 100,
          featuredHeadline: "Turn Any Room Into The Main Stage",
          partyModeEnabled: true,
        }),
        ...settings,
      };
      await admin.from("platform_settings").upsert({
        key: "party_mode_defaults",
        value: merged,
        updated_at: new Date().toISOString(),
      });
      return merged;
    }

    assertProductionDatabase();
    const store = readLocalStore();
    store.platformSettings = { ...store.platformSettings, ...settings };
    writeLocalStore(store);
    return store.platformSettings;
  },
};
