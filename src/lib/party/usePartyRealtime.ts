"use client";

import { useEffect, useRef } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { PartyReaction } from "@/types/music";

interface UsePartyRealtimeOptions {
  code: string;
  sessionId?: string;
  onRefresh: () => void;
  onReactionBurst?: (reaction: PartyReaction) => void;
}

/**
 * Subscribes to both Supabase Postgres Changes and Realtime Broadcast
 * so votes, queue additions, games, and emoji reactions sync across devices in under 500ms.
 */
export function usePartyRealtime({
  code,
  sessionId,
  onRefresh,
  onReactionBurst,
}: UsePartyRealtimeOptions) {
  const channelRef = useRef<ReturnType<
    NonNullable<ReturnType<typeof createSupabaseBrowserClient>>["channel"]
  > | null>(null);
  const onRefreshRef = useRef(onRefresh);
  const onReactionBurstRef = useRef(onReactionBurst);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
    onReactionBurstRef.current = onReactionBurst;
  }, [onRefresh, onReactionBurst]);

  useEffect(() => {
    const cleanCode = code.toUpperCase();
    if (!cleanCode) return;

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel(`vibeflow-room-${cleanCode}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "reaction" }, ({ payload }) => {
        if (payload && onReactionBurstRef.current) {
          onReactionBurstRef.current(payload as PartyReaction);
        }
      })
      .on("broadcast", { event: "sync" }, () => {
        onRefreshRef.current();
      });

    if (sessionId) {
      const filter = `session_id=eq.${sessionId}`;
      channel
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "party_sessions", filter: `id=eq.${sessionId}` },
          () => onRefreshRef.current()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "shared_queues", filter },
          () => onRefreshRef.current()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "votes", filter },
          () => onRefreshRef.current()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "party_participants", filter },
          () => onRefreshRef.current()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "reactions", filter },
          () => onRefreshRef.current()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "games", filter },
          () => onRefreshRef.current()
        );
    }

    channel.subscribe();
    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [code, sessionId]);

  const broadcastSync = () => {
    void channelRef.current?.send({
      type: "broadcast",
      event: "sync",
      payload: { ts: Date.now() },
    });
  };

  const broadcastReaction = (reaction: PartyReaction) => {
    void channelRef.current?.send({
      type: "broadcast",
      event: "reaction",
      payload: reaction,
    });
  };

  return { broadcastSync, broadcastReaction };
}
