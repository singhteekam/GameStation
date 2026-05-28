"use client";
import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─────────────────────────────────────────────────────────────────────────────
// BROWSER ID — stable UUID per browser for progress sync
// ─────────────────────────────────────────────────────────────────────────────
function getBrowserId(): string {
  try {
    const existing = localStorage.getItem("gs_browser_id");
    if (existing) return existing;
    const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
        });
    localStorage.setItem("gs_browser_id", id);
    return id;
  } catch { return ""; }
}

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const CW = 360;
const CH = 440;
const ROWS = 8;
const COLS = 8;
const CELL = 40;
const GRID_X = (CW - COLS * CELL) / 2; // 20
const GRID_Y = 60;

// ─────────────────────────────────────────────────────────────────────────────
// TYPES & ENUMS
// ─────────────────────────────────────────────────────────────────────────────
const enum CandyColor {
  Empty = 0,
  Red = 1,
  Orange = 2,
  Yellow = 3,
  Green = 4,
  Blue = 5,
  Purple = 6,
}

const enum SpecialType {
  None = 0,
  StripedH = 1,
  StripedV = 2,
  Wrapped = 3,
  ColorBomb = 4,
}

interface Cell {
  color: CandyColor;
  special: SpecialType;
  y: number;
  targetY: number;
  alpha: number;
  scale: number;
  shaking: boolean;
  shakeFrame: number;
  jelly: 0 | 1 | 2;
  frosted: boolean;
  chocolate: boolean;
  shimmerOffset: number;
  ingredient: boolean;
}

interface Match {
  cells: [number, number][];
  special: SpecialType;
  createAt?: [number, number];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
  life: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  alpha: number;
  dy: number;
  color: string;
}

type GamePhase =
  | "IDLE"
  | "SWAPPING"
  | "CHECKING"
  | "MATCHING"
  | "FALLING"
  | "SPAWNING"
  | "GAMEOVER";

type UiPhase =
  | "levelMap"
  | "levelStart"
  | "playing"
  | "levelComplete"
  | "levelFailed"
  | "outOfMoves";

interface LevelConfig {
  id: number;
  type: "score" | "jelly" | "ingredient" | "frosting" | "chocolate";
  target: number;
  moves: number;
  jellyMap?: boolean[][];
  frostCells?: [number, number][];
  chocolateCells?: [number, number][];
  ingredientCount?: number;
  gridMask?: boolean[][];
  scoreTarget?: number;
  twoStarScore?: number;
  threeStarScore?: number;
  bgTheme?: string;
}

interface CandyProgress {
  levelsCleared: number;
  stars: number[];
  bestScores: number[];
  lastLivesRefill: number;
}

interface SwapAnim {
  a: [number, number];
  b: [number, number];
  progress: number;
  reversing: boolean;
}

interface GameState {
  phase: GamePhase;
  grid: Cell[][];
  selected: [number, number] | null;
  score: number;
  movesLeft: number;
  cascadeMultiplier: number;
  level: LevelConfig;
  jelliesLeft: number;
  frostingsLeft: number;
  chocolatesLeft: number;
  ingredientsDropped: number;
  ingredientPositions: [number, number][];
  swapAnim: SwapAnim | null;
  floatTexts: FloatText[];
  particles: Particle[];
  frameCount: number;
  phaseTimer: number;
  pendingPhaseChange: UiPhase | null;
  matchingCells: [number, number][];
  specialActivations: { type: SpecialType; row: number; col: number; color: CandyColor }[];
}

// ─────────────────────────────────────────────────────────────────────────────
// CANDY COLORS
// ─────────────────────────────────────────────────────────────────────────────
const CANDY_COLORS: Record<number, { fill: string; light: string; dark: string }> = {
  [CandyColor.Red]:    { fill: "#FF3355", light: "#FF7799", dark: "#CC0033" },
  [CandyColor.Orange]: { fill: "#FF8C00", light: "#FFB84D", dark: "#CC6600" },
  [CandyColor.Yellow]: { fill: "#FFD700", light: "#FFE866", dark: "#CCA800" },
  [CandyColor.Green]:  { fill: "#32CD32", light: "#66FF66", dark: "#228B22" },
  [CandyColor.Blue]:   { fill: "#1E90FF", light: "#66B8FF", dark: "#0055CC" },
  [CandyColor.Purple]: { fill: "#9B30FF", light: "#CC80FF", dark: "#6600CC" },
};

// ─────────────────────────────────────────────────────────────────────────────
// LEVEL CONFIGS — ALL 30 LEVELS
// ─────────────────────────────────────────────────────────────────────────────
function makeJellyMap(count: number): boolean[][] {
  const map: boolean[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  let placed = 0;
  // Fill from center outward
  const order: [number, number][] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      order.push([r, c]);
  // Shuffle deterministically by distance from center
  order.sort((a, b) => {
    const da = Math.abs(a[0] - 3.5) + Math.abs(a[1] - 3.5);
    const db = Math.abs(b[0] - 3.5) + Math.abs(b[1] - 3.5);
    return da - db;
  });
  for (const [r, c] of order) {
    if (placed >= count) break;
    map[r][c] = true;
    placed++;
  }
  return map;
}

function makeIrregularMask(holeCount: number): boolean[][] {
  const mask: boolean[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(true));
  // Place holes in corners
  const corners: [number, number][] = [
    [0, 0], [0, 1], [1, 0],
    [0, 6], [0, 7], [1, 7],
    [6, 0], [7, 0], [7, 1],
    [6, 7], [7, 6], [7, 7],
  ];
  for (let i = 0; i < Math.min(holeCount, corners.length); i++) {
    mask[corners[i][0]][corners[i][1]] = false;
  }
  return mask;
}

const LEVEL_CONFIGS: LevelConfig[] = [
  // ── SCORE type: levels 1–6
  {
    id: 1, type: "score", target: 1000, moves: 20,
    scoreTarget: 1000, twoStarScore: 1500, threeStarScore: 2000,
    bgTheme: "#1a0a2e",
  },
  {
    id: 2, type: "score", target: 1500, moves: 20,
    scoreTarget: 1500, twoStarScore: 2000, threeStarScore: 2800,
    bgTheme: "#1a0a2e",
  },
  {
    id: 3, type: "score", target: 2000, moves: 19,
    scoreTarget: 2000, twoStarScore: 2600, threeStarScore: 3400,
    bgTheme: "#200d38",
  },
  {
    id: 4, type: "score", target: 2400, moves: 19,
    scoreTarget: 2400, twoStarScore: 3000, threeStarScore: 4000,
    bgTheme: "#200d38",
  },
  {
    id: 5, type: "score", target: 3000, moves: 18,
    scoreTarget: 3000, twoStarScore: 3800, threeStarScore: 5000,
    bgTheme: "#261040",
  },
  {
    id: 6, type: "score", target: 3500, moves: 18,
    scoreTarget: 3500, twoStarScore: 4500, threeStarScore: 6000,
    bgTheme: "#261040",
  },
  // ── JELLY type: levels 7–12
  {
    id: 7, type: "jelly", target: 16, moves: 25,
    jellyMap: makeJellyMap(16), twoStarScore: 1000, threeStarScore: 2000,
    bgTheme: "#0a1a2e",
  },
  {
    id: 8, type: "jelly", target: 20, moves: 24,
    jellyMap: makeJellyMap(20), twoStarScore: 1200, threeStarScore: 2200,
    bgTheme: "#0a1a2e",
  },
  {
    id: 9, type: "jelly", target: 24, moves: 23,
    jellyMap: makeJellyMap(24), twoStarScore: 1400, threeStarScore: 2500,
    bgTheme: "#0d2040",
  },
  {
    id: 10, type: "jelly", target: 28, moves: 22,
    jellyMap: makeJellyMap(28), twoStarScore: 1600, threeStarScore: 2800,
    bgTheme: "#0d2040",
  },
  {
    id: 11, type: "jelly", target: 32, moves: 21,
    jellyMap: makeJellyMap(32), twoStarScore: 1800, threeStarScore: 3200,
    bgTheme: "#0f2650",
  },
  {
    id: 12, type: "jelly", target: 36, moves: 20,
    jellyMap: makeJellyMap(36), twoStarScore: 2000, threeStarScore: 3600,
    bgTheme: "#0f2650",
  },
  // ── FROSTING type: levels 13–18
  {
    id: 13, type: "frosting", target: 8, moves: 22,
    frostCells: [[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,7]],
    twoStarScore: 800, threeStarScore: 1600, bgTheme: "#1a2e0a",
  },
  {
    id: 14, type: "frosting", target: 10, moves: 21,
    frostCells: [[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,7],[1,0],[1,7]],
    twoStarScore: 1000, threeStarScore: 2000, bgTheme: "#1a2e0a",
  },
  {
    id: 15, type: "frosting", target: 12, moves: 21,
    frostCells: [[0,0],[0,2],[0,4],[0,6],[1,1],[1,3],[1,5],[1,7],[2,0],[2,2],[2,4],[2,6]],
    twoStarScore: 1200, threeStarScore: 2400, bgTheme: "#1e380c",
  },
  {
    id: 16, type: "frosting", target: 14, moves: 20,
    frostCells: [[0,0],[0,1],[0,2],[0,5],[0,6],[0,7],[1,0],[1,7],[2,0],[2,7],[3,0],[3,7],[4,0],[4,7]],
    gridMask: makeIrregularMask(4),
    twoStarScore: 1400, threeStarScore: 2800, bgTheme: "#1e380c",
  },
  {
    id: 17, type: "frosting", target: 16, moves: 19,
    frostCells: [[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,7],[1,0],[1,1],[1,6],[1,7],[2,0],[2,7],[3,0],[3,7]],
    gridMask: makeIrregularMask(6),
    twoStarScore: 1600, threeStarScore: 3200, bgTheme: "#234010",
  },
  {
    id: 18, type: "frosting", target: 20, moves: 18,
    frostCells: [[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,7],[1,0],[1,2],[1,4],[1,6],[2,1],[2,3],[2,5],[2,7],[3,0],[3,2],[3,4],[3,6]],
    gridMask: makeIrregularMask(8),
    twoStarScore: 2000, threeStarScore: 4000, bgTheme: "#234010",
  },
  // ── CHOCOLATE type: levels 19–24
  {
    id: 19, type: "chocolate", target: 4, moves: 20,
    chocolateCells: [[3,3],[3,4],[4,3],[4,4]],
    twoStarScore: 800, threeStarScore: 1600, bgTheme: "#2e1a0a",
  },
  {
    id: 20, type: "chocolate", target: 5, moves: 19,
    chocolateCells: [[2,3],[3,2],[3,3],[3,4],[4,3]],
    twoStarScore: 1000, threeStarScore: 2000, bgTheme: "#2e1a0a",
  },
  {
    id: 21, type: "chocolate", target: 6, moves: 19,
    chocolateCells: [[2,2],[2,3],[3,2],[3,5],[4,4],[4,5]],
    twoStarScore: 1200, threeStarScore: 2400, bgTheme: "#3a2010",
  },
  {
    id: 22, type: "chocolate", target: 8, moves: 18,
    chocolateCells: [[1,3],[1,4],[2,2],[2,5],[3,2],[3,5],[4,3],[4,4]],
    gridMask: makeIrregularMask(4),
    twoStarScore: 1600, threeStarScore: 3000, bgTheme: "#3a2010",
  },
  {
    id: 23, type: "chocolate", target: 10, moves: 17,
    chocolateCells: [[1,2],[1,3],[1,4],[1,5],[2,1],[2,6],[3,1],[3,6],[4,2],[4,5]],
    gridMask: makeIrregularMask(6),
    twoStarScore: 2000, threeStarScore: 3600, bgTheme: "#462818",
  },
  {
    id: 24, type: "chocolate", target: 12, moves: 16,
    chocolateCells: [[0,3],[0,4],[1,2],[1,3],[1,4],[1,5],[2,1],[2,6],[3,1],[3,6],[4,2],[4,5]],
    gridMask: makeIrregularMask(8),
    twoStarScore: 2400, threeStarScore: 4200, bgTheme: "#462818",
  },
  // ── INGREDIENT type: levels 25–30
  {
    id: 25, type: "ingredient", target: 1, moves: 20, ingredientCount: 1,
    twoStarScore: 800, threeStarScore: 1600, bgTheme: "#2e0a1a",
  },
  {
    id: 26, type: "ingredient", target: 1, moves: 19, ingredientCount: 1,
    twoStarScore: 1000, threeStarScore: 2000, bgTheme: "#2e0a1a",
  },
  {
    id: 27, type: "ingredient", target: 2, moves: 18, ingredientCount: 2,
    twoStarScore: 1200, threeStarScore: 2400, bgTheme: "#3a0d24",
  },
  {
    id: 28, type: "ingredient", target: 2, moves: 17, ingredientCount: 2,
    gridMask: makeIrregularMask(4),
    twoStarScore: 1600, threeStarScore: 3000, bgTheme: "#3a0d24",
  },
  {
    id: 29, type: "ingredient", target: 3, moves: 16, ingredientCount: 3,
    gridMask: makeIrregularMask(6),
    twoStarScore: 2000, threeStarScore: 3600, bgTheme: "#46102e",
  },
  {
    id: 30, type: "ingredient", target: 4, moves: 15, ingredientCount: 4,
    gridMask: makeIrregularMask(8),
    twoStarScore: 2400, threeStarScore: 4400, bgTheme: "#46102e",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// CANVAS HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSpecial(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  special: SpecialType,
  fill: string, light: string,
) {
  if (special === SpecialType.None) return;
  ctx.save();
  if (special === SpecialType.StripedH) {
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 3; i++) {
      const sy = h * 0.22 + i * (h * 0.22);
      ctx.fillRect(4, sy, w - 8, h * 0.1);
    }
  } else if (special === SpecialType.StripedV) {
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 3; i++) {
      const sx = w * 0.22 + i * (w * 0.22);
      ctx.fillRect(sx, 4, w * 0.1, h - 8);
    }
  } else if (special === SpecialType.Wrapped) {
    ctx.strokeStyle = light;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.8;
    // X pattern (ribbon bow)
    ctx.beginPath();
    ctx.moveTo(5, 5); ctx.lineTo(w - 5, h - 5);
    ctx.moveTo(w - 5, 5); ctx.lineTo(5, h - 5);
    ctx.stroke();
    // Center dot
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (special === SpecialType.ColorBomb) {
    // Rainbow star burst
    const colors = ["#FF3355","#FF8C00","#FFD700","#32CD32","#1E90FF","#9B30FF"];
    const cx = w / 2, cy = h / 2;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      ctx.strokeStyle = colors[i];
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * (w * 0.4), cy + Math.sin(angle) * (h * 0.4));
      ctx.stroke();
    }
    // Sparkle dots
    ctx.globalAlpha = 1;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const dx = cx + Math.cos(angle) * (w * 0.35);
      const dy = cy + Math.sin(angle) * (h * 0.35);
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.arc(dx, dy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawJellyOverlay(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  level: 1 | 2,
) {
  ctx.save();
  const r = 8;
  roundRect(ctx, x + 2, y + 2, w - 4, h - 4, r);
  ctx.fillStyle = level === 2 ? "rgba(80,80,255,0.45)" : "rgba(100,100,255,0.28)";
  ctx.fill();
  ctx.strokeStyle = level === 2 ? "rgba(60,60,200,0.8)" : "rgba(80,80,200,0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawCandy(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  cell: Cell, frameCount: number,
) {
  if (cell.color === CandyColor.Empty) {
    // Draw chocolate if present
    if (cell.chocolate) {
      ctx.save();
      ctx.fillStyle = "#5C3317";
      roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 6);
      ctx.fill();
      ctx.strokeStyle = "#3d2210";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,200,100,0.15)";
      ctx.fillRect(x + 8, y + 8, 6, 6);
      ctx.fillRect(x + 18, y + 14, 5, 5);
      ctx.restore();
    }
    return;
  }

  const { fill, light, dark } = CANDY_COLORS[cell.color];
  const r = 8;

  const shakeOff = cell.shaking
    ? Math.sin(cell.shakeFrame * 1.8) * 4
    : 0;

  ctx.save();
  ctx.globalAlpha = cell.alpha;
  ctx.translate(x + w / 2 + shakeOff, y + h / 2);
  ctx.scale(cell.scale, cell.scale);
  ctx.translate(-w / 2, -h / 2);

  // Shadow
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 6;

  // Main candy body
  const grad = ctx.createRadialGradient(w * 0.35, h * 0.3, 2, w / 2, h / 2, w * 0.6);
  grad.addColorStop(0, light);
  grad.addColorStop(0.5, fill);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  roundRect(ctx, 3, 3, w - 6, h - 6, r);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Shine highlight (shimmer)
  const shimmerAlpha = Math.sin(frameCount * 0.04 + cell.shimmerOffset) * 0.2 + 0.15;
  ctx.fillStyle = `rgba(255,255,255,${shimmerAlpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(w * 0.35, h * 0.28, w * 0.18, h * 0.1, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Special indicators
  drawSpecial(ctx, w, h, cell.special, fill, light);

  // Frosted overlay
  if (cell.frosted) {
    ctx.fillStyle = "rgba(180,220,255,0.55)";
    roundRect(ctx, 3, 3, w - 6, h - 6, r);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.3, h * 0.2); ctx.lineTo(w * 0.6, h * 0.5);
    ctx.moveTo(w * 0.5, h * 0.25); ctx.lineTo(w * 0.25, h * 0.65);
    ctx.stroke();
  }

  ctx.restore();

  // Jelly overlay (outside transform)
  if (cell.jelly > 0) {
    drawJellyOverlay(ctx, x, y, w, h, cell.jelly as 1 | 2);
  }

  // Chocolate overlay on colored candy
  if (cell.chocolate) {
    ctx.save();
    ctx.fillStyle = "rgba(92,51,23,0.65)";
    roundRect(ctx, x + 3, y + 3, w - 6, h - 6, r);
    ctx.fill();
    ctx.strokeStyle = "#3d2210";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Ingredient (cherry) on top
  if (cell.ingredient) {
    drawIngredient(ctx, x + w / 2, y + h / 2 - 2);
  }
}

function drawIngredient(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  // Cherry body
  ctx.fillStyle = "#CC0000";
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.arc(cx - 5, cy + 3, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 5, cy + 3, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Shine
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath();
  ctx.arc(cx - 7, cy + 1, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 3, cy + 1, 2, 0, Math.PI * 2);
  ctx.fill();
  // Stem
  ctx.strokeStyle = "#228B22";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy - 3);
  ctx.quadraticCurveTo(cx, cy - 12, cx + 5, cy - 3);
  ctx.stroke();
  ctx.restore();
}

function drawHUD(
  ctx: CanvasRenderingContext2D,
  level: LevelConfig,
  score: number,
  movesLeft: number,
  jelliesLeft: number,
  frostingsLeft: number,
  chocolatesLeft: number,
  ingredientsLeft: number,
) {
  // HUD background
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, 0, CW, GRID_Y - 4);

  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 4;

  // Level
  ctx.fillStyle = "#FFD700";
  ctx.font = "bold 13px 'DM Sans', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`Level ${level.id}`, 10, 22);

  // Score
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px 'DM Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${score.toLocaleString()}`, CW / 2, 22);

  // Moves
  ctx.fillStyle = "#FF9933";
  ctx.font = "bold 13px 'DM Sans', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${movesLeft} moves`, CW - 10, 22);

  ctx.shadowBlur = 0;

  // Objective row
  ctx.font = "12px 'DM Sans', sans-serif";
  ctx.textAlign = "center";
  let objText = "";
  let objIcon = "";
  if (level.type === "score") {
    objIcon = "⭐";
    objText = `Score: ${score} / ${level.target}`;
  } else if (level.type === "jelly") {
    objIcon = "🟦";
    objText = `Jelly left: ${jelliesLeft}`;
  } else if (level.type === "frosting") {
    objIcon = "❄️";
    objText = `Frost left: ${frostingsLeft}`;
  } else if (level.type === "chocolate") {
    objIcon = "🍫";
    objText = `Choco left: ${chocolatesLeft}`;
  } else if (level.type === "ingredient") {
    objIcon = "🍒";
    objText = `Drop: ${ingredientsLeft} cherries`;
  }

  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText(`${objIcon} ${objText}`, CW / 2, 42);
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  gs: GameState,
  selected: [number, number] | null,
  frameCount: number,
) {
  const { grid, level, swapAnim } = gs;

  // Grid background
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  roundRect(ctx, GRID_X - 4, GRID_Y - 4, COLS * CELL + 8, ROWS * CELL + 8, 10);
  ctx.fill();

  // Grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let c = 0; c <= COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(GRID_X + c * CELL, GRID_Y);
    ctx.lineTo(GRID_X + c * CELL, GRID_Y + ROWS * CELL);
    ctx.stroke();
  }
  for (let r = 0; r <= ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(GRID_X, GRID_Y + r * CELL);
    ctx.lineTo(GRID_X + COLS * CELL, GRID_Y + r * CELL);
    ctx.stroke();
  }

  // Inactive cells (gridMask holes)
  if (level.gridMask) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!level.gridMask[r][c]) {
          const px = GRID_X + c * CELL;
          const py = GRID_Y + r * CELL;
          ctx.fillStyle = "rgba(0,0,0,0.7)";
          ctx.fillRect(px, py, CELL, CELL);
          ctx.fillStyle = "rgba(255,255,255,0.02)";
          ctx.fillRect(px + 2, py + 2, CELL - 4, CELL - 4);
        }
      }
    }
  }

  // Draw each cell
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      // Skip inactive cells
      if (level.gridMask && !level.gridMask[r][c]) continue;

      const cell = grid[r][c];
      let drawR = cell.y;

      // Swap animation override
      let drawC = c;
      if (swapAnim) {
        const { a, b, progress } = swapAnim;
        if (a[0] === r && a[1] === c) {
          const dr = b[0] - a[0];
          const dc = b[1] - a[1];
          const t = swapAnim.reversing ? 1 - progress : progress;
          drawR = r + dr * t;
          drawC = c + dc * t;
        } else if (b[0] === r && b[1] === c) {
          const dr = a[0] - b[0];
          const dc = a[1] - b[1];
          const t = swapAnim.reversing ? 1 - progress : progress;
          drawR = r + dr * t;
          drawC = c + dc * t;
        }
      }

      const px = GRID_X + drawC * CELL;
      const py = GRID_Y + drawR * CELL;

      drawCandy(ctx, px, py, CELL, CELL, cell, frameCount);
    }
  }

  // Selected glow ring
  if (selected) {
    const [sr, sc] = selected;
    const px = GRID_X + sc * CELL;
    const py = GRID_Y + grid[sr][sc].y * CELL;
    const glowAlpha = (Math.sin(frameCount * 0.12) * 0.5 + 0.5) * 0.8 + 0.2;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${glowAlpha.toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 10;
    roundRect(ctx, px + 2, py + 2, CELL - 4, CELL - 4, 8);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFloatTexts(ctx: CanvasRenderingContext2D, floatTexts: FloatText[]) {
  for (const ft of floatTexts) {
    ctx.save();
    ctx.globalAlpha = ft.alpha;
    ctx.fillStyle = ft.color;
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 4;
    ctx.font = "bold 16px 'DM Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

function drawBackground(ctx: CanvasRenderingContext2D, bgTheme: string) {
  const grad = ctx.createLinearGradient(0, 0, CW, CH);
  grad.addColorStop(0, bgTheme);
  grad.addColorStop(1, shiftColor(bgTheme, 40));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CW, CH);
}

function shiftColor(hex: string, amount: number): string {
  const num = parseInt(hex.replace("#", ""), 16);
  const r = Math.min(255, ((num >> 16) & 0xff) + amount);
  const g = Math.min(255, ((num >> 8) & 0xff) + amount);
  const b = Math.min(255, (num & 0xff) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// GAME LOGIC
// ─────────────────────────────────────────────────────────────────────────────
function makeEmptyCell(r: number, c: number): Cell {
  return {
    color: CandyColor.Empty,
    special: SpecialType.None,
    y: r,
    targetY: r,
    alpha: 1,
    scale: 1,
    shaking: false,
    shakeFrame: 0,
    jelly: 0,
    frosted: false,
    chocolate: false,
    shimmerOffset: Math.random() * Math.PI * 2,
    ingredient: false,
  };
}

function randomColor(excludeColors: CandyColor[] = []): CandyColor {
  const all = [
    CandyColor.Red, CandyColor.Orange, CandyColor.Yellow,
    CandyColor.Green, CandyColor.Blue, CandyColor.Purple,
  ];
  const available = all.filter(c => !excludeColors.includes(c));
  return available[Math.floor(Math.random() * available.length)];
}

function makeGrid(level: LevelConfig): Cell[][] {
  // Build row-by-row so we can reference already-placed cells without TDZ issues
  const grid: Cell[][] = [];
  for (let r = 0; r < ROWS; r++) {
    grid[r] = [];
    for (let c = 0; c < COLS; c++) {
      const cell = makeEmptyCell(r, c);
      if (level.gridMask && !level.gridMask[r][c]) { grid[r][c] = cell; continue; }
      // Assign color, avoid immediate 3-in-a-row
      const excludeColors: CandyColor[] = [];
      if (c >= 2) {
        const left1 = grid[r][c - 1].color;
        const left2 = grid[r][c - 2].color;
        if (left1 === left2 && left1 !== CandyColor.Empty) excludeColors.push(left1);
      }
      if (r >= 2) {
        const up1 = grid[r - 1][c].color;
        const up2 = grid[r - 2][c].color;
        if (up1 === up2 && up1 !== CandyColor.Empty) excludeColors.push(up1);
      }
      cell.color = randomColor(excludeColors);
      grid[r][c] = cell;
    }
  }

  // Apply frosting
  if (level.frostCells) {
    for (const [r, c] of level.frostCells) {
      if (r < ROWS && c < COLS) grid[r][c].frosted = true;
    }
  }

  // Apply jelly
  if (level.jellyMap) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (level.jellyMap[r][c]) grid[r][c].jelly = 2;
      }
    }
  }

  // Apply chocolate
  if (level.chocolateCells) {
    for (const [r, c] of level.chocolateCells) {
      if (r < ROWS && c < COLS) grid[r][c].chocolate = true;
    }
  }

  return grid;
}

function findAllMatches(grid: Cell[][], mask?: boolean[][]): Match[] {
  const matched = new Set<string>();
  const matches: Match[] = [];

  const key = (r: number, c: number) => `${r},${c}`;
  const isActive = (r: number, c: number) =>
    r >= 0 && r < ROWS && c >= 0 && c < COLS &&
    (!mask || mask[r][c]) &&
    grid[r][c].color !== CandyColor.Empty;

  // Find horizontal runs
  for (let r = 0; r < ROWS; r++) {
    let c = 0;
    while (c < COLS) {
      if (!isActive(r, c)) { c++; continue; }
      const color = grid[r][c].color;
      let len = 1;
      while (c + len < COLS && grid[r][c + len].color === color && isActive(r, c + len)) len++;
      if (len >= 3) {
        const cells: [number, number][] = [];
        for (let i = 0; i < len; i++) cells.push([r, c + i]);
        let special = SpecialType.None;
        let createAt: [number, number] = [r, c + Math.floor(len / 2)];
        if (len === 5) special = SpecialType.ColorBomb;
        else if (len === 4) special = SpecialType.StripedH;
        matches.push({ cells, special, createAt });
        for (const [mr, mc] of cells) matched.add(key(mr, mc));
      }
      c += len;
    }
  }

  // Find vertical runs
  for (let c = 0; c < COLS; c++) {
    let r = 0;
    while (r < ROWS) {
      if (!isActive(r, c)) { r++; continue; }
      const color = grid[r][c].color;
      let len = 1;
      while (r + len < ROWS && grid[r + len][c].color === color && isActive(r + len, c)) len++;
      if (len >= 3) {
        const cells: [number, number][] = [];
        for (let i = 0; i < len; i++) cells.push([r + i, c]);
        let special = SpecialType.None;
        let createAt: [number, number] = [r + Math.floor(len / 2), c];
        if (len === 5) special = SpecialType.ColorBomb;
        else if (len === 4) special = SpecialType.StripedV;
        matches.push({ cells, special, createAt });
        for (const [mr, mc] of cells) matched.add(key(mr, mc));
      }
      r += len;
    }
  }

  // Merge L/T shapes: find cells that appear in both an H and V match
  // If a cell is in both, merge them into a Wrapped match
  const mergedIndices = new Set<number>();
  const finalMatches: Match[] = [];

  for (let i = 0; i < matches.length; i++) {
    if (mergedIndices.has(i)) continue;
    let merged = false;
    for (let j = i + 1; j < matches.length; j++) {
      if (mergedIndices.has(j)) continue;
      // Check for intersection
      const iSet = new Set(matches[i].cells.map(([r, c]) => key(r, c)));
      const intersect = matches[j].cells.filter(([r, c]) => iSet.has(key(r, c)));
      if (intersect.length > 0) {
        // Merge
        const allCells = [...matches[i].cells, ...matches[j].cells];
        const uniqueCells: [number, number][] = [];
        const seen = new Set<string>();
        for (const cell of allCells) {
          const k = key(cell[0], cell[1]);
          if (!seen.has(k)) { seen.add(k); uniqueCells.push(cell); }
        }
        finalMatches.push({
          cells: uniqueCells,
          special: SpecialType.Wrapped,
          createAt: intersect[0] as [number, number],
        });
        mergedIndices.add(i);
        mergedIndices.add(j);
        merged = true;
        break;
      }
    }
    if (!merged) finalMatches.push(matches[i]);
  }

  return finalMatches;
}

function hasValidMoves(grid: Cell[][], mask?: boolean[][]): boolean {
  const isActive = (r: number, c: number) =>
    r >= 0 && r < ROWS && c >= 0 && c < COLS &&
    (!mask || mask[r][c]) &&
    grid[r][c].color !== CandyColor.Empty;

  // Try every swap
  const dirs = [[0, 1], [1, 0]];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isActive(r, c)) continue;
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (!isActive(nr, nc)) continue;
        // Temporarily swap
        const tmp = grid[r][c].color;
        grid[r][c].color = grid[nr][nc].color;
        grid[nr][nc].color = tmp;
        const found = findAllMatches(grid, mask).length > 0;
        // Swap back
        grid[nr][nc].color = grid[r][c].color;
        grid[r][c].color = tmp;
        if (found) return true;
      }
    }
  }
  return false;
}

function shuffleGrid(grid: Cell[][], mask?: boolean[][]): void {
  const cells: [number, number][] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if ((!mask || mask[r][c]) && grid[r][c].color !== CandyColor.Empty)
        cells.push([r, c]);

  // Fisher-Yates
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = grid[cells[i][0]][cells[i][1]].color;
    grid[cells[i][0]][cells[i][1]].color = grid[cells[j][0]][cells[j][1]].color;
    grid[cells[j][0]][cells[j][1]].color = tmp;
  }
}

function isAdjacent(a: [number, number], b: [number, number]): boolean {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
}

function checkObjectiveComplete(gs: GameState): boolean {
  const { level, score, jelliesLeft, frostingsLeft, chocolatesLeft, ingredientsDropped } = gs;
  if (level.type === "score") return score >= level.target;
  if (level.type === "jelly") return jelliesLeft <= 0;
  if (level.type === "frosting") return frostingsLeft <= 0;
  if (level.type === "chocolate") return chocolatesLeft <= 0;
  if (level.type === "ingredient") return ingredientsDropped >= level.target;
  return false;
}

function computeStars(score: number, level: LevelConfig): number {
  if (level.threeStarScore && score >= level.threeStarScore) return 3;
  if (level.twoStarScore && score >= level.twoStarScore) return 2;
  return 1;
}

function spawnParticles(
  particles: Particle[],
  x: number, y: number,
  color: string,
  count = 6,
) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const speed = 2 + Math.random() * 3;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color,
      alpha: 1,
      size: 2 + Math.random() * 3,
      life: 1,
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
export default function CandyCrushGame() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const rafRef = useRef<number>(0);
  const progressRef = useRef<CandyProgress>({
    levelsCleared: 0,
    stars: Array(30).fill(0),
    bestScores: Array(30).fill(0),
    lastLivesRefill: Date.now(),
  });

  const [uiPhase, setUiPhase] = useState<UiPhase>("levelMap");
  const [uiScore, setUiScore] = useState(0);
  const [uiLives, setUiLives] = useState(5);
  const [currentLevelId, setCurrentLevelId] = useState(1);
  const [allTimeBest, setAllTimeBest] = useState(0);
  const [levelStars, setLevelStars] = useState(0);
  const [levelScore, setLevelScore] = useState(0);
  const [progress, setProgress] = useState<CandyProgress>({
    levelsCleared: 0,
    stars: Array(30).fill(0),
    bestScores: Array(30).fill(0),
    lastLivesRefill: Date.now(),
  });

  // ── Load progress from localStorage + Redis (take max progress) ────────────
  useEffect(() => {
    scoreService.getStats("candy-crush").then(s => setAllTimeBest(s.bestScore));

    let localP: CandyProgress | null = null;
    try {
      const raw = localStorage.getItem("gs_candy_progress");
      if (raw) localP = JSON.parse(raw) as CandyProgress;
    } catch { /* ignore */ }

    function applyProgress(p: CandyProgress) {
      progressRef.current = p;
      setProgress(p);
      const now = Date.now();
      const elapsed = now - (p.lastLivesRefill || now);
      const refills = Math.floor(elapsed / (30 * 60 * 1000));
      if (refills > 0) {
        const cur = (p as unknown as { lives?: number }).lives ?? 5;
        setUiLives(Math.min(5, cur + refills));
      }
    }

    if (localP) applyProgress(localP);

    // Fetch from Redis and merge (take the furthest progress)
    const bid = getBrowserId();
    if (bid) {
      fetch(`/api/candy-progress?bid=${bid}`)
        .then(r => r.ok ? r.json() : null)
        .then((data: { progress: CandyProgress | null } | null) => {
          const remoteP = data?.progress;
          if (!remoteP) return;
          // Merge: max levelsCleared, per-level max stars & bestScores
          const merged: CandyProgress = {
            levelsCleared: Math.max(localP?.levelsCleared ?? 0, remoteP.levelsCleared),
            stars: Array(30).fill(0).map((_, i) =>
              Math.max(localP?.stars[i] ?? 0, remoteP.stars[i] ?? 0)),
            bestScores: Array(30).fill(0).map((_, i) =>
              Math.max(localP?.bestScores[i] ?? 0, remoteP.bestScores[i] ?? 0)),
            lastLivesRefill: Math.max(localP?.lastLivesRefill ?? 0, remoteP.lastLivesRefill ?? 0),
          };
          applyProgress(merged);
          try { localStorage.setItem("gs_candy_progress", JSON.stringify(merged)); } catch { /* ignore */ }
        })
        .catch(() => { /* network errors non-fatal */ });
    }
  }, []);

  const saveProgress = useCallback((p: CandyProgress) => {
    progressRef.current = p;
    setProgress({ ...p });
    try { localStorage.setItem("gs_candy_progress", JSON.stringify(p)); } catch { /* ignore */ }
    // Sync to Redis (fire-and-forget)
    const bid = getBrowserId();
    if (bid) {
      fetch("/api/candy-progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bid, progress: p }),
      }).catch(() => { /* non-fatal */ });
    }
  }, []);

  // ── Initialize game state for a level ──────────────────────────────────────
  const initLevel = useCallback((levelId: number): GameState => {
    const level = LEVEL_CONFIGS[levelId - 1];
    const grid = makeGrid(level);

    // Place ingredients at top rows
    const ingredientPositions: [number, number][] = [];
    if (level.ingredientCount) {
      const cols = [1, 2, 3, 4, 5, 6, 0, 7].slice(0, level.ingredientCount);
      for (let i = 0; i < level.ingredientCount; i++) {
        const r = 0, c = cols[i];
        if (!level.gridMask || level.gridMask[r][c]) {
          grid[r][c].ingredient = true;
          ingredientPositions.push([r, c]);
        }
      }
    }

    return {
      phase: "IDLE",
      grid,
      selected: null,
      score: 0,
      movesLeft: level.moves,
      cascadeMultiplier: 1,
      level,
      jelliesLeft: level.jellyMap
        ? level.jellyMap.flat().filter(Boolean).length
        : 0,
      frostingsLeft: level.frostCells?.length ?? 0,
      chocolatesLeft: level.chocolateCells?.length ?? 0,
      ingredientsDropped: 0,
      ingredientPositions,
      swapAnim: null,
      floatTexts: [],
      particles: [],
      frameCount: 0,
      phaseTimer: 0,
      pendingPhaseChange: null,
      matchingCells: [],
      specialActivations: [],
    };
  }, []);

  // ── Start a level ───────────────────────────────────────────────────────────
  const startLevel = useCallback((levelId: number) => {
    const gs = initLevel(levelId);
    stateRef.current = gs;
    setCurrentLevelId(levelId);
    setUiScore(0);
    setUiPhase("levelStart");
    // Brief delay then show playing
    setTimeout(() => {
      setUiPhase("playing");
    }, 1800);
  }, [initLevel]);

  const goToLevelMap = useCallback(() => {
    setUiPhase("levelMap");
    if (stateRef.current) stateRef.current.phase = "IDLE";
  }, []);

  const retryLevel = useCallback(() => {
    startLevel(currentLevelId);
  }, [currentLevelId, startLevel]);

  const nextLevel = useCallback(() => {
    const next = Math.min(30, currentLevelId + 1);
    startLevel(next);
  }, [currentLevelId, startLevel]);

  // ── Process matches: update grid, score, objectives ────────────────────────
  const processMatches = useCallback((gs: GameState, matches: Match[]) => {
    if (matches.length === 0) return 0;

    const toRemove = new Set<string>();
    const specialCreations: { r: number; c: number; special: SpecialType; color: CandyColor }[] = [];

    for (const match of matches) {
      // Handle special activations
      for (const [r, c] of match.cells) {
        if (gs.grid[r][c].special !== SpecialType.None) {
          gs.specialActivations.push({
            type: gs.grid[r][c].special,
            row: r, col: c,
            color: gs.grid[r][c].color,
          });
        }
      }

      for (const [r, c] of match.cells) {
        toRemove.add(`${r},${c}`);
      }

      // Create special candy if needed
      if (match.special !== SpecialType.None && match.createAt) {
        const [cr, cc] = match.createAt;
        specialCreations.push({
          r: cr, c: cc,
          special: match.special,
          color: gs.grid[cr][cc].color,
        });
      }
    }

    // Process special activations
    for (const act of gs.specialActivations) {
      if (act.type === SpecialType.StripedH) {
        for (let c = 0; c < COLS; c++) toRemove.add(`${act.row},${c}`);
      } else if (act.type === SpecialType.StripedV) {
        for (let r = 0; r < ROWS; r++) toRemove.add(`${r},${act.col}`);
      } else if (act.type === SpecialType.Wrapped) {
        for (let dr = -1; dr <= 1; dr++)
          for (let dc = -1; dc <= 1; dc++) {
            const nr = act.row + dr, nc = act.col + dc;
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) toRemove.add(`${nr},${nc}`);
          }
      } else if (act.type === SpecialType.ColorBomb) {
        // Remove all candies of the swapped-with color (use most common color in match)
        const targetColor = act.color;
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++)
            if (gs.grid[r][c].color === targetColor) toRemove.add(`${r},${c}`);
      }
    }
    gs.specialActivations = [];

    let points = 0;
    const removedCells: [number, number][] = [];

    for (const cellKey of toRemove) {
      const [r, c] = cellKey.split(",").map(Number);
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
      const cell = gs.grid[r][c];
      if (cell.color === CandyColor.Empty && !cell.chocolate) continue;

      // Score
      let pts = 60;
      if (cell.special === SpecialType.StripedH || cell.special === SpecialType.StripedV) pts = 50;
      if (cell.special === SpecialType.Wrapped) pts = 60;
      if (cell.special === SpecialType.ColorBomb) pts = 200;
      points += pts * gs.cascadeMultiplier;
      removedCells.push([r, c]);

      // Objective updates
      if (cell.jelly > 0) {
        cell.jelly = (cell.jelly - 1) as 0 | 1 | 2;
        if (cell.jelly === 0) gs.jelliesLeft = Math.max(0, gs.jelliesLeft - 1);
      }
      if (cell.frosted) {
        cell.frosted = false;
        gs.frostingsLeft = Math.max(0, gs.frostingsLeft - 1);
      }
      if (cell.chocolate) {
        cell.chocolate = false;
        gs.chocolatesLeft = Math.max(0, gs.chocolatesLeft - 1);
      }

      // Also clear frosting on adjacent cells (matching "over" them)
      const adjDirs = [[0,1],[0,-1],[1,0],[-1,0]];
      for (const [dr, dc] of adjDirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
          if (gs.grid[nr][nc].frosted) {
            gs.grid[nr][nc].frosted = false;
            gs.frostingsLeft = Math.max(0, gs.frostingsLeft - 1);
          }
        }
      }

      // Handle ingredient falling
      if (cell.ingredient) {
        cell.ingredient = false;
        // Move ingredient down
        const idx = gs.ingredientPositions.findIndex(([ir, ic]) => ir === r && ic === c);
        if (idx >= 0) {
          if (r >= ROWS - 1) {
            // Dropped!
            gs.ingredientsDropped++;
            gs.ingredientPositions.splice(idx, 1);
          } else {
            gs.ingredientPositions[idx] = [r + 1, c];
            gs.grid[r + 1][c].ingredient = true;
          }
        }
      }

      // Animate out
      cell.alpha = 0.8;
      cell.scale = 1.3;

      // Particles
      if (cell.color !== CandyColor.Empty) {
        const px = GRID_X + c * CELL + CELL / 2;
        const py = GRID_Y + r * CELL + CELL / 2;
        spawnParticles(gs.particles, px, py, CANDY_COLORS[cell.color].fill);
      }
    }

    // Mark matching cells for animation
    gs.matchingCells = removedCells;

    // Clear matched cells (after animation step)
    for (const [r, c] of removedCells) {
      const cell = gs.grid[r][c];
      cell.color = CandyColor.Empty;
      cell.special = SpecialType.None;
      cell.ingredient = false;
    }

    // Place special creations
    for (const sc of specialCreations) {
      if (gs.grid[sc.r][sc.c].color === CandyColor.Empty) {
        gs.grid[sc.r][sc.c].color = sc.color;
        gs.grid[sc.r][sc.c].special = sc.special;
        gs.grid[sc.r][sc.c].alpha = 1;
        gs.grid[sc.r][sc.c].scale = 1;
      }
    }

    // Float text
    if (points > 0) {
      const x = CW / 2;
      const y = GRID_Y + ROWS * CELL / 2;
      let text = `+${points}`;
      if (gs.cascadeMultiplier > 1) text += ` ×${gs.cascadeMultiplier}!`;
      gs.floatTexts.push({ x, y, text, alpha: 1, dy: -1.5, color: "#FFD700" });
    }

    gs.score += points;
    gs.cascadeMultiplier++;

    // Chocolate spread (each turn if no adjacent match)
    if (gs.level.type === "chocolate" && gs.chocolatesLeft > 0) {
      // Only spread if the total cascadeMultiplier is 1 (first match of a move)
      if (gs.cascadeMultiplier <= 2) {
        const newChocolate: [number, number][] = [];
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (gs.grid[r][c].chocolate) {
              const spread = [[0,1],[0,-1],[1,0],[-1,0]];
              for (const [dr, dc] of spread) {
                const nr = r + dr, nc = c + dc;
                if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS &&
                    !gs.grid[nr][nc].chocolate &&
                    gs.grid[nr][nc].color !== CandyColor.Empty &&
                    (!gs.level.gridMask || gs.level.gridMask[nr][nc])) {
                  newChocolate.push([nr, nc]);
                }
              }
            }
          }
        }
        // Apply one spread (limit to 1 per turn to not overwhelm)
        if (newChocolate.length > 0) {
          const pick = newChocolate[Math.floor(Math.random() * newChocolate.length)];
          gs.grid[pick[0]][pick[1]].chocolate = true;
          gs.chocolatesLeft++;
        }
      }
    }

    return points;
  }, []);

  // ── Refill grid: apply gravity, spawn new candies ──────────────────────────
  const refillGrid = useCallback((gs: GameState) => {
    const { grid, level } = gs;
    // Gravity: drop candies down
    for (let c = 0; c < COLS; c++) {
      if (level.gridMask && !level.gridMask[0][c]) continue;
      let emptyRow = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (level.gridMask && !level.gridMask[r][c]) continue;
        if (grid[r][c].color !== CandyColor.Empty || grid[r][c].chocolate) {
          if (emptyRow !== r) {
            grid[emptyRow][c] = { ...grid[r][c], targetY: emptyRow, y: grid[r][c].y };
            grid[r][c] = makeEmptyCell(r, c);
          }
          emptyRow--;
        }
      }
      // Spawn new candies from top
      let spawnRow = -1;
      for (let r = emptyRow; r >= 0; r--) {
        if (level.gridMask && !level.gridMask[r][c]) continue;
        const cell = makeEmptyCell(r, c);
        cell.color = randomColor();
        cell.y = spawnRow;
        cell.targetY = r;
        grid[r][c] = cell;
        spawnRow--;
      }
    }
  }, []);

  // ── GAME LOOP ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let running = true;

    const tick = () => {
      if (!running) return;
      const gs = stateRef.current;
      if (!gs) {
        ctx.fillStyle = "#1a0a2e";
        ctx.fillRect(0, 0, CW, CH);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      gs.frameCount++;

      // ── Update particles
      for (let i = gs.particles.length - 1; i >= 0; i--) {
        const p = gs.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.15;
        p.alpha -= 0.03;
        p.life -= 0.03;
        if (p.alpha <= 0) gs.particles.splice(i, 1);
      }

      // ── Update float texts
      for (let i = gs.floatTexts.length - 1; i >= 0; i--) {
        const ft = gs.floatTexts[i];
        ft.y += ft.dy;
        ft.alpha -= 0.018;
        if (ft.alpha <= 0) gs.floatTexts.splice(i, 1);
      }

      // ── Update shaking cells
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const cell = gs.grid[r][c];
          if (cell.shaking) {
            cell.shakeFrame++;
            if (cell.shakeFrame > 12) {
              cell.shaking = false;
              cell.shakeFrame = 0;
            }
          }
        }
      }

      // ── Update fall animations
      let anyFalling = false;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const cell = gs.grid[r][c];
          if (Math.abs(cell.y - cell.targetY) > 0.01) {
            cell.y += (cell.targetY - cell.y) * 0.28;
            anyFalling = true;
          } else {
            cell.y = cell.targetY;
          }
          // Scale / alpha pop for matched cells
          if (cell.scale > 1) {
            cell.scale = Math.max(0, cell.scale - 0.08);
          }
        }
      }

      // ── Phase state machine
      switch (gs.phase) {
        case "IDLE": {
          // Check for valid moves
          if (!hasValidMoves(gs.grid, gs.level.gridMask)) {
            shuffleGrid(gs.grid, gs.level.gridMask);
            gs.floatTexts.push({
              x: CW / 2, y: GRID_Y + 100,
              text: "Shuffling!", alpha: 1, dy: -0.8, color: "#FF9933",
            });
          }
          break;
        }

        case "SWAPPING": {
          if (!gs.swapAnim) { gs.phase = "CHECKING"; break; }
          gs.swapAnim.progress += 0.12;
          if (gs.swapAnim.progress >= 1) {
            if (gs.swapAnim.reversing) {
              // Swap back complete, return to IDLE
              const { a, b } = gs.swapAnim;
              const tmp = gs.grid[a[0]][a[1]].color;
              gs.grid[a[0]][a[1]].color = gs.grid[b[0]][b[1]].color;
              gs.grid[b[0]][b[1]].color = tmp;
              const tmpS = gs.grid[a[0]][a[1]].special;
              gs.grid[a[0]][a[1]].special = gs.grid[b[0]][b[1]].special;
              gs.grid[b[0]][b[1]].special = tmpS;
              gs.grid[a[0]][a[1]].shaking = true;
              gs.grid[a[0]][a[1]].shakeFrame = 0;
              gs.grid[b[0]][b[1]].shaking = true;
              gs.grid[b[0]][b[1]].shakeFrame = 0;
              gs.swapAnim = null;
              gs.phase = "IDLE";
            } else {
              gs.swapAnim.progress = 1;
              gs.phase = "CHECKING";
            }
          }
          break;
        }

        case "CHECKING": {
          const matches = findAllMatches(gs.grid, gs.level.gridMask);
          if (matches.length > 0) {
            processMatches(gs, matches);
            gs.phase = "MATCHING";
            gs.phaseTimer = 18; // frames to animate
          } else {
            gs.cascadeMultiplier = 1;
            gs.swapAnim = null;
            gs.phase = "IDLE";
            // Update UI score
            setUiScore(gs.score);

            // Check win/lose conditions
            if (checkObjectiveComplete(gs)) {
              gs.pendingPhaseChange = "levelComplete";
              setLevelScore(gs.score);
              setLevelStars(computeStars(gs.score, gs.level));
            } else if (gs.movesLeft <= 0) {
              gs.pendingPhaseChange = "outOfMoves";
            }
          }
          break;
        }

        case "MATCHING": {
          gs.phaseTimer--;
          if (gs.phaseTimer <= 0) {
            // Apply gravity and spawn
            refillGrid(gs);
            gs.phase = "FALLING";
            gs.phaseTimer = 35;
          }
          break;
        }

        case "FALLING": {
          gs.phaseTimer--;
          if (gs.phaseTimer <= 0 || !anyFalling) {
            // Snap all to target
            for (let r = 0; r < ROWS; r++)
              for (let c = 0; c < COLS; c++)
                gs.grid[r][c].y = gs.grid[r][c].targetY;
            gs.phase = "CHECKING";
          }
          break;
        }

        case "SPAWNING": {
          gs.phaseTimer--;
          if (gs.phaseTimer <= 0) gs.phase = "CHECKING";
          break;
        }

        case "GAMEOVER": break;
      }

      // ── Handle pending phase change (only from loop)
      if (gs.pendingPhaseChange) {
        const pending = gs.pendingPhaseChange;
        gs.pendingPhaseChange = null;
        setUiScore(gs.score);
        if (pending === "levelComplete") {
          // Save score
          const stars = computeStars(gs.score, gs.level);
          const p = { ...progressRef.current };
          if (gs.level.id > p.levelsCleared) p.levelsCleared = gs.level.id;
          const idx = gs.level.id - 1;
          if (stars > p.stars[idx]) p.stars[idx] = stars;
          if (gs.score > p.bestScores[idx]) p.bestScores[idx] = gs.score;
          saveProgress(p);
          scoreService.saveScore("candy-crush", gs.score, {
            extra: { level: gs.level.id, stars },
          });
          setLevelScore(gs.score);
          setLevelStars(stars);
          setUiPhase("levelComplete");
        } else if (pending === "outOfMoves") {
          setUiPhase("outOfMoves");
          setTimeout(() => {
            setUiLives(prev => Math.max(0, prev - 1));
            setLevelScore(stateRef.current?.score ?? 0);
            setLevelStars(0);
            setUiPhase("levelFailed");
          }, 1500);
        }
      }

      // ── DRAW ────────────────────────────────────────────────────────────────
      const bg = gs.level.bgTheme ?? "#1a0a2e";
      drawBackground(ctx, bg);
      drawGrid(ctx, gs, gs.selected, gs.frameCount);
      drawParticles(ctx, gs.particles);
      drawFloatTexts(ctx, gs.floatTexts);
      drawHUD(
        ctx, gs.level, gs.score, gs.movesLeft,
        gs.jelliesLeft, gs.frostingsLeft, gs.chocolatesLeft,
        gs.level.target - gs.ingredientsDropped,
      );

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      running = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [processMatches, refillGrid, saveProgress]);

  // ── INPUT HANDLERS ─────────────────────────────────────────────────────────
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const canvasToGrid = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CW / rect.width;
    const scaleY = CH / rect.height;
    const cx = (clientX - rect.left) * scaleX;
    const cy = (clientY - rect.top) * scaleY;
    const col = Math.floor((cx - GRID_X) / CELL);
    const row = Math.floor((cy - GRID_Y) / CELL);
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return null;
    return { row, col };
  }, []);

  const handleSwapAttempt = useCallback((
    gs: GameState,
    a: [number, number],
    b: [number, number],
  ) => {
    if (gs.phase !== "IDLE") return;
    if (!isAdjacent(a, b)) return;
    if (gs.level.gridMask && (!gs.level.gridMask[a[0]][a[1]] || !gs.level.gridMask[b[0]][b[1]])) return;
    if (gs.grid[a[0]][a[1]].color === CandyColor.Empty && !gs.grid[a[0]][a[1]].chocolate) return;
    if (gs.grid[b[0]][b[1]].color === CandyColor.Empty && !gs.grid[b[0]][b[1]].chocolate) return;

    // Do the swap
    const tmpColor = gs.grid[a[0]][a[1]].color;
    gs.grid[a[0]][a[1]].color = gs.grid[b[0]][b[1]].color;
    gs.grid[b[0]][b[1]].color = tmpColor;
    const tmpSpecial = gs.grid[a[0]][a[1]].special;
    gs.grid[a[0]][a[1]].special = gs.grid[b[0]][b[1]].special;
    gs.grid[b[0]][b[1]].special = tmpSpecial;

    const matches = findAllMatches(gs.grid, gs.level.gridMask);
    const valid = matches.length > 0 ||
      gs.grid[a[0]][a[1]].special !== SpecialType.None ||
      gs.grid[b[0]][b[1]].special !== SpecialType.None;

    if (!valid) {
      // Swap back immediately (will animate reverse)
      gs.grid[b[0]][b[1]].color = gs.grid[a[0]][a[1]].color;
      gs.grid[a[0]][a[1]].color = tmpColor;
      gs.grid[b[0]][b[1]].special = gs.grid[a[0]][a[1]].special;
      gs.grid[a[0]][a[1]].special = tmpSpecial;
      // Animate invalid
      gs.swapAnim = { a, b, progress: 0, reversing: false };
      gs.phase = "SWAPPING";
      // Then reverse
      setTimeout(() => {
        if (stateRef.current?.swapAnim) {
          stateRef.current.swapAnim.reversing = true;
          stateRef.current.swapAnim.progress = 0;
        }
      }, 200);
    } else {
      gs.movesLeft--;
      gs.swapAnim = { a, b, progress: 0, reversing: false };
      gs.phase = "SWAPPING";
      gs.selected = null;
    }
  }, []);

  const handlePointerDown = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (uiPhase !== "playing") return;
    const gs = stateRef.current;
    if (!gs || gs.phase !== "IDLE") return;

    let clientX: number, clientY: number;
    if ("touches" in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
      touchStartRef.current = { x: clientX, y: clientY };
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const pos = canvasToGrid(clientX, clientY);
    if (!pos) return;

    const { row, col } = pos;
    if (gs.level.gridMask && !gs.level.gridMask[row][col]) return;

    if (gs.selected) {
      const [sr, sc] = gs.selected;
      if (sr === row && sc === col) {
        gs.selected = null;
      } else if (isAdjacent(gs.selected, [row, col])) {
        handleSwapAttempt(gs, gs.selected, [row, col]);
        gs.selected = null;
      } else {
        gs.selected = [row, col];
      }
    } else {
      gs.selected = [row, col];
    }
  }, [uiPhase, canvasToGrid, handleSwapAttempt]);

  const handlePointerUp = useCallback((e: React.TouchEvent) => {
    if (uiPhase !== "playing") return;
    const gs = stateRef.current;
    if (!gs || gs.phase !== "IDLE") return;
    if (!touchStartRef.current) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    const absDx = Math.abs(dx), absDy = Math.abs(dy);
    if (absDx < 10 && absDy < 10) return; // tap, handled by pointer down

    const pos = canvasToGrid(touch.clientX - dx, touch.clientY - dy);
    if (!pos) return;

    const { row, col } = pos;
    let targetRow = row, targetCol = col;
    if (absDx > absDy) {
      targetCol = col + (dx > 0 ? 1 : -1);
    } else {
      targetRow = row + (dy > 0 ? 1 : -1);
    }

    if (targetRow < 0 || targetRow >= ROWS || targetCol < 0 || targetCol >= COLS) return;
    handleSwapAttempt(gs, [row, col], [targetRow, targetCol]);
    gs.selected = null;
  }, [uiPhase, canvasToGrid, handleSwapAttempt]);

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <GameWrapper
      gameSlug="candy-crush"
      title="Candy Crush"
      score={uiScore}
      lives={uiLives}
      maxLives={5}
      onRestart={goToLevelMap}
      mobileHintText="Tap to swap candies"
    >
      <div
        className="relative flex flex-col items-center justify-center w-full h-full"
        style={{ background: "#1a0a2e" }}
      >
        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          style={{
            touchAction: "none",
            cursor: uiPhase === "playing" ? "pointer" : "default",
            maxHeight: "calc(100dvh - 56px - 8px)",
            maxWidth: "100%",
            display: "block",
            visibility: uiPhase === "playing" ? "visible" : "hidden",
          }}
          onMouseDown={handlePointerDown}
          onTouchStart={handlePointerDown}
          onTouchEnd={handlePointerUp}
        />

        {/* ── LEVEL MAP ──────────────────────────────────────────────────── */}
        <AnimatePresence>
          {uiPhase === "levelMap" && (
            <LevelMap
              progress={progress}
              onSelectLevel={startLevel}
              lives={uiLives}
              allTimeBest={allTimeBest}
            />
          )}
        </AnimatePresence>

        {/* ── LEVEL START MODAL ──────────────────────────────────────────── */}
        <AnimatePresence>
          {uiPhase === "levelStart" && (
            <LevelStartOverlay levelId={currentLevelId} />
          )}
        </AnimatePresence>

        {/* ── OUT OF MOVES ───────────────────────────────────────────────── */}
        <AnimatePresence>
          {uiPhase === "outOfMoves" && (
            <motion.div
              className="absolute inset-0 flex items-center justify-center"
              style={{ background: "rgba(0,0,0,0.75)", zIndex: 50 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", damping: 12 }}
                className="text-center"
              >
                <div style={{ fontSize: 48 }}>😵</div>
                <div style={{ color: "#FF3355", fontSize: 28, fontWeight: 700, fontFamily: "'DM Sans', sans-serif" }}>
                  Out of Moves!
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── LEVEL COMPLETE ─────────────────────────────────────────────── */}
        <AnimatePresence>
          {uiPhase === "levelComplete" && (
            <LevelCompleteOverlay
              levelId={currentLevelId}
              score={levelScore}
              stars={levelStars}
              onNext={currentLevelId < 30 ? nextLevel : goToLevelMap}
              onLevelMap={goToLevelMap}
            />
          )}
        </AnimatePresence>

        {/* ── LEVEL FAILED ───────────────────────────────────────────────── */}
        <AnimatePresence>
          {uiPhase === "levelFailed" && (
            <LevelFailedOverlay
              levelId={currentLevelId}
              score={levelScore}
              lives={uiLives}
              onRetry={uiLives > 0 ? retryLevel : undefined}
              onLevelMap={goToLevelMap}
            />
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// LEVEL MAP COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
interface LevelMapProps {
  progress: CandyProgress;
  onSelectLevel: (id: number) => void;
  lives: number;
  allTimeBest: number;
}

function LevelMap({ progress, onSelectLevel, lives, allTimeBest }: LevelMapProps) {
  const { levelsCleared, stars, bestScores } = progress;

  // Serpentine: 6 rows of 5 levels
  // Row 0 (top): levels 26–30 (left→right)
  // Row 1: levels 21–25 (right→left)
  // Row 2: levels 16–20 (left→right)
  // Row 3: levels 11–15 (right→left)
  // Row 4: levels 6–10 (left→right)
  // Row 5 (bottom): levels 1–5 (right→left)

  const mapW = CW;
  const mapH = 520;
  const nodeSize = 52;
  const colSpacing = 60;
  const rowSpacing = 76;
  const startX = 30;
  const startY = 40;

  interface NodeInfo {
    id: number;
    x: number;
    y: number;
    cleared: boolean;
    locked: boolean;
    isCurrent: boolean;
    starsCount: number;
  }

  const nodes: NodeInfo[] = [];
  for (let lvl = 1; lvl <= 30; lvl++) {
    const idx = lvl - 1;
    const rowIndex = Math.floor((lvl - 1) / 5); // 0..5
    const colIndex = (lvl - 1) % 5; // 0..4
    const displayRow = 5 - rowIndex; // flip: lvl 1 at bottom
    const isLeftToRight = displayRow % 2 === 1; // odd rows: L→R; even rows: R→L
    const displayCol = isLeftToRight ? colIndex : 4 - colIndex;
    const x = startX + displayCol * colSpacing;
    const y = startY + displayRow * rowSpacing;
    nodes.push({
      id: lvl,
      x,
      y,
      cleared: levelsCleared >= lvl,
      locked: levelsCleared < lvl - 1,
      isCurrent: levelsCleared === lvl - 1,
      starsCount: stars[idx] ?? 0,
    });
  }

  return (
    <motion.div
      className="absolute inset-0 overflow-y-auto"
      style={{
        background: "linear-gradient(180deg, #1a0a2e 0%, #2d1b69 50%, #1a0a2e 100%)",
        zIndex: 40,
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* Header */}
      <div
        className="sticky top-0 z-10 flex flex-col items-center py-3 px-4"
        style={{ background: "rgba(10,0,30,0.85)", backdropFilter: "blur(8px)" }}
      >
        <span
          style={{
            fontFamily: "'DM Sans', sans-serif",
            fontWeight: 800,
            fontSize: 22,
            color: "#FFD700",
            textShadow: "0 0 12px rgba(255,215,0,0.5)",
          }}
        >
          🍬 Candy Crush
        </span>
        <div className="flex items-center gap-4 mt-1">
          <span style={{ color: "#FF9933", fontSize: 13, fontFamily: "'DM Sans', sans-serif" }}>
            ❤️ {lives}/5 lives
          </span>
          {allTimeBest > 0 && (
            <span style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, fontFamily: "'DM Sans', sans-serif" }}>
              Best: {allTimeBest.toLocaleString()}
            </span>
          )}
        </div>
      </div>

      {/* Map */}
      <div style={{ position: "relative", width: mapW, height: mapH, margin: "0 auto" }}>
        {/* Path lines */}
        <svg
          style={{ position: "absolute", top: 0, left: 0, width: mapW, height: mapH, pointerEvents: "none" }}
        >
          {nodes.slice(0, -1).map((node, i) => {
            const next = nodes[i + 1];
            return (
              <line
                key={`line-${i}`}
                x1={node.x + nodeSize / 2}
                y1={node.y + nodeSize / 2}
                x2={next.x + nodeSize / 2}
                y2={next.y + nodeSize / 2}
                stroke={node.cleared ? "rgba(255,215,0,0.4)" : "rgba(255,255,255,0.1)"}
                strokeWidth={3}
                strokeDasharray={node.cleared ? "none" : "6 4"}
              />
            );
          })}
        </svg>

        {/* Level nodes */}
        {nodes.map(node => (
          <motion.button
            key={node.id}
            onClick={() => !node.locked && onSelectLevel(node.id)}
            animate={node.isCurrent ? { scale: [1, 1.08, 1] } : { scale: 1 }}
            transition={node.isCurrent ? { repeat: Infinity, duration: 1.2 } : {}}
            disabled={node.locked}
            style={{
              position: "absolute",
              left: node.x,
              top: node.y,
              width: nodeSize,
              height: nodeSize,
              borderRadius: "50%",
              background: node.cleared
                ? "linear-gradient(135deg, #FFD700, #FF8C00)"
                : node.isCurrent
                  ? "linear-gradient(135deg, #FF9933, #FF4499)"
                  : node.locked
                    ? "#333"
                    : "linear-gradient(135deg, #9B30FF, #1E90FF)",
              border: `3px solid ${node.cleared ? "rgba(255,220,0,0.6)" : node.isCurrent ? "rgba(255,153,51,0.8)" : "rgba(255,255,255,0.2)"}`,
              boxShadow: node.isCurrent
                ? "0 0 20px rgba(255,153,51,0.8)"
                : node.cleared
                  ? "0 0 10px rgba(255,215,0,0.4)"
                  : "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              cursor: node.locked ? "not-allowed" : "pointer",
              opacity: node.locked ? 0.45 : 1,
            }}
          >
            <span
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontWeight: 800,
                fontSize: 14,
                color: node.locked ? "#888" : "#fff",
                lineHeight: 1,
              }}
            >
              {node.locked ? "🔒" : node.id}
            </span>
            {node.starsCount > 0 && (
              <div style={{ display: "flex", gap: 1, marginTop: 2 }}>
                {[1, 2, 3].map(s => (
                  <span key={s} style={{ fontSize: 7, opacity: s <= node.starsCount ? 1 : 0.2 }}>
                    ⭐
                  </span>
                ))}
              </div>
            )}
            {node.cleared && bestScores[node.id - 1] > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: nodeSize + 2,
                  left: "50%",
                  transform: "translateX(-50%)",
                  fontSize: 9,
                  color: "rgba(255,255,255,0.55)",
                  fontFamily: "'DM Sans', sans-serif",
                  whiteSpace: "nowrap",
                }}
              >
                {bestScores[node.id - 1].toLocaleString()}
              </span>
            )}
          </motion.button>
        ))}
      </div>

      <div style={{ height: 24 }} />
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// LEVEL START OVERLAY
// ─────────────────────────────────────────────────────────────────────────────
function LevelStartOverlay({ levelId }: { levelId: number }) {
  const level = LEVEL_CONFIGS[levelId - 1];
  const typeLabels: Record<string, string> = {
    score: "Reach the score!",
    jelly: "Clear all jelly!",
    ingredient: "Drop the cherries!",
    frosting: "Break all ice!",
    chocolate: "Clear the chocolate!",
  };
  const typeIcons: Record<string, string> = {
    score: "⭐",
    jelly: "🟦",
    ingredient: "🍒",
    frosting: "❄️",
    chocolate: "🍫",
  };

  return (
    <motion.div
      className="absolute inset-0 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.75)", zIndex: 50 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="flex flex-col items-center gap-3 px-8 py-6 rounded-2xl"
        style={{
          background: "linear-gradient(135deg, #1a0a2e, #2d1b69)",
          border: "2px solid rgba(255,215,0,0.5)",
          boxShadow: "0 0 40px rgba(155,48,255,0.4)",
        }}
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", damping: 12, delay: 0.1 }}
      >
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.6)", fontFamily: "'DM Sans', sans-serif" }}>
          Level {levelId}
        </div>
        <div style={{ fontSize: 42 }}>{typeIcons[level.type]}</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: "#FFD700", fontFamily: "'DM Sans', sans-serif" }}>
          {typeLabels[level.type]}
        </div>
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.7)", fontFamily: "'DM Sans', sans-serif" }}>
          {level.moves} moves • Target: {level.target}
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// LEVEL COMPLETE OVERLAY
// ─────────────────────────────────────────────────────────────────────────────
interface LevelCompleteProps {
  levelId: number;
  score: number;
  stars: number;
  onNext: () => void;
  onLevelMap: () => void;
}

function LevelCompleteOverlay({ levelId, score, stars, onNext, onLevelMap }: LevelCompleteProps) {
  return (
    <motion.div
      className="absolute inset-0 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.8)", zIndex: 50 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="flex flex-col items-center gap-4 px-8 py-7 rounded-2xl w-72"
        style={{
          background: "linear-gradient(135deg, #1a2e0a, #2d6933)",
          border: "2px solid rgba(100,255,100,0.4)",
          boxShadow: "0 0 40px rgba(50,205,50,0.4)",
        }}
        initial={{ scale: 0.5, y: 40, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: "spring", damping: 12 }}
      >
        <div style={{ fontSize: 36 }}>🎉</div>
        <div style={{ fontSize: 24, fontWeight: 800, color: "#FFD700", fontFamily: "'DM Sans', sans-serif" }}>
          Level {levelId} Complete!
        </div>

        {/* Stars */}
        <div className="flex items-center gap-2">
          {[1, 2, 3].map(s => (
            <motion.span
              key={s}
              style={{ fontSize: 32 }}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: s <= stars ? 1 : 0.4, rotate: 0, opacity: s <= stars ? 1 : 0.25 }}
              transition={{ delay: s * 0.2, type: "spring", damping: 8 }}
            >
              ⭐
            </motion.span>
          ))}
        </div>

        <div style={{ fontSize: 18, color: "#fff", fontFamily: "'DM Sans', sans-serif" }}>
          Score: <strong>{score.toLocaleString()}</strong>
        </div>

        <div className="flex gap-3 w-full mt-2">
          <button
            onClick={onLevelMap}
            className="flex-1 py-2 rounded-xl font-bold text-sm"
            style={{
              background: "rgba(255,255,255,0.12)",
              color: "#fff",
              border: "1px solid rgba(255,255,255,0.2)",
              fontFamily: "'DM Sans', sans-serif",
              cursor: "pointer",
            }}
          >
            Map
          </button>
          <button
            onClick={onNext}
            className="flex-1 py-2 rounded-xl font-bold text-sm"
            style={{
              background: "linear-gradient(135deg, #FFD700, #FF8C00)",
              color: "#1a0a2e",
              border: "none",
              fontFamily: "'DM Sans', sans-serif",
              cursor: "pointer",
            }}
          >
            {levelId < 30 ? "Next Level →" : "Done!"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// LEVEL FAILED OVERLAY
// ─────────────────────────────────────────────────────────────────────────────
interface LevelFailedProps {
  levelId: number;
  score: number;
  lives: number;
  onRetry?: () => void;
  onLevelMap: () => void;
}

function LevelFailedOverlay({ levelId, score, lives, onRetry, onLevelMap }: LevelFailedProps) {
  return (
    <motion.div
      className="absolute inset-0 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.82)", zIndex: 50 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="flex flex-col items-center gap-4 px-8 py-7 rounded-2xl w-72"
        style={{
          background: "linear-gradient(135deg, #2e0a0a, #6e1b1b)",
          border: "2px solid rgba(255,50,50,0.4)",
          boxShadow: "0 0 40px rgba(255,50,50,0.3)",
        }}
        initial={{ scale: 0.5, y: 40, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: "spring", damping: 12 }}
      >
        <div style={{ fontSize: 42 }}>😢</div>
        <div style={{ fontSize: 22, fontWeight: 800, color: "#FF3355", fontFamily: "'DM Sans', sans-serif" }}>
          Level {levelId} Failed
        </div>

        {/* 0 Stars */}
        <div className="flex items-center gap-2">
          {[1, 2, 3].map(s => (
            <span key={s} style={{ fontSize: 28, opacity: 0.2 }}>⭐</span>
          ))}
        </div>

        <div style={{ fontSize: 16, color: "rgba(255,255,255,0.8)", fontFamily: "'DM Sans', sans-serif" }}>
          Score: {score.toLocaleString()}
        </div>

        {lives <= 0 && (
          <div style={{ fontSize: 13, color: "#FF9933", fontFamily: "'DM Sans', sans-serif" }}>
            No lives left! Wait 30 min to refill.
          </div>
        )}

        <div className="flex gap-3 w-full mt-2">
          <button
            onClick={onLevelMap}
            className="flex-1 py-2 rounded-xl font-bold text-sm"
            style={{
              background: "rgba(255,255,255,0.12)",
              color: "#fff",
              border: "1px solid rgba(255,255,255,0.2)",
              fontFamily: "'DM Sans', sans-serif",
              cursor: "pointer",
            }}
          >
            Map
          </button>
          {onRetry && (
            <button
              onClick={onRetry}
              className="flex-1 py-2 rounded-xl font-bold text-sm"
              style={{
                background: "linear-gradient(135deg, #FF3355, #CC0033)",
                color: "#fff",
                border: "none",
                fontFamily: "'DM Sans', sans-serif",
                cursor: "pointer",
              }}
            >
              ↩ Retry
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
