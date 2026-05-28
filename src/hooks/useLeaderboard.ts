"use client";

import { useState, useCallback } from "react";
import type { LeaderboardEntry } from "@/types";

interface UseLeaderboardReturn {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  fetchLeaderboard: (gameSlug: string) => Promise<void>;
  submitScore: (
    gameSlug: string,
    username: string,
    score: number
  ) => Promise<boolean>;
}

export function useLeaderboard(): UseLeaderboardReturn {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const fetchLeaderboard = useCallback(async (gameSlug: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/scores?game=${encodeURIComponent(gameSlug)}`);
      if (!res.ok) throw new Error("Failed to load leaderboard");
      const data = (await res.json()) as LeaderboardEntry[];
      setEntries(data.map((e, i) => ({ ...e, rank: i + 1 })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  const submitScore = useCallback(
    async (gameSlug: string, username: string, score: number): Promise<boolean> => {
      try {
        const res = await fetch("/api/scores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ game: gameSlug, username, score }),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    []
  );

  return { entries, loading, error, fetchLeaderboard, submitScore };
}
