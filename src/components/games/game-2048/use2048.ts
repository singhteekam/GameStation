"use client";

// Ported from he-is-talha/html-css-javascript-games 2048
// Original logic: moveRight/Left/Up/Down → combineRow/Column → move again → generate
// Fixed original bug: combineRow checked across row boundaries (i and i+1 for all i<15)
// Proper fix: operate on isolated rows/columns

import { useState, useCallback, useEffect } from "react";
import { audioManager } from "@/lib/audioManager";

export type Grid = number[][];
type Direction = "left" | "right" | "up" | "down";

// ─── Pure grid functions (ported from original script.js) ─────────────────────

function emptyGrid(): Grid {
  return Array.from({ length: 4 }, () => Array(4).fill(0));
}

// Original: filter zeros → concat zeros (slide left)
function slideLeft(row: number[]): { out: number[]; score: number } {
  const filtered = row.filter((n) => n !== 0);
  let score = 0;
  // Original combineRow logic: merge same adjacent values
  for (let i = 0; i < filtered.length - 1; i++) {
    if (filtered[i] === filtered[i + 1]) {
      filtered[i] *= 2;
      score += filtered[i];
      filtered.splice(i + 1, 1);
    }
  }
  while (filtered.length < 4) filtered.push(0);
  return { out: filtered, score };
}

function slideRight(row: number[]): { out: number[]; score: number } {
  const rev = [...row].reverse();
  const { out, score } = slideLeft(rev);
  return { out: out.reverse(), score };
}

function applyMove(grid: Grid, dir: Direction): { grid: Grid; score: number; moved: boolean } {
  const newGrid = grid.map((r) => [...r]);
  let totalScore = 0;
  let moved = false;

  if (dir === "left" || dir === "right") {
    for (let r = 0; r < 4; r++) {
      const { out, score } = dir === "left" ? slideLeft(newGrid[r]) : slideRight(newGrid[r]);
      if (out.join() !== newGrid[r].join()) moved = true;
      newGrid[r]   = out;
      totalScore  += score;
    }
  } else {
    // Transpose, slide, transpose back
    for (let c = 0; c < 4; c++) {
      const col = [newGrid[0][c], newGrid[1][c], newGrid[2][c], newGrid[3][c]];
      const { out, score } = dir === "up" ? slideLeft(col) : slideRight(col);
      for (let r = 0; r < 4; r++) {
        if (newGrid[r][c] !== out[r]) moved = true;
        newGrid[r][c] = out[r];
      }
      totalScore += score;
    }
  }

  return { grid: newGrid, score: totalScore, moved };
}

function addTile(grid: Grid): Grid {
  const empty: [number, number][] = [];
  grid.forEach((row, r) => row.forEach((v, c) => { if (v === 0) empty.push([r, c]); }));
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const newGrid = grid.map((row) => [...row]);
  newGrid[r][c] = Math.random() < 0.9 ? 2 : 4;
  return newGrid;
}

function hasWon(grid: Grid): boolean {
  return grid.some((row) => row.some((v) => v >= 2048));
}

function hasMoves(grid: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
    }
  }
  return false;
}

// ─── Tile colours (from original addColours) ──────────────────────────────────
const TILE_COLORS: Record<number, { bg: string; text: string }> = {
  0:    { bg: "#2a2a3a", text: "transparent" },
  2:    { bg: "#eee4da", text: "#776e65" },
  4:    { bg: "#ede0c8", text: "#776e65" },
  8:    { bg: "#f2b179", text: "#f9f6f2" },
  16:   { bg: "#f59563", text: "#f9f6f2" },
  32:   { bg: "#f67c5f", text: "#f9f6f2" },
  64:   { bg: "#f65e3b", text: "#f9f6f2" },
  128:  { bg: "#edcf72", text: "#f9f6f2" },
  256:  { bg: "#edcc61", text: "#f9f6f2" },
  512:  { bg: "#edc850", text: "#f9f6f2" },
  1024: { bg: "#edc53f", text: "#f9f6f2" },
  2048: { bg: "#edc22e", text: "#f9f6f2" },
};

export function getTileStyle(value: number): { bg: string; text: string; fontSize: string } {
  const base = TILE_COLORS[value] ?? { bg: "#3c3a32", text: "#f9f6f2" };
  const fontSize = value >= 1024 ? "1.1rem" : value >= 128 ? "1.5rem" : "1.9rem";
  return { ...base, fontSize };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function use2048() {
  const [grid,  setGrid]  = useState<Grid>(() => addTile(addTile(emptyGrid())));
  const [score, setScore] = useState(0);
  const [best,  setBest]  = useState(0);
  const [won,   setWon]   = useState(false);
  const [over,  setOver]  = useState(false);

  const move = useCallback((dir: Direction) => {
    if (over || won) return;
    setGrid((prev) => {
      const { grid: next, score: gained, moved } = applyMove(prev, dir);
      if (!moved) return prev;

      audioManager?.play("paddleHit");
      const withTile = addTile(next);

      setScore((s) => {
        const ns = s + gained;
        setBest((b) => Math.max(b, ns));
        return ns;
      });

      if (hasWon(withTile)) {
        setWon(true);
        audioManager?.play("levelComplete");
      } else if (!hasMoves(withTile)) {
        setOver(true);
        audioManager?.play("lifeLost");
      }

      return withTile;
    });
  }, [over, won]);

  const restart = useCallback(() => {
    setGrid(addTile(addTile(emptyGrid())));
    setScore(0);
    setWon(false);
    setOver(false);
  }, []);

  // Keyboard
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft")  { e.preventDefault(); move("left");  }
      if (e.key === "ArrowRight") { e.preventDefault(); move("right"); }
      if (e.key === "ArrowUp")    { e.preventDefault(); move("up");    }
      if (e.key === "ArrowDown")  { e.preventDefault(); move("down");  }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [move]);

  return { grid, score, best, won, over, move, restart };
}
