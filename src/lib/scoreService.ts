/**
 * scoreService — single source of truth for game scores.
 *
 * Currently backed by localStorage. Designed to swap to a real API with
 * zero component changes when auth + DB are added. Migration path:
 *
 *   1. Each public method is already `async`.
 *   2. Replace `_readLocal` / `_writeLocal` with `fetch("/api/scores/...")`.
 *   3. Add optimistic writes: write localStorage first, then POST to API,
 *      roll back on failure.
 *   4. The `extra` field on ScoreRecord carries game-specific data (difficulty,
 *      level reached, guess count, etc.) that maps naturally to a JSONB column.
 *
 * Future DB schema sketch:
 *   scores (id UUID PK, user_id UUID FK, game_slug TEXT, score INT,
 *           played_at TIMESTAMPTZ, duration_secs INT, extra JSONB)
 */

import type { ScoreRecord, GameStats } from "@/types";

const KEY = (slug: string) => `gs_v2_${slug}`;
const MAX_RECENT = 10;

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function empty(gameSlug: string): GameStats {
  return { gameSlug, bestScore: 0, gamesPlayed: 0, lastPlayed: "", recentGames: [] };
}

function readLocal(gameSlug: string): GameStats {
  if (typeof window === "undefined") return empty(gameSlug);
  try {
    const raw = localStorage.getItem(KEY(gameSlug));
    if (raw) return JSON.parse(raw) as GameStats;
  } catch { /* ignore parse errors */ }
  return empty(gameSlug);
}

function writeLocal(stats: GameStats): void {
  try { localStorage.setItem(KEY(stats.gameSlug), JSON.stringify(stats)); }
  catch { /* ignore quota errors */ }
}

export const scoreService = {
  /**
   * Persist a completed-game score.
   *
   * TODO (when auth is ready):
   *   const session = await getSession();
   *   if (session?.user) {
   *     await fetch("/api/scores", {
   *       method: "POST",
   *       headers: { "Content-Type": "application/json" },
   *       body: JSON.stringify({ ...record, userId: session.user.id }),
   *     });
   *   }
   */
  async saveScore(
    gameSlug: string,
    score: number,
    opts?: { durationSecs?: number; extra?: Record<string, unknown>; username?: string },
  ): Promise<ScoreRecord> {
    const record: ScoreRecord = {
      id:       uuid(),
      gameSlug,
      score,
      playedAt: new Date().toISOString(),
      durationSecs: opts?.durationSecs,
      extra: opts?.extra,
    };

    // Save locally first (always works, even offline)
    const stats = readLocal(gameSlug);
    stats.gamesPlayed++;
    stats.lastPlayed = record.playedAt;
    if (score > stats.bestScore) stats.bestScore = score;
    stats.recentGames = [record, ...stats.recentGames].slice(0, MAX_RECENT);
    writeLocal(stats);

    // POST to leaderboard API (non-fatal if it fails)
    if (typeof window !== "undefined") {
      try {
        const sessionRes = await fetch("/api/game-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameSlug }),
        });
        if (sessionRes.ok) {
          const { token } = (await sessionRes.json()) as { token: string | null };
          if (token !== null) {
            await fetch("/api/scores", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                game: gameSlug,
                username: opts?.username || "Anonymous",
                score,
                token,
              }),
            });
          }
        }
      } catch { /* network errors are non-fatal — local score already saved */ }
    }

    return record;
  },

  /**
   * Fetch aggregated stats for one game.
   * TODO: replace with fetch(`/api/scores/${gameSlug}`)
   */
  async getStats(gameSlug: string): Promise<GameStats> {
    return readLocal(gameSlug);
  },

  /**
   * Fetch stats for every game the user has played (hub / profile page).
   * TODO: replace with fetch("/api/scores")
   */
  async getAllStats(): Promise<GameStats[]> {
    if (typeof window === "undefined") return [];
    return Object.keys(localStorage)
      .filter((k) => k.startsWith("gs_v2_"))
      .map((k) => {
        try { return JSON.parse(localStorage.getItem(k)!) as GameStats; }
        catch { return null; }
      })
      .filter(Boolean) as GameStats[];
  },
};
