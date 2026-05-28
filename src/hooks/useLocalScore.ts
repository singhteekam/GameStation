"use client";

/**
 * Thin React wrapper around scoreService.
 * Keeps the same interface so every existing game component works unchanged.
 * New components should call scoreService directly.
 */

import { useState, useCallback, useEffect } from "react";
import type { LocalScore, ScoreEntry } from "@/types";
import { scoreService } from "@/lib/scoreService";
import { useGameStore } from "@/store/gameStore";

interface UseLocalScoreReturn {
  localScore: LocalScore;
  saveScore: (score: number, level?: number) => void;
  resetScore: () => void;
}

export function useLocalScore(gameSlug: string): UseLocalScoreReturn {
  const { displayName } = useGameStore();
  const [localScore, setLocalScore] = useState<LocalScore>({
    bestScore: 0, gamesPlayed: 0, lastPlayed: "", history: [],
  });

  useEffect(() => {
    scoreService.getStats(gameSlug).then((stats) => {
      setLocalScore({
        bestScore:   stats.bestScore,
        gamesPlayed: stats.gamesPlayed,
        lastPlayed:  stats.lastPlayed,
        history: stats.recentGames.map((r): ScoreEntry => ({
          score: r.score,
          date:  r.playedAt,
          ...(r.extra?.level !== undefined && { level: r.extra.level as number }),
        })),
      });
    });
  }, [gameSlug]);

  const saveScore = useCallback(
    (score: number, level?: number) => {
      scoreService
        .saveScore(gameSlug, score, {
          ...(level !== undefined && { extra: { level } }),
          username: displayName || "Anonymous",
        })
        .then(() => scoreService.getStats(gameSlug))
        .then((stats) => {
          setLocalScore({
            bestScore:   stats.bestScore,
            gamesPlayed: stats.gamesPlayed,
            lastPlayed:  stats.lastPlayed,
            history: stats.recentGames.map((r): ScoreEntry => ({
              score: r.score,
              date:  r.playedAt,
              ...(r.extra?.level !== undefined && { level: r.extra.level as number }),
            })),
          });
        });
    },
    [gameSlug],
  );

  const resetScore = useCallback(() => {
    // Clear the gs_v2_ key directly so the service returns zeros on next read
    try { localStorage.removeItem(`gs_v2_${gameSlug}`); } catch { /* ignore */ }
    setLocalScore({ bestScore: 0, gamesPlayed: 0, lastPlayed: "", history: [] });
  }, [gameSlug]);

  return { localScore, saveScore, resetScore };
}
