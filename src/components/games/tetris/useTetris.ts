"use client";

import { useRef, useCallback } from "react";
import { audioManager } from "@/lib/audioManager";

// ─── Board dimensions ─────────────────────────────────────────────────────────
export const COLS = 10;
export const ROWS = 20;
export const CELL = 28;
export const BOARD_W = COLS * CELL;   // 280
export const BOARD_H = ROWS * CELL;   // 560
export const SIDEBAR_W = 100;
export const CANVAS_W = BOARD_W + SIDEBAR_W; // 380
export const CANVAS_H = BOARD_H;             // 560

// ─── Types ────────────────────────────────────────────────────────────────────
export type Cell   = string | null;
export type Grid   = Cell[][];
export type Phase  = "menu" | "playing" | "over";
export type PieceType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";

export interface Piece {
  type: PieceType;
  rotation: number;
  col: number;
  row: number;
}

export interface TetrisInput {
  left:     boolean;
  right:    boolean;
  rotCW:    boolean;
  rotCCW:   boolean;
  softDrop: boolean;
  hardDrop: boolean;
  hold:     boolean;
}

// ─── Tetromino definitions ────────────────────────────────────────────────────
// Each rotation is an array of [col, row] offsets relative to bounding box.
export const TETROMINOES: Record<PieceType, { color: string; rotations: [number, number][][] }> = {
  I: {
    color: "#00F5FF",
    rotations: [
      [[0,1],[1,1],[2,1],[3,1]],
      [[2,0],[2,1],[2,2],[2,3]],
      [[0,2],[1,2],[2,2],[3,2]],
      [[1,0],[1,1],[1,2],[1,3]],
    ],
  },
  O: {
    color: "#FFD600",
    rotations: [
      [[0,0],[1,0],[0,1],[1,1]],
      [[0,0],[1,0],[0,1],[1,1]],
      [[0,0],[1,0],[0,1],[1,1]],
      [[0,0],[1,0],[0,1],[1,1]],
    ],
  },
  T: {
    color: "#AA00FF",
    rotations: [
      [[1,0],[0,1],[1,1],[2,1]],
      [[0,0],[0,1],[1,1],[0,2]],
      [[0,0],[1,0],[2,0],[1,1]],
      [[1,0],[0,1],[1,1],[1,2]],
    ],
  },
  S: {
    color: "#69F0AE",
    rotations: [
      [[1,0],[2,0],[0,1],[1,1]],
      [[0,0],[0,1],[1,1],[1,2]],
      [[1,0],[2,0],[0,1],[1,1]],
      [[0,0],[0,1],[1,1],[1,2]],
    ],
  },
  Z: {
    color: "#FF1744",
    rotations: [
      [[0,0],[1,0],[1,1],[2,1]],
      [[1,0],[0,1],[1,1],[0,2]],
      [[0,0],[1,0],[1,1],[2,1]],
      [[1,0],[0,1],[1,1],[0,2]],
    ],
  },
  J: {
    color: "#2979FF",
    rotations: [
      [[0,0],[0,1],[1,1],[2,1]],
      [[0,0],[1,0],[0,1],[0,2]],
      [[0,0],[1,0],[2,0],[2,1]],
      [[1,0],[1,1],[0,2],[1,2]],
    ],
  },
  L: {
    color: "#FF9100",
    rotations: [
      [[2,0],[0,1],[1,1],[2,1]],
      [[0,0],[1,0],[1,1],[1,2]],
      [[0,0],[1,0],[2,0],[0,1]],
      [[1,0],[1,1],[1,2],[0,2]],
    ],
  },
};

const PIECE_TYPES: PieceType[] = ["I","O","T","S","Z","J","L"];

// ─── Gravity table (frames per drop at levels 1–20, min 1) ───────────────────
// Index 0 = level 1, index 19 = level 20
const GRAVITY_TABLE = [48,43,38,33,28,23,18,13,8,6,5,5,5,4,4,4,3,3,3,2];

function gravityFrames(level: number): number {
  const idx = Math.min(level - 1, GRAVITY_TABLE.length - 1);
  return Math.max(1, GRAVITY_TABLE[idx]);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function makeGrid(): Grid {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Get absolute [col, row] cells for a piece on the board. */
export function getCells(piece: Piece): [number, number][] {
  return TETROMINOES[piece.type].rotations[piece.rotation].map(
    ([dc, dr]) => [piece.col + dc, piece.row + dr]
  );
}

/** True if a piece placement is valid (in-bounds excluding above-board, no overlap). */
function isValid(grid: Grid, piece: Piece): boolean {
  const cells = getCells(piece);
  for (const [c, r] of cells) {
    if (c < 0 || c >= COLS) return false;
    if (r >= ROWS) return false;
    // Allow row < 0 (partially above board is fine while falling)
    if (r >= 0 && grid[r][c] !== null) return false;
  }
  return true;
}

/** Project piece straight down to find ghost position. */
export function ghostPiece(grid: Grid, piece: Piece): Piece {
  let ghost = { ...piece };
  while (isValid(grid, { ...ghost, row: ghost.row + 1 })) {
    ghost = { ...ghost, row: ghost.row + 1 };
  }
  return ghost;
}

/** Lock piece into grid, return new grid. */
function lockPiece(grid: Grid, piece: Piece): Grid {
  const newGrid = grid.map(r => [...r]);
  const color = TETROMINOES[piece.type].color;
  for (const [c, r] of getCells(piece)) {
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
      newGrid[r][c] = color;
    }
  }
  return newGrid;
}

/** Clear full lines, return { newGrid, linesCleared }. */
function clearLines(grid: Grid): { newGrid: Grid; linesCleared: number } {
  const kept = grid.filter(row => row.some(cell => cell === null));
  const linesCleared = ROWS - kept.length;
  const emptyRows = Array.from({ length: linesCleared }, () => Array(COLS).fill(null) as Cell[]);
  return { newGrid: [...emptyRows, ...kept], linesCleared };
}

function lineScore(lines: number, level: number): number {
  switch (lines) {
    case 1: return 100 * level;
    case 2: return 300 * level;
    case 3: return 500 * level;
    case 4: return 800 * level;
    default: return 0;
  }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useTetris() {
  const gridRef    = useRef<Grid>(makeGrid());
  const currentRef = useRef<Piece | null>(null);
  const nextRef    = useRef<PieceType>("I");
  const heldRef    = useRef<PieceType | null>(null);
  const canHoldRef = useRef<boolean>(true);
  const scoreRef   = useRef<number>(0);
  const levelRef   = useRef<number>(1);
  const linesRef   = useRef<number>(0);
  const phaseRef   = useRef<Phase>("menu");

  // Input booleans — component sets, tick reads and clears
  const inputRef = useRef<TetrisInput>({
    left: false, right: false,
    rotCW: false, rotCCW: false,
    softDrop: false, hardDrop: false,
    hold: false,
  });

  // Internal: 7-bag randomizer
  const bagRef        = useRef<PieceType[]>([]);
  // Internal: frame counters
  const gravFrameRef  = useRef<number>(0);   // frames since last gravity drop
  const lockDelayRef  = useRef<number>(0);   // frames since piece landed
  const isLandedRef   = useRef<boolean>(false);
  // Internal: DAS (Delayed Auto Shift) for left/right
  const dasLeftRef    = useRef<number>(0);
  const dasRightRef   = useRef<number>(0);

  // ── Bag randomizer ──────────────────────────────────────────────────────────
  function nextFromBag(): PieceType {
    if (bagRef.current.length === 0) {
      bagRef.current = shuffle([...PIECE_TYPES]);
    }
    return bagRef.current.pop()!;
  }

  // ── Spawn a piece ────────────────────────────────────────────────────────────
  function spawnPiece(type: PieceType): Piece {
    return { type, rotation: 0, col: 3, row: -1 };
  }

  // ── Reset all state ──────────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    bagRef.current        = [];
    gridRef.current       = makeGrid();
    scoreRef.current      = 0;
    levelRef.current      = 1;
    linesRef.current      = 0;
    canHoldRef.current    = true;
    heldRef.current       = null;
    gravFrameRef.current  = 0;
    lockDelayRef.current  = 0;
    isLandedRef.current   = false;
    dasLeftRef.current    = 0;
    dasRightRef.current   = 0;

    const firstType = nextFromBag();
    const secondType = nextFromBag();
    currentRef.current = spawnPiece(firstType);
    nextRef.current    = secondType;

    // Verify spawn is valid; if not it's instant game-over (shouldn't happen on fresh grid)
    if (!isValid(gridRef.current, currentRef.current)) {
      phaseRef.current = "over";
      return;
    }

    phaseRef.current = "playing";
  }, []);

  // ── Wall-kick-aware rotate ───────────────────────────────────────────────────
  function tryRotate(piece: Piece, dir: 1 | -1): Piece | null {
    const totalRots = TETROMINOES[piece.type].rotations.length;
    const newRot = ((piece.rotation + dir) % totalRots + totalRots) % totalRots;
    const rotated = { ...piece, rotation: newRot };

    // Try standard position first, then wall kicks: ±1 col, ±2 col
    const kicks = [0, -1, 1, -2, 2];
    for (const kick of kicks) {
      const kicked = { ...rotated, col: rotated.col + kick };
      if (isValid(gridRef.current, kicked)) return kicked;
    }
    return null;
  }

  // ── Lock current piece and spawn next ───────────────────────────────────────
  function lockAndSpawn(): boolean {
    const piece = currentRef.current;
    if (!piece) return false;

    const newGrid = lockPiece(gridRef.current, piece);
    const { newGrid: clearedGrid, linesCleared } = clearLines(newGrid);
    gridRef.current = clearedGrid;

    if (linesCleared > 0) {
      scoreRef.current += lineScore(linesCleared, levelRef.current);
      linesRef.current += linesCleared;
      const newLevel = Math.floor(linesRef.current / 10) + 1;
      levelRef.current = newLevel;
      audioManager?.play("brickBreak");
    }

    // Spawn next
    const nextType = nextRef.current;
    const newPiece = spawnPiece(nextType);
    nextRef.current = nextFromBag();
    canHoldRef.current = true;
    isLandedRef.current = false;
    lockDelayRef.current = 0;
    gravFrameRef.current = 0;

    if (!isValid(gridRef.current, newPiece)) {
      // Game over — piece can't spawn
      currentRef.current = null;
      phaseRef.current = "over";
      audioManager?.play("lifeLost");
      return false;
    }

    currentRef.current = newPiece;
    return true;
  }

  // ── Main tick (called every RAF frame from component) ───────────────────────
  const tick = useCallback(() => {
    if (phaseRef.current !== "playing") return;

    const piece = currentRef.current;
    if (!piece) return;

    const inp = inputRef.current;

    // ── Hold ────────────────────────────────────────────────────────────────
    if (inp.hold) {
      inp.hold = false;
      if (canHoldRef.current) {
        canHoldRef.current = false;
        const currentType = piece.type;
        const swapTo = heldRef.current ?? nextRef.current;
        if (!heldRef.current) {
          nextRef.current = nextFromBag();
        }
        heldRef.current = currentType;
        const newPiece = spawnPiece(swapTo);
        if (!isValid(gridRef.current, newPiece)) {
          phaseRef.current = "over";
          audioManager?.play("lifeLost");
          return;
        }
        currentRef.current = newPiece;
        isLandedRef.current = false;
        lockDelayRef.current = 0;
        gravFrameRef.current = 0;
        return; // skip rest of tick for this frame
      }
    }

    // ── Rotate CW ────────────────────────────────────────────────────────────
    if (inp.rotCW) {
      inp.rotCW = false;
      const rotated = tryRotate(piece, 1);
      if (rotated) {
        currentRef.current = rotated;
        // Reset lock delay on successful rotate
        if (isLandedRef.current) lockDelayRef.current = 0;
      }
    }

    // ── Rotate CCW ───────────────────────────────────────────────────────────
    if (inp.rotCCW) {
      inp.rotCCW = false;
      const rotated = tryRotate(piece, -1);
      if (rotated) {
        currentRef.current = rotated;
        if (isLandedRef.current) lockDelayRef.current = 0;
      }
    }

    // Re-grab in case rotate changed it
    const cur = currentRef.current!;

    // ── Horizontal movement (with simple DAS) ────────────────────────────────
    const DAS_DELAY = 10;  // frames before auto-repeat
    const DAS_RATE  = 2;   // frames per repeat move

    if (inp.left) {
      dasLeftRef.current++;
      const shouldMove = dasLeftRef.current === 1 ||
        (dasLeftRef.current > DAS_DELAY && (dasLeftRef.current - DAS_DELAY) % DAS_RATE === 0);
      if (shouldMove) {
        const moved = { ...cur, col: cur.col - 1 };
        if (isValid(gridRef.current, moved)) {
          currentRef.current = moved;
          if (isLandedRef.current) lockDelayRef.current = 0;
        }
      }
    } else {
      dasLeftRef.current = 0;
    }

    if (inp.right) {
      dasRightRef.current++;
      const shouldMove = dasRightRef.current === 1 ||
        (dasRightRef.current > DAS_DELAY && (dasRightRef.current - DAS_DELAY) % DAS_RATE === 0);
      if (shouldMove) {
        const moved = { ...cur, col: cur.col + 1 };
        if (isValid(gridRef.current, moved)) {
          currentRef.current = moved;
          if (isLandedRef.current) lockDelayRef.current = 0;
        }
      }
    } else {
      dasRightRef.current = 0;
    }

    // Re-grab after possible horizontal moves
    const p = currentRef.current!;

    // ── Hard drop ────────────────────────────────────────────────────────────
    if (inp.hardDrop) {
      inp.hardDrop = false;
      currentRef.current = ghostPiece(gridRef.current, p);
      lockAndSpawn();
      return;
    }

    // ── Soft drop (manual) ───────────────────────────────────────────────────
    let softDropped = false;
    if (inp.softDrop) {
      const moved = { ...p, row: p.row + 1 };
      if (isValid(gridRef.current, moved)) {
        currentRef.current = moved;
        gravFrameRef.current = 0;
        scoreRef.current += 1; // soft drop bonus
        softDropped = true;
        isLandedRef.current = false;
      }
    }

    // ── Gravity ───────────────────────────────────────────────────────────────
    if (!softDropped) {
      gravFrameRef.current++;
      if (gravFrameRef.current >= gravityFrames(levelRef.current)) {
        gravFrameRef.current = 0;
        const dropped = { ...currentRef.current!, row: currentRef.current!.row + 1 };
        if (isValid(gridRef.current, dropped)) {
          currentRef.current = dropped;
          isLandedRef.current = false;
        } else {
          isLandedRef.current = true;
        }
      }
    }

    // ── Check if piece has landed (for lock delay) ───────────────────────────
    const afterGrav = currentRef.current!;
    const belowValid = isValid(gridRef.current, { ...afterGrav, row: afterGrav.row + 1 });
    if (!belowValid) {
      isLandedRef.current = true;
      lockDelayRef.current++;
      const LOCK_DELAY_FRAMES = 30; // 0.5s at 60fps
      if (lockDelayRef.current >= LOCK_DELAY_FRAMES) {
        lockAndSpawn();
      }
    } else {
      isLandedRef.current = false;
      lockDelayRef.current = 0;
    }
  }, []);

  return {
    // State refs (read by drawing code)
    gridRef,
    currentRef,
    nextRef,
    heldRef,
    canHoldRef,
    scoreRef,
    levelRef,
    linesRef,
    phaseRef,
    // Input ref (component writes to it)
    inputRef,
    // Actions
    tick,
    startGame,
  };
}
