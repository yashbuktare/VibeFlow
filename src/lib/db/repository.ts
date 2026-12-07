import crypto from "crypto";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { readLocalStore, writeLocalStore } from "@/lib/db/local-store";
import type {
  AlbumSummary,
  ApiUsageLog,
  FavoriteItem,
  ListeningHistoryEntry,
  PartyMoodSlug,
  PartyPlaybackMode,
  PartyQueueItem,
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
    const store = readLocalStore();
    for (const t of tracks) {
      store.cachedTracks[t.id] = t;
    }
    writeLocalStore(store);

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
    }
  },

  async getCachedTrack(id: string): Promise<Track | null> {
    const store = readLocalStore();
    return store.cachedTracks[id] || null;
  },

  async getCachedYouTubeIds(cacheKey: string): Promise<string[] | null> {
    const store = readLocalStore();
    const hit = store.youtubeVideoCache?.[cacheKey];
    if (hit && hit.length > 0) return hit;

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const [titlePart] = cacheKey.split("::");
      if (titlePart) {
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
    }
    return null;
  },

  async saveCachedYouTubeIds(cacheKey: string, ids: string[]): Promise<void> {
    if (!ids.length) return;
    const store = readLocalStore();
    if (!store.youtubeVideoCache) store.youtubeVideoCache = {};
    store.youtubeVideoCache[cacheKey] = ids;
    writeLocalStore(store);

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      const [titlePart] = cacheKey.split("::");
      if (titlePart) {
        await admin
          .from("songs")
          .update({ youtube_video_id: ids[0] })
          .ilike("title", titlePart)
          .is("youtube_video_id", null);
      }
    }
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
    atmospherePrompt: string;
    playbackMode: PartyPlaybackMode;
    initialTracks: Track[];
  }): Promise<PartySession> {
    const code = generatePartyCode();
    const now = new Date().toISOString();
    const firstTrack = input.initialTracks[0] || null;
    const remainingTracks = input.initialTracks.slice(1);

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

      if (!error && sessionRow) {
        if (remainingTracks.length > 0) {
          await admin.from("shared_queues").insert(
            remainingTracks.map((t, i) => ({
              session_id: sessionRow.id,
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
          session_id: sessionRow.id,
          user_id: input.hostUserId,
          participant_token: input.hostUserId || `host-${code}`,
          display_name: input.hostName,
          role: "host",
        });
        const hydrated = await this.getPartyByCode(code);
        if (hydrated) return hydrated;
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
    }));

    const party: PartySession = {
      id: sessionId,
      code,
      title: input.title,
      hostUserId: input.hostUserId,
      hostName: input.hostName,
      mood: input.mood,
      atmospherePrompt: input.atmospherePrompt,
      isActive: true,
      isPlaying: Boolean(firstTrack),
      currentTrack: firstTrack,
      currentPositionSec:
        firstTrack && input.playbackMode === "hook_drop"
          ? firstTrack.hookStartSec
          : 0,
      playbackMode: input.playbackMode,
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
          token: input.hostUserId || `host-${code}`,
          displayName: input.hostName,
          role: "host",
          isOnline: true,
          joinedAt: now,
          lastSeenAt: now,
        },
      ],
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

      const [{ data: queueRows }, { data: partRows }, { data: voteRows }] = await Promise.all([
        admin
          .from("shared_queues")
          .select("*")
          .eq("session_id", session.id)
          .eq("status", "queued")
          .order("votes_count", { ascending: false })
          .order("position", { ascending: true }),
        admin
          .from("party_participants")
          .select("*")
          .eq("session_id", session.id)
          .order("joined_at", { ascending: true }),
        admin
          .from("votes")
          .select("queue_item_id, voter_identifier")
          .eq("session_id", session.id),
      ]);

      const voterMap = new Map<string, string[]>();
      for (const v of voteRows || []) {
        const list = voterMap.get(v.queue_item_id) || [];
        list.push(v.voter_identifier);
        voterMap.set(v.queue_item_id, list);
      }

      return {
        id: session.id,
        code: session.code,
        title: session.title,
        hostUserId: session.host_user_id,
        hostName: session.host_name,
        mood: session.mood,
        atmospherePrompt: session.atmosphere_prompt || "",
        isActive: session.is_active,
        isPlaying: session.is_playing,
        currentTrack: session.current_song as Track | null,
        currentPositionSec: session.current_position_sec || 0,
        playbackMode: session.playback_mode,
        settings: session.settings || {
          allowGuestAdd: true,
          allowGuestVote: true,
          allowGuestSkip: false,
        },
        queue: (queueRows || []).map((q) => ({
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
        })),
        participants: (partRows || []).map((p) => ({
          id: p.id,
          sessionId: p.session_id,
          token: p.participant_token,
          displayName: p.display_name,
          role: p.role,
          isOnline: p.is_online,
          joinedAt: p.joined_at,
          lastSeenAt: p.last_seen_at,
        })),
        createdAt: session.created_at,
        updatedAt: session.updated_at,
      };
    }

    const store = readLocalStore();
    const party = store.parties.find((p) => p.code === cleanCode);
    if (!party) return null;
    party.queue.sort((a, b) => b.votesCount - a.votesCount || a.position - b.position);
    return party;
  },

  async joinParty(code: string, token: string, displayName: string): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("party_participants").upsert(
        {
          session_id: party.id,
          participant_token: token,
          display_name: displayName,
          role: "guest",
          is_online: true,
          last_seen_at: now,
        },
        { onConflict: "session_id,participant_token" }
      );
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
    addedByUserId: string | null
  ): Promise<PartySession | null> {
    const party = await this.getPartyByCode(code);
    if (!party) return null;
    const now = new Date().toISOString();

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("shared_queues").insert({
        session_id: party.id,
        song_snapshot: track,
        added_by_user_id: addedByUserId,
        added_by_name: addedByName,
        status: "queued",
        votes_count: 1,
        position: party.queue.length + 1,
      });
      await admin.from("party_sessions").update({ updated_at: now }).eq("id", party.id);
      return this.getPartyByCode(code);
    }

    const store = readLocalStore();
    const target = store.parties.find((p) => p.code === party.code);
    if (!target) return null;

    if (!target.currentTrack) {
      target.currentTrack = track;
      target.isPlaying = true;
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
      });
    }
    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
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
              .update({ vote_value: delta })
              .eq("id", existingVote.id);
            countDelta = delta * 2;
          }
        } else {
          await admin.from("votes").insert({
            queue_item_id: queueItemId,
            session_id: party.id,
            voter_identifier: voterToken,
            vote_value: delta,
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
            .update({ status: "played" })
            .eq("id", nextItem.id);
        }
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
        await admin
          .from("party_sessions")
          .update({
            mood: action.mood,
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
                added_by_name: "VibeFlow AI DJ",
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
      target.queue.sort((a, b) => b.votesCount - a.votesCount || a.position - b.position);
      const nextItem = target.queue.shift();
      target.currentTrack = nextItem ? nextItem.track : null;
      target.isPlaying = Boolean(nextItem);
      target.currentPositionSec =
        nextItem && target.playbackMode === "hook_drop"
          ? nextItem.track.hookStartSec
          : 0;
    } else if (action.type === "remove_queue_item" && action.queueItemId) {
      target.queue = target.queue.filter((q) => q.id !== action.queueItemId);
    } else if (action.type === "change_mood" && action.mood) {
      target.mood = action.mood;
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
          addedByName: "VibeFlow DJ",
          addedByUserId: null,
          status: "queued",
          votesCount: 1,
          position: i,
          createdAt: now,
          voters: [],
        }));
      }
    }

    target.updatedAt = now;
    writeLocalStore(store);
    return this.getPartyByCode(code);
  },

  // ---------------- TELEMETRY & ADMIN ----------------
  async logApiUsage(entry: Omit<ApiUsageLog, "id" | "createdAt">): Promise<void> {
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

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("api_usage_logs").insert({
        provider: entry.provider,
        endpoint: entry.endpoint,
        status_code: entry.statusCode,
        latency_ms: entry.latencyMs,
      });
    }
  },

  async logPlaybackError(entry: Omit<PlaybackErrorLog, "id" | "createdAt">): Promise<void> {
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

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("playback_errors").insert({
        user_id: entry.userId,
        song_external_id: entry.songExternalId,
        provider: entry.provider,
        error_message: entry.errorMessage,
      });
    }
  },

  async recordGrowthMetric(input: {
    event:
      | "time_to_first_room"
      | "recap_share"
      | "vote"
      | "dedication"
      | "antakshari_round"
      | "room_hosted";
    valueMs?: number;
    hostKey?: string;
  }): Promise<void> {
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
    const store = readLocalStore();
    const users = await this.listUsers();
    const parties = await this.listActiveParties();
    const playlists = await this.listPlaylists();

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
      mode: isSupabaseConfigured() ? "supabase" : "local",
      integrations: {
        supabase: isSupabaseConfigured(),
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
    const store = readLocalStore();
    store.platformSettings = { ...store.platformSettings, ...settings };
    writeLocalStore(store);

    const admin = createSupabaseAdminClient();
    if (isSupabaseConfigured() && admin) {
      await admin.from("platform_settings").upsert({
        key: "party_mode_defaults",
        value: store.platformSettings,
        updated_at: new Date().toISOString(),
      });
    }
    return store.platformSettings;
  },
};
