"use client";

import { useRef, useState, useCallback } from "react";
import type { MineCell, MinesweeperConfig, MinesweeperDifficulty } from "@/types";
import { audioManager } from "@/lib/audioManager";

export const CONFIGS: Record<MinesweeperDifficulty, MinesweeperConfig> = {
  easy:   { rows: 9,  cols: 9,  mines: 10 },
  medium: { rows: 16, cols: 16, mines: 40 },
  hard:   { rows: 16, cols: 30, mines: 99 },
};

type GameStatus = "idle" | "playing" | "won" | "lost";

function buildEmptyBoard(rows: number, cols: number): MineCell[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      isMine: false,
      isRevealed: false,
      isFlagged: false,
      adjacentMines: 0,
    }))
  );
}

function placeMines(
  board: MineCell[][],
  rows: number,
  cols: number,
  mines: number,
  safeR: number,
  safeC: number
): MineCell[][] {
  const b = board.map((r) => r.map((c) => ({ ...c })));
  let placed = 0;
  while (placed < mines) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    // Safe zone: first click + surrounding 3x3
    if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
    if (b[r][c].isMine) continue;
    b[r][c].isMine = true;
    placed++;
  }

  // Calculate adjacentMines
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (b[r][c].isMine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && b[nr][nc].isMine) {
            count++;
          }
        }
      }
      b[r][c].adjacentMines = count;
    }
  }
  return b;
}

function floodReveal(
  board: MineCell[][],
  rows: number,
  cols: number,
  startR: number,
  startC: number
): MineCell[][] {
  const b = board.map((r) => r.map((c) => ({ ...c })));
  const queue: [number, number][] = [[startR, startC]];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    const key = `${r},${c}`;
    if (visited.has(key)) continue;
    visited.add(key);

    if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
    const cell = b[r][c];
    if (cell.isRevealed || cell.isFlagged || cell.isMine) continue;

    cell.isRevealed = true;
    cell.isNew      = true;

    if (cell.adjacentMines === 0) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          queue.push([r + dr, c + dc]);
        }
      }
    }
  }
  return b;
}

export function useMinesweeper() {
  const [board, setBoard]       = useState<MineCell[][]>([]);
  const [difficulty, setDiff]   = useState<MinesweeperDifficulty>("easy");
  const [status, setStatus]     = useState<GameStatus>("idle");
  const [minesLeft, setMinesLeft] = useState(0);
  const [timeElapsed, setTime]  = useState(0);
  const [firstClick, setFirst]  = useState(true);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const config   = CONFIGS[difficulty];

  const startGame = useCallback((diff: MinesweeperDifficulty) => {
    setDiff(diff);
    const cfg = CONFIGS[diff];
    setBoard(buildEmptyBoard(cfg.rows, cfg.cols));
    setStatus("idle");
    setMinesLeft(cfg.mines);
    setTime(0);
    setFirst(true);
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  const reveal = useCallback((row: number, col: number) => {
    setBoard((prev) => {
      const cell = prev[row]?.[col];
      if (!cell || cell.isRevealed || cell.isFlagged) return prev;

      let b = prev;

      // First click: place mines now, guaranteed safe
      if (firstClick) {
        setFirst(false);
        b = placeMines(prev, config.rows, config.cols, config.mines, row, col);

        // Start timer
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => setTime((t) => t + 1), 1000);
        setStatus("playing");
      }

      if (b[row][col].isMine) {
        // Reveal all mines
        const revealed = b.map((r, ri) =>
          r.map((c, ci) => (c.isMine ? { ...c, isRevealed: true } : { ...c, isNew: ri === row && ci === col }))
        );
        if (timerRef.current) clearInterval(timerRef.current);
        setStatus("lost");
        audioManager?.play("mineExplode");
        return revealed;
      }

      const flooded = floodReveal(b, config.rows, config.cols, row, col);

      // Check win
      const unrevealed = flooded.flat().filter((c) => !c.isRevealed && !c.isMine);
      if (unrevealed.length === 0) {
        if (timerRef.current) clearInterval(timerRef.current);
        setStatus("won");
        audioManager?.play("levelComplete");
      }

      return flooded;
    });
  }, [firstClick, config]);

  const flag = useCallback((row: number, col: number) => {
    setBoard((prev) => {
      const cell = prev[row]?.[col];
      if (!cell || cell.isRevealed) return prev;
      const updated = prev.map((r, ri) =>
        r.map((c, ci) =>
          ri === row && ci === col ? { ...c, isFlagged: !c.isFlagged } : c
        )
      );
      const flagged = updated.flat().filter((c) => c.isFlagged).length;
      setMinesLeft(config.mines - flagged);
      return updated;
    });
  }, [config.mines]);

  const resetNewFlags = useCallback(() => {
    setBoard((prev) =>
      prev.map((r) => r.map((c) => ({ ...c, isNew: false })))
    );
  }, []);

  return {
    board, difficulty, status, minesLeft, timeElapsed, config,
    startGame, reveal, flag, resetNewFlags,
  };
}

// Number colors (classic Minesweeper palette)
export const NUMBER_COLORS: Record<number, string> = {
  1: "#2196F3",
  2: "#4CAF50",
  3: "#FF5722",
  4: "#9C27B0",
  5: "#795548",
  6: "#00BCD4",
  7: "#000000",
  8: "#9E9E9E",
};
