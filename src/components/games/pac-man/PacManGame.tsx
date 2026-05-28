"use client";
import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─── Constants ────────────────────────────────────────────────────────────────

const CW = 420;
const CH = 480;
const COLS = 21;
const ROWS = 21;
const CELL = CW / COLS; // 20px

// ─── Maze ─────────────────────────────────────────────────────────────────────
// 0=wall, 1=dot, 2=power_pellet, 3=empty, 4=ghost_door, 5=ghost_home

const MAZE_TEMPLATE: number[][] = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,1,1,1,1,1,0,1,1,1,1,1,1,1,0,1,1,1,1,1,0],
  [0,2,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,2,0],
  [0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0],
  [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
  [0,1,0,0,1,0,1,0,0,0,0,0,0,0,1,0,1,0,0,1,0],
  [0,1,1,1,1,0,1,1,1,0,3,0,1,1,1,0,1,1,1,1,0],
  [0,0,0,0,1,0,0,0,3,0,3,0,3,0,0,0,1,0,0,0,0],
  [0,0,0,0,1,0,3,5,5,5,5,5,5,5,3,0,1,0,0,0,0],
  [0,0,0,0,1,0,3,5,3,3,4,3,3,5,3,0,1,0,0,0,0],
  [3,3,3,3,1,0,3,5,3,3,3,3,3,5,3,0,1,3,3,3,3],
  [3,3,3,3,1,0,3,5,5,5,5,5,5,5,3,0,1,3,3,3,3],
  [0,0,0,0,1,0,3,3,3,3,3,3,3,3,3,0,1,0,0,0,0],
  [0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,0],
  [0,1,1,1,1,1,1,1,1,1,3,1,1,1,1,1,1,1,1,1,0],
  [0,1,0,0,1,0,0,0,1,0,3,0,1,0,0,0,1,0,0,1,0],
  [0,2,0,0,1,0,0,0,1,0,3,0,1,0,0,0,1,0,0,2,0],
  [0,1,1,1,1,1,1,1,1,1,3,1,1,1,1,1,1,1,1,1,0],
  [0,1,0,0,0,0,1,0,0,0,3,0,0,0,1,0,0,0,0,1,0],
  [0,1,1,1,1,1,1,1,1,1,3,1,1,1,1,1,1,1,1,1,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

// ─── Types ────────────────────────────────────────────────────────────────────

type Direction = "left" | "right" | "up" | "down" | "none";
type Phase = "menu" | "playing" | "paused" | "dying" | "levelComplete" | "gameOver";
type GhostMode = "scatter" | "chase" | "frightened" | "eaten";
type Difficulty = "easy" | "medium" | "hard";

interface Vec2 { row: number; col: number; }
interface PxPos { x: number; y: number; }

interface Ghost {
  id: number;
  name: "blinky" | "pinky" | "inky" | "clyde";
  color: string;
  row: number;
  col: number;
  px: number; // pixel x (center)
  py: number; // pixel y (center)
  dir: Direction;
  nextDir: Direction;
  mode: GhostMode;
  prevMode: GhostMode; // mode before frightened
  scatterTarget: Vec2;
  frightenedTimer: number;
  releaseTimer: number; // ticks before leaving house
  inHouse: boolean;
  ghostScore: number; // 200/400/800/1600 for chain
  flashTimer: number; // for end-of-frightened flash
}

interface PacMan {
  row: number;
  col: number;
  px: number;
  py: number;
  dir: Direction;
  nextDir: Direction;
  mouthAngle: number; // 0..0.25 (fraction of PI)
  mouthOpen: boolean;
  deathFrame: number; // 0=alive, 1-30=dying animation
  alive: boolean;
}

interface GameState {
  phase: Phase;
  maze: number[][];
  pacman: PacMan;
  ghosts: Ghost[];
  score: number;
  lives: number;
  level: number;
  dotsLeft: number;
  totalDots: number;
  ghostChain: number; // 0-3 for 200/400/800/1600 chain
  modeTimer: number; // ticks in current scatter/chase cycle
  modePhase: number; // 0=scatter,1=chase,2=scatter,3=chase...
  frightDuration: number;
  ghostSpeedMult: number;
  levelComplete: boolean;
  frameCount: number;
  pelletPulse: number; // 0..2PI for pulsing animation
  moveTimer: number;   // pacman pixel-move sub-tick
  difficulty: Difficulty;
  // Ghost move timers
  ghostMoveTimers: number[];
}

// Mode cycle: scatter 7s, chase 20s, scatter 5s, chase indefinite (at 60fps)
const MODE_CYCLE = [7 * 60, 20 * 60, 5 * 60, 99999 * 60];

// Scatter corners [row, col]
const SCATTER_TARGETS: Record<string, Vec2> = {
  blinky: { row: 0, col: COLS - 2 },
  pinky:  { row: 0, col: 1 },
  inky:   { row: ROWS - 1, col: COLS - 2 },
  clyde:  { row: ROWS - 1, col: 1 },
};

// Ghost release delays (in ticks)
const RELEASE_DELAYS = [0, 60 * 2, 60 * 4, 60 * 6];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function deepCloneMaze(m: number[][]): number[][] {
  return m.map(r => [...r]);
}

function cellCenter(row: number, col: number): PxPos {
  return { x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 };
}

function isWalkable(maze: number[][], row: number, col: number, isGhost = false): boolean {
  if (row < 0 || row >= ROWS) return false;
  // Tunnel cols wrap handled outside
  const c = ((col % COLS) + COLS) % COLS;
  const cell = maze[row]?.[c];
  if (cell === undefined) return false;
  if (cell === 0) return false;
  if (cell === 4) return isGhost; // ghost door: only ghosts pass
  return true;
}

function dirVec(d: Direction): Vec2 {
  if (d === "left")  return { row: 0, col: -1 };
  if (d === "right") return { row: 0, col:  1 };
  if (d === "up")    return { row: -1, col: 0 };
  if (d === "down")  return { row:  1, col: 0 };
  return { row: 0, col: 0 };
}

function oppositeDir(d: Direction): Direction {
  if (d === "left")  return "right";
  if (d === "right") return "left";
  if (d === "up")    return "down";
  if (d === "down")  return "up";
  return "none";
}

function dist(a: Vec2, b: Vec2): number {
  return Math.sqrt((a.row - b.row) ** 2 + (a.col - b.col) ** 2);
}

function countDots(maze: number[][]): number {
  let n = 0;
  for (const row of maze) for (const c of row) if (c === 1 || c === 2) n++;
  return n;
}

function isTunnelRow(row: number): boolean {
  return row >= 7 && row <= 12;
}

// ─── Ghost AI ─────────────────────────────────────────────────────────────────

function getGhostTarget(g: Ghost, pac: PacMan, blinky: Ghost): Vec2 {
  if (g.mode === "scatter") return g.scatterTarget;
  if (g.mode === "frightened") return { row: pac.row, col: pac.col }; // overridden in movement
  if (g.mode === "eaten") return { row: 9, col: 10 }; // return to house

  // Chase targets
  const pv = dirVec(pac.dir === "none" ? "right" : pac.dir);
  switch (g.name) {
    case "blinky":
      return { row: pac.row, col: pac.col };
    case "pinky": {
      // 4 tiles ahead of Pac-Man
      return { row: pac.row + pv.row * 4, col: pac.col + pv.col * 4 };
    }
    case "inky": {
      // 2 tiles ahead of Pac-Man
      return { row: pac.row + pv.row * 2, col: pac.col + pv.col * 2 };
    }
    case "clyde": {
      const d = dist({ row: g.row, col: g.col }, { row: pac.row, col: pac.col });
      if (d > 8) return { row: pac.row, col: pac.col };
      return g.scatterTarget;
    }
  }
}

function chooseGhostDir(g: Ghost, maze: number[][], target: Vec2, pac: PacMan): Direction {
  const dirs: Direction[] = ["up", "left", "down", "right"];
  const opposite = oppositeDir(g.dir === "none" ? "left" : g.dir);

  // Frightened: random valid direction
  if (g.mode === "frightened") {
    const valid = dirs.filter(d => {
      if (d === opposite) return false;
      const v = dirVec(d);
      const nr = g.row + v.row;
      const nc = ((g.col + v.col) % COLS + COLS) % COLS;
      // No going up through ghost door when frightened
      if (maze[nr]?.[nc] === 4) return false;
      return isWalkable(maze, nr, nc, true);
    });
    if (valid.length === 0) return opposite; // forced reverse
    return valid[Math.floor(Math.random() * valid.length)];
  }

  // Eaten: navigate back toward house center
  const targetEff = g.mode === "eaten" ? { row: 9, col: 10 } : target;

  let bestDir: Direction = "none";
  let bestDist = Infinity;

  for (const d of dirs) {
    if (d === opposite && g.mode !== "eaten") continue;
    const v = dirVec(d);
    const nr = g.row + v.row;
    const nc = ((g.col + v.col) % COLS + COLS) % COLS;
    if (!isWalkable(maze, nr, nc, true)) continue;
    // Ghosts can't go up at specific tiles (ghost house door from outside)
    if (d === "up" && maze[nr]?.[nc] === 4 && !g.inHouse && g.mode !== "eaten") continue;

    const d2 = dist({ row: nr, col: nc }, targetEff);
    if (d2 < bestDist) {
      bestDist = d2;
      bestDir = d;
    }
  }
  return bestDir === "none" ? (g.dir === "none" ? "left" : g.dir) : bestDir;
}

// ─── Initial state builders ───────────────────────────────────────────────────

function makePacman(): PacMan {
  const pos = cellCenter(19, 10);
  return {
    row: 19, col: 10,
    px: pos.x, py: pos.y,
    dir: "left", nextDir: "left",
    mouthAngle: 0.2,
    mouthOpen: true,
    deathFrame: 0,
    alive: true,
  };
}

function makeGhosts(): Ghost[] {
  const defs: Array<{ name: Ghost["name"]; color: string; startRow: number; startCol: number; releaseIdx: number }> = [
    { name: "blinky", color: "#FF0000", startRow: 9,  startCol: 10, releaseIdx: 0 },
    { name: "pinky",  color: "#FFB8FF", startRow: 9,  startCol: 10, releaseIdx: 1 },
    { name: "inky",   color: "#00FFFF", startRow: 10, startCol: 8,  releaseIdx: 2 },
    { name: "clyde",  color: "#FFB852", startRow: 10, startCol: 12, releaseIdx: 3 },
  ];
  return defs.map((d, i) => {
    const pos = cellCenter(d.startRow, d.startCol);
    return {
      id: i,
      name: d.name,
      color: d.color,
      row: d.startRow,
      col: d.startCol,
      px: pos.x,
      py: pos.y,
      dir: "left" as Direction,
      nextDir: "left" as Direction,
      mode: "scatter" as GhostMode,
      prevMode: "scatter" as GhostMode,
      scatterTarget: SCATTER_TARGETS[d.name],
      frightenedTimer: 0,
      releaseTimer: RELEASE_DELAYS[d.releaseIdx],
      inHouse: i !== 0, // Blinky starts outside
      ghostScore: 200,
      flashTimer: 0,
    } satisfies Ghost;
  });
}

function buildInitialState(difficulty: Difficulty, level = 1): GameState {
  const maze = deepCloneMaze(MAZE_TEMPLATE);
  const totalDots = countDots(maze);

  let ghostSpeedMult = 1;
  let frightDuration = 8 * 60;

  if (difficulty === "easy")   { ghostSpeedMult = 0.7;  frightDuration = 12 * 60; }
  if (difficulty === "hard")   { ghostSpeedMult = 1.2;  frightDuration = 5 * 60; }

  // Speed increases per level
  ghostSpeedMult *= (1 + (level - 1) * 0.05);

  return {
    phase: "playing",
    maze,
    pacman: makePacman(),
    ghosts: makeGhosts(),
    score: 0,
    lives: 3,
    level,
    dotsLeft: totalDots,
    totalDots,
    ghostChain: 0,
    modeTimer: 0,
    modePhase: 0,
    frightDuration,
    ghostSpeedMult,
    levelComplete: false,
    frameCount: 0,
    pelletPulse: 0,
    moveTimer: 0,
    difficulty,
    ghostMoveTimers: [0, 0, 0, 0],
  };
}

// ─── Drawing ──────────────────────────────────────────────────────────────────

function drawMaze(ctx: CanvasRenderingContext2D, maze: number[][], pelletPulse: number) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = maze[r][c];
      const x = c * CELL;
      const y = r * CELL;

      if (cell === 0) {
        // Wall fill
        ctx.fillStyle = "#1a1a6e";
        ctx.fillRect(x, y, CELL, CELL);
      } else if (cell === 1) {
        // Dot
        ctx.beginPath();
        ctx.arc(x + CELL / 2, y + CELL / 2, 2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fill();
      } else if (cell === 2) {
        // Power pellet — pulsing
        const alpha = 0.65 + 0.35 * Math.sin(pelletPulse);
        const r2 = 4 + Math.sin(pelletPulse) * 1.5;
        ctx.beginPath();
        ctx.arc(x + CELL / 2, y + CELL / 2, r2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 240, 100, ${alpha})`;
        ctx.shadowBlur = 8;
        ctx.shadowColor = "rgba(255,220,0,0.8)";
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      // 3=empty, 4=ghost_door, 5=ghost_home: no content drawn
    }
  }

  // Draw wall borders with glow
  ctx.save();
  ctx.strokeStyle = "#4444ff";
  ctx.lineWidth = 1;
  ctx.shadowBlur = 4;
  ctx.shadowColor = "#3333cc";

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (maze[r][c] !== 0) continue;
      const x = c * CELL;
      const y = r * CELL;

      // Draw border segments only where adjacent cell is non-wall
      const neighbors: Array<[Direction, number, number]> = [
        ["up",    r - 1, c],
        ["down",  r + 1, c],
        ["left",  r, c - 1],
        ["right", r, c + 1],
      ];
      for (const [dir, nr, nc] of neighbors) {
        const neighbor = maze[nr]?.[nc];
        if (neighbor !== undefined && neighbor !== 0) {
          ctx.beginPath();
          if (dir === "up")    { ctx.moveTo(x, y); ctx.lineTo(x + CELL, y); }
          if (dir === "down")  { ctx.moveTo(x, y + CELL); ctx.lineTo(x + CELL, y + CELL); }
          if (dir === "left")  { ctx.moveTo(x, y); ctx.lineTo(x, y + CELL); }
          if (dir === "right") { ctx.moveTo(x + CELL, y); ctx.lineTo(x + CELL, y + CELL); }
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();

  // Ghost door (row 9, col 10)
  ctx.save();
  ctx.strokeStyle = "#FFB8FF";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10 * CELL, 9 * CELL + CELL / 2);
  ctx.lineTo(11 * CELL, 9 * CELL + CELL / 2);
  ctx.stroke();
  ctx.restore();
}

function drawPacMan(ctx: CanvasRenderingContext2D, pac: PacMan) {
  if (!pac.alive && pac.deathFrame === 0) return;

  const { px, py } = pac;
  const r = CELL * 0.45;

  ctx.save();
  ctx.translate(px, py);

  if (pac.deathFrame > 0) {
    // Death animation: shrink and rotate open
    const progress = pac.deathFrame / 30;
    const scale = 1 - progress * 0.8;
    const openAngle = (Math.PI * 2) * progress; // mouth opens fully
    ctx.scale(scale, scale);
    ctx.rotate(-Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, openAngle / 2, Math.PI * 2 - openAngle / 2);
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 220, 0, ${1 - progress * 0.9})`;
    ctx.fill();
    ctx.restore();
    return;
  }

  // Direction rotation
  let rotation = 0;
  if (pac.dir === "right") rotation = 0;
  if (pac.dir === "left")  rotation = Math.PI;
  if (pac.dir === "up")    rotation = -Math.PI / 2;
  if (pac.dir === "down")  rotation = Math.PI / 2;

  ctx.rotate(rotation);

  const mouth = pac.mouthAngle * Math.PI; // 0 = closed, 0.25*PI max
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, mouth, Math.PI * 2 - mouth);
  ctx.closePath();

  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  grad.addColorStop(0, "#FFE880");
  grad.addColorStop(0.6, "#FFD700");
  grad.addColorStop(1, "#FFA500");
  ctx.fillStyle = grad;
  ctx.shadowBlur = 8;
  ctx.shadowColor = "rgba(255, 200, 0, 0.6)";
  ctx.fill();
  ctx.shadowBlur = 0;

  // Eye
  ctx.beginPath();
  ctx.arc(r * 0.3, -r * 0.4, r * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = "#000";
  ctx.fill();

  ctx.restore();
}

function drawGhost(ctx: CanvasRenderingContext2D, g: Ghost, frameCount: number) {
  const { px, py } = g;
  const r = CELL * 0.45;
  const w = r * 2;
  const h = r * 2;

  ctx.save();
  ctx.translate(px, py);

  let bodyColor = g.color;
  let eyeWhite = "#fff";
  let eyePupil = "#000";

  if (g.mode === "frightened") {
    // Flash white when near end (last 2s)
    if (g.flashTimer > 0 && Math.floor(g.flashTimer / 8) % 2 === 0) {
      bodyColor = "#ffffff";
      eyeWhite = "#0000ff";
      eyePupil = "#ff0000";
    } else {
      bodyColor = "#2121de";
      eyeWhite = "#fff";
      eyePupil = "#ff0000";
    }
  } else if (g.mode === "eaten") {
    // Only draw eyes when eaten (ghost is invisible except eyes)
    // Draw eyes only
    const eyeOffsets = [-r * 0.35, r * 0.35];
    for (const ex of eyeOffsets) {
      ctx.beginPath();
      ctx.arc(ex, -r * 0.1, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + r * 0.1, -r * 0.1, r * 0.1, 0, Math.PI * 2);
      ctx.fillStyle = "#00f";
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Body (rounded top, wavy bottom)
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2); // bottom-left

  // Wavy bottom
  const waveCount = 3;
  const waveAmp = r * 0.25;
  for (let i = 0; i <= waveCount * 2; i++) {
    const wx = -w / 2 + (w / (waveCount * 2)) * i;
    const wy = h / 2 + (i % 2 === 0 ? waveAmp : -waveAmp);
    if (i === 0) ctx.lineTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }

  ctx.lineTo(w / 2, h / 2);
  ctx.lineTo(w / 2, -h * 0.1);
  // Rounded top arc
  ctx.arc(0, -h * 0.1, w / 2, 0, Math.PI, true);
  ctx.lineTo(-w / 2, h / 2);
  ctx.closePath();

  ctx.fillStyle = bodyColor;
  ctx.shadowBlur = 6;
  ctx.shadowColor = bodyColor;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Eyes
  if (g.mode !== "frightened") {
    const eyeOffsets = [-r * 0.35, r * 0.35];
    // Direction offset for pupils
    const pv = dirVec(g.dir === "none" ? "left" : g.dir);
    for (const ex of eyeOffsets) {
      ctx.beginPath();
      ctx.arc(ex, -r * 0.1, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = eyeWhite;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + pv.col * r * 0.1, -r * 0.1 + pv.row * r * 0.1, r * 0.1, 0, Math.PI * 2);
      ctx.fillStyle = eyePupil;
      ctx.fill();
    }
  } else {
    // Frightened face
    ctx.fillStyle = eyeWhite;
    // Eyes = two small dots
    ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.15, r * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc( r * 0.3, -r * 0.15, r * 0.1, 0, Math.PI * 2); ctx.fill();
    // Wavy mouth
    ctx.strokeStyle = eyeWhite;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, r * 0.2);
    for (let mx = -r * 0.4; mx <= r * 0.4; mx += r * 0.2) {
      ctx.lineTo(mx, r * 0.2 + (Math.sin((mx / (r * 0.4)) * Math.PI) * r * 0.1));
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawHUD(ctx: CanvasRenderingContext2D, score: number, lives: number, level: number) {
  // Score top-left
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.0)"; // transparent bg
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px 'Sora', monospace";
  ctx.textAlign = "left";
  ctx.shadowBlur = 0;
  ctx.fillText(`Score: ${score}`, 4, 12);
  ctx.fillText(`Lv ${level}`, 4, 24);

  // Lives as mini pac-man icons bottom-left
  const r = 6;
  for (let i = 0; i < lives; i++) {
    const lx = 10 + i * 18;
    const ly = CH - 10;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.arc(lx, ly, r, 0.25 * Math.PI, 1.75 * Math.PI);
    ctx.closePath();
    ctx.fillStyle = "#FFD700";
    ctx.fill();
  }

  ctx.restore();
}

// ─── Game tick logic ──────────────────────────────────────────────────────────

const PAC_SPEED = 2; // pixels per frame
const PAC_FRAMES_PER_CELL = CELL / PAC_SPEED; // 10 frames per cell

function tickPacman(s: GameState): { ateGhost: number | null; ateDot: boolean; atePellet: boolean } {
  const pac = s.pacman;
  if (!pac.alive || s.phase !== "playing") return { ateGhost: null, ateDot: false, atePellet: false };

  // Animate mouth
  if (pac.mouthOpen) {
    pac.mouthAngle += 0.04;
    if (pac.mouthAngle >= 0.25) { pac.mouthAngle = 0.25; pac.mouthOpen = false; }
  } else {
    pac.mouthAngle -= 0.04;
    if (pac.mouthAngle <= 0.02) { pac.mouthAngle = 0.02; pac.mouthOpen = true; }
  }

  // Try to turn to nextDir if different from current dir
  if (pac.nextDir !== pac.dir) {
    const nv = dirVec(pac.nextDir);
    const targetRow = pac.row + nv.row;
    const targetCol = ((pac.col + nv.col) % COLS + COLS) % COLS;
    if (isWalkable(s.maze, targetRow, targetCol)) {
      // Check if we are close enough to cell center to turn
      const centerPos = cellCenter(pac.row, pac.col);
      const dx = Math.abs(pac.px - centerPos.x);
      const dy = Math.abs(pac.py - centerPos.y);
      if (dx < PAC_SPEED + 1 && dy < PAC_SPEED + 1) {
        pac.px = centerPos.x;
        pac.py = centerPos.y;
        pac.dir = pac.nextDir;
      }
    }
  }

  // Move in current direction
  const v = dirVec(pac.dir);
  if (v.row !== 0 || v.col !== 0) {
    const targetRow = pac.row + v.row;
    const targetCol = ((pac.col + v.col) % COLS + COLS) % COLS;

    if (isWalkable(s.maze, targetRow, targetCol)) {
      pac.px += v.col * PAC_SPEED;
      pac.py += v.row * PAC_SPEED;

      // Tunnel wrap
      if (isTunnelRow(pac.row)) {
        if (pac.px < 0) pac.px = CW;
        if (pac.px > CW) pac.px = 0;
      }

      // Snap to grid when crossing cell center
      const newRow = Math.round((pac.py - CELL / 2) / CELL);
      const newCol = Math.round((pac.px - CELL / 2) / CELL);
      const clampedRow = Math.max(0, Math.min(ROWS - 1, newRow));
      const wrappedCol = ((newCol % COLS) + COLS) % COLS;

      if (clampedRow !== pac.row || wrappedCol !== pac.col) {
        pac.row = clampedRow;
        pac.col = wrappedCol;
        const c = cellCenter(pac.row, pac.col);
        // Only snap if we overshot slightly
        if (Math.abs(pac.px - c.x) <= PAC_SPEED * 2) pac.px = c.x;
        if (Math.abs(pac.py - c.y) <= PAC_SPEED * 2) pac.py = c.y;
      }
    } else {
      // Snap back to center of current cell to prevent wall bleeding
      const center = cellCenter(pac.row, pac.col);
      pac.px += (center.x - pac.px) * 0.5;
      pac.py += (center.y - pac.py) * 0.5;
    }
  }

  // Eat dot/pellet
  let ateDot = false;
  let atePellet = false;
  const cellVal = s.maze[pac.row]?.[pac.col];
  if (cellVal === 1) {
    s.maze[pac.row][pac.col] = 3;
    s.score += 10;
    s.dotsLeft--;
    ateDot = true;
  } else if (cellVal === 2) {
    s.maze[pac.row][pac.col] = 3;
    s.score += 50;
    s.dotsLeft--;
    atePellet = true;
    s.ghostChain = 0;
    // Frighten all ghosts
    for (const g of s.ghosts) {
      if (g.mode !== "eaten") {
        if (g.mode !== "frightened") g.prevMode = g.mode;
        g.mode = "frightened";
        g.frightenedTimer = s.frightDuration;
        g.flashTimer = 0;
        // Reverse direction on mode switch
        g.dir = oppositeDir(g.dir === "none" ? "left" : g.dir);
      }
    }
  }

  // Check ghost collisions
  let ateGhost: number | null = null;
  for (const g of s.ghosts) {
    const dx = Math.abs(pac.px - g.px);
    const dy = Math.abs(pac.py - g.py);
    if (dx < CELL * 0.7 && dy < CELL * 0.7) {
      if (g.mode === "frightened") {
        ateGhost = g.id;
      } else if (g.mode !== "eaten") {
        // Pac-Man dies
        pac.alive = false;
        pac.deathFrame = 1;
        return { ateGhost: null, ateDot, atePellet };
      }
    }
  }

  return { ateGhost, ateDot, atePellet };
}

function ghostSpeedFrames(s: GameState, g: Ghost): number {
  // Base: 1 cell per N frames
  let base = 12; // ~5 cells/sec at 60fps
  if (g.mode === "frightened") base = 18; // slower when frightened
  if (g.mode === "eaten") base = 6; // fast when returning
  base = Math.round(base / s.ghostSpeedMult);
  return Math.max(4, base);
}

function tickGhost(s: GameState, g: Ghost) {
  // Countdown release
  if (g.inHouse) {
    if (g.releaseTimer > 0) {
      g.releaseTimer--;
      return;
    }
    // Move toward exit
    const exitPos = cellCenter(8, 10);
    const dx = exitPos.x - g.px;
    const dy = exitPos.y - g.py;
    const spd = 1.5;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      g.px += Math.sign(dx) * Math.min(spd, Math.abs(dx));
      g.py += Math.sign(dy) * Math.min(spd, Math.abs(dy));
    } else {
      g.px = exitPos.x;
      g.py = exitPos.y;
      g.row = 8;
      g.col = 10;
      g.inHouse = false;
      g.dir = "left";
    }
    return;
  }

  // Frightened timer
  if (g.mode === "frightened") {
    g.frightenedTimer--;
    // Flash in last 2 seconds
    if (g.frightenedTimer <= 2 * 60) {
      g.flashTimer++;
    }
    if (g.frightenedTimer <= 0) {
      g.mode = g.prevMode;
      g.flashTimer = 0;
    }
  }

  // Eaten: check if returned to house
  if (g.mode === "eaten") {
    const home = cellCenter(9, 10);
    const dx = Math.abs(g.px - home.x);
    const dy = Math.abs(g.py - home.y);
    if (dx < 2 && dy < 2) {
      g.mode = g.prevMode === "frightened" ? "scatter" : g.prevMode;
      g.row = 9;
      g.col = 10;
      g.px = home.x;
      g.py = home.y;
      g.inHouse = true;
      g.releaseTimer = 60 * 3; // re-release after 3s
    }
  }

  // Speed: only move every N frames
  g.ghostScore = 200; // reset per ghost (set properly on eat)
  const speedFrames = ghostSpeedFrames(s, g);
  s.ghostMoveTimers[g.id]++;
  if (s.ghostMoveTimers[g.id] < speedFrames) return;
  s.ghostMoveTimers[g.id] = 0;

  // Pick direction at intersections (when at cell center)
  const center = cellCenter(g.row, g.col);
  const dx2 = Math.abs(g.px - center.x);
  const dy2 = Math.abs(g.py - center.y);
  const atCenter = dx2 < 2 && dy2 < 2;

  if (atCenter) {
    const blinky = s.ghosts[0];
    const target = getGhostTarget(g, s.pacman, blinky);
    const newDir = chooseGhostDir(g, s.maze, target, s.pacman);
    g.dir = newDir;
  }

  // Move
  const v = dirVec(g.dir === "none" ? "left" : g.dir);
  const newPx = g.px + v.col * CELL;
  const newPy = g.py + v.row * CELL;
  const newRow = Math.round((newPy - CELL / 2) / CELL);
  const newCol = Math.round((newPx - CELL / 2) / CELL);
  const wrappedCol = ((newCol % COLS) + COLS) % COLS;
  const clampedRow = Math.max(0, Math.min(ROWS - 1, newRow));

  if (isWalkable(s.maze, clampedRow, wrappedCol, true)) {
    g.row = clampedRow;
    g.col = wrappedCol;
    const nc = cellCenter(g.row, g.col);
    g.px = nc.x;
    g.py = nc.y;
  } else {
    // Stuck — pick new direction
    g.dir = chooseGhostDir(g, s.maze, getGhostTarget(g, s.pacman, s.ghosts[0]), s.pacman);
  }

  // Tunnel wrap for ghosts
  if (isTunnelRow(g.row)) {
    if (g.px < 0) { g.px = CW; g.col = COLS - 1; }
    if (g.px > CW) { g.px = 0; g.col = 0; }
  }
}

function tickModePhase(s: GameState) {
  if (s.ghosts.some(g => g.mode === "frightened")) return; // mode timer pauses during frightened
  s.modeTimer++;
  const threshold = MODE_CYCLE[Math.min(s.modePhase, MODE_CYCLE.length - 1)];
  if (s.modeTimer >= threshold) {
    s.modeTimer = 0;
    s.modePhase = Math.min(s.modePhase + 1, MODE_CYCLE.length - 1);
    const newMode: GhostMode = s.modePhase % 2 === 0 ? "scatter" : "chase";
    for (const g of s.ghosts) {
      if (g.mode !== "frightened" && g.mode !== "eaten") {
        const prevDir = g.dir;
        g.mode = newMode;
        // Reverse on mode switch
        g.dir = oppositeDir(prevDir === "none" ? "left" : prevDir);
      }
    }
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function PacManGame() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef<number | null>(null);
  const stateRef  = useRef<GameState | null>(null);
  const difficultyRef = useRef<Difficulty>("medium");

  const [uiScore,  setUiScore]  = useState(0);
  const [uiLives,  setUiLives]  = useState(3);
  const [uiLevel,  setUiLevel]  = useState(1);
  const [uiPhase,  setUiPhase]  = useState<Phase>("menu");
  const [uiBest,   setUiBest]   = useState(0);
  const [selectedDiff, setSelectedDiff] = useState<Difficulty>("medium");
  const [isMobileDev, setIsMobileDev] = useState(false);

  // Detect touch device
  useEffect(() => {
    setIsMobileDev("ontouchstart" in window || navigator.maxTouchPoints > 0);
    scoreService.getStats("pac-man").then(s => setUiBest(s.bestScore));
  }, []);

  // ── Stop loop helper ────────────────────────────────────────────────────────
  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // ── Draw ─────────────────────────────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const s = stateRef.current;
    if (!canvas || !ctx || !s) return;

    ctx.clearRect(0, 0, CW, CH);

    // Background
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, CW, CH);

    drawMaze(ctx, s.maze, s.pelletPulse);

    // Draw ghosts (behind pac-man)
    for (const g of s.ghosts) {
      if (!g.inHouse || g.mode === "frightened") {
        drawGhost(ctx, g, s.frameCount);
      }
    }
    // Draw ghosts in house too (for visibility)
    for (const g of s.ghosts) {
      if (g.inHouse) {
        drawGhost(ctx, g, s.frameCount);
      }
    }

    drawPacMan(ctx, s.pacman);
    drawHUD(ctx, s.score, s.lives, s.level);
  }, []);

  // ── Tick ─────────────────────────────────────────────────────────────────────
  const tick = useCallback(() => {
    const s = stateRef.current;
    if (!s || s.phase !== "playing") return;

    s.frameCount++;
    s.pelletPulse += 0.12;
    if (s.pelletPulse > Math.PI * 2) s.pelletPulse -= Math.PI * 2;

    tickModePhase(s);
    for (const g of s.ghosts) tickGhost(s, g);

    // Pac-Man death animation
    if (!s.pacman.alive && s.pacman.deathFrame > 0) {
      s.pacman.deathFrame++;
      if (s.pacman.deathFrame > 30) {
        s.pacman.deathFrame = 0;
        s.lives--;
        if (s.lives <= 0) {
          s.phase = "gameOver";
          scoreService.saveScore("pac-man", s.score, { extra: { level: s.level, difficulty: s.difficulty } });
        } else {
          // Respawn
          const np = makePacman();
          s.pacman = { ...np, dir: "left", nextDir: "left" };
          // Reset ghosts
          s.ghosts = makeGhosts();
          s.ghostMoveTimers = [0, 0, 0, 0];
        }
      }
      return;
    }

    const result = tickPacman(s);

    if (result.ateGhost !== null) {
      const g = s.ghosts[result.ateGhost];
      if (g && g.mode === "frightened") {
        const chainScores = [200, 400, 800, 1600];
        const bonus = chainScores[Math.min(s.ghostChain, 3)];
        s.score += bonus;
        s.ghostChain = Math.min(s.ghostChain + 1, 3);
        g.mode = "eaten";
        g.prevMode = "scatter";
        g.frightenedTimer = 0;
      }
    }

    // Level complete
    if (s.dotsLeft <= 0 && !s.levelComplete) {
      s.levelComplete = true;
      s.score += 500 * s.level;
      s.phase = "levelComplete";
      scoreService.saveScore("pac-man", s.score, { extra: { level: s.level, difficulty: s.difficulty } });
    }
  }, []);

  // ── Loop ─────────────────────────────────────────────────────────────────────
  const loop = useCallback(() => {
    const s = stateRef.current;
    if (!s) return;

    if (s.phase === "playing") {
      tick();
    }
    draw();

    // Sync React UI
    setUiScore(s.score);
    setUiLives(s.lives);
    setUiLevel(s.level);

    if (s.phase !== "playing" && s.phase !== "paused") {
      setUiPhase(s.phase);
      stopLoop();
      return;
    }
    setUiPhase(s.phase);
    rafRef.current = requestAnimationFrame(loop);
  }, [tick, draw, stopLoop]);

  // ── Start / reset game ────────────────────────────────────────────────────────
  const startGame = useCallback((diff: Difficulty) => {
    stopLoop();
    difficultyRef.current = diff;
    const s = buildInitialState(diff, 1);
    stateRef.current = s;
    setUiScore(0);
    setUiLives(3);
    setUiLevel(1);
    setUiPhase("playing");
    rafRef.current = requestAnimationFrame(loop);
  }, [loop, stopLoop]);

  const resetGame = useCallback(() => {
    startGame(difficultyRef.current);
  }, [startGame]);

  const nextLevel = useCallback(() => {
    const s = stateRef.current;
    if (!s) return;
    stopLoop();
    const newLevel = s.level + 1;
    const ns = buildInitialState(s.difficulty, newLevel);
    ns.score = s.score;
    ns.lives = s.lives;
    stateRef.current = ns;
    setUiScore(ns.score);
    setUiLives(ns.lives);
    setUiLevel(newLevel);
    setUiPhase("playing");
    rafRef.current = requestAnimationFrame(loop);
  }, [loop, stopLoop]);

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    if (!s) return;
    if (s.phase === "playing") {
      s.phase = "paused";
      setUiPhase("paused");
      stopLoop();
    } else if (s.phase === "paused") {
      s.phase = "playing";
      setUiPhase("playing");
      rafRef.current = requestAnimationFrame(loop);
    }
  }, [loop, stopLoop]);

  // ── Keyboard input ────────────────────────────────────────────────────────────
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (!s) return;

      if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        if (s.phase === "playing" || s.phase === "paused") togglePause();
        return;
      }

      if (s.phase !== "playing") return;

      const dirMap: Record<string, Direction> = {
        ArrowLeft: "left", ArrowRight: "right",
        ArrowUp:   "up",   ArrowDown:  "down",
        a: "left", d: "right", w: "up", s: "down",
        A: "left", D: "right", W: "up", S: "down",
      };
      const d = dirMap[e.key];
      if (d) {
        e.preventDefault();
        s.pacman.nextDir = d;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [togglePause]);

  // ── Touch/Swipe input ─────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let touchStartX = 0;
    let touchStartY = 0;

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    };

    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      const s = stateRef.current;
      if (!s || s.phase !== "playing") return;

      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx < 10 && absDy < 10) return; // tap, not swipe

      if (absDx > absDy) {
        s.pacman.nextDir = dx > 0 ? "right" : "left";
      } else {
        s.pacman.nextDir = dy > 0 ? "down" : "up";
      }
    };

    canvas.addEventListener("touchstart", onTouchStart, { passive: false });
    canvas.addEventListener("touchend", onTouchEnd, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", onTouchStart);
      canvas.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  // ── Mobile direction button handler ──────────────────────────────────────────
  const handleDirButton = useCallback((d: Direction) => {
    const s = stateRef.current;
    if (s && s.phase === "playing") s.pacman.nextDir = d;
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <GameWrapper
      gameSlug="pac-man"
      title="Pac-Man"
      score={uiScore}
      lives={uiLives}
      maxLives={3}
      isPaused={uiPhase === "paused"}
      onPauseToggle={uiPhase === "playing" || uiPhase === "paused" ? togglePause : undefined}
      onRestart={resetGame}
      mobileHintText="Swipe to move"
    >
      <div className="relative flex flex-col items-center justify-center w-full h-full">
        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          style={{
            maxWidth: "100%",
            maxHeight: "calc(100dvh - 56px - 8px)",
            borderRadius: 12,
            touchAction: "none",
            display: "block",
            boxShadow: "0 0 0 2px rgba(68,68,255,0.4), 0 8px 40px rgba(0,0,0,0.8)",
          }}
        />

        {/* Mobile direction buttons */}
        <AnimatePresence>
          {uiPhase === "playing" && isMobileDev && (
            <motion.div
              className="flex flex-col items-center gap-1 mt-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <button
                onPointerDown={(e) => { e.preventDefault(); handleDirButton("up"); }}
                className="w-12 h-12 flex items-center justify-center rounded-xl text-white text-xl font-bold select-none"
                style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}
              >↑</button>
              <div className="flex gap-1">
                <button
                  onPointerDown={(e) => { e.preventDefault(); handleDirButton("left"); }}
                  className="w-12 h-12 flex items-center justify-center rounded-xl text-white text-xl font-bold select-none"
                  style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}
                >←</button>
                <button
                  onPointerDown={(e) => { e.preventDefault(); handleDirButton("down"); }}
                  className="w-12 h-12 flex items-center justify-center rounded-xl text-white text-xl font-bold select-none"
                  style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}
                >↓</button>
                <button
                  onPointerDown={(e) => { e.preventDefault(); handleDirButton("right"); }}
                  className="w-12 h-12 flex items-center justify-center rounded-xl text-white text-xl font-bold select-none"
                  style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}
                >→</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Menu overlay ── */}
        <AnimatePresence>
          {uiPhase === "menu" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ background: "rgba(0,0,0,0.85)" }}
            >
              <motion.div
                className="text-6xl"
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ repeat: Infinity, duration: 1.5 }}
              >
                🟡
              </motion.div>
              <h1 className="font-heading text-3xl font-bold text-yellow-400">Pac-Man</h1>
              <p className="text-white/50 text-sm text-center max-w-xs">
                Eat all dots, avoid ghosts. Power pellets let you eat ghosts!
              </p>

              {uiBest > 0 && (
                <p className="text-yellow-300 text-sm">Best: {uiBest.toLocaleString()}</p>
              )}

              {/* Difficulty selector */}
              <div className="flex flex-col items-center gap-2 w-full max-w-xs">
                <p className="text-white/60 text-xs uppercase tracking-widest">Difficulty</p>
                <div className="flex gap-2 w-full">
                  {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => setSelectedDiff(d)}
                      className="flex-1 py-2.5 rounded-xl text-sm font-heading font-semibold capitalize transition-all"
                      style={{
                        background: selectedDiff === d ? (d === "easy" ? "#22c55e" : d === "medium" ? "#3b82f6" : "#ef4444") : "rgba(255,255,255,0.08)",
                        border: selectedDiff === d ? "none" : "1px solid rgba(255,255,255,0.15)",
                        color: selectedDiff === d ? "#fff" : "rgba(255,255,255,0.5)",
                        transform: selectedDiff === d ? "scale(1.05)" : "scale(1)",
                      }}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => startGame(selectedDiff)}
                className="px-10 py-3 rounded-2xl font-heading font-bold text-lg text-white transition-all hover:scale-105 active:scale-95"
                style={{ background: "linear-gradient(135deg, #FFD700, #FFA500)", color: "#000", boxShadow: "0 4px 20px rgba(255,165,0,0.5)" }}
              >
                Start Game
              </button>

              <p className="text-white/30 text-xs text-center">
                Arrow Keys / WASD to move · P to pause · Swipe on mobile
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Level Complete overlay ── */}
        <AnimatePresence>
          {uiPhase === "levelComplete" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              style={{ background: "rgba(0,0,0,0.88)" }}
            >
              <motion.div
                className="text-6xl"
                animate={{ rotate: [0, 10, -10, 0] }}
                transition={{ repeat: Infinity, duration: 1 }}
              >
                ⭐
              </motion.div>
              <h2 className="font-heading text-2xl font-bold text-yellow-400">Level Complete!</h2>
              <p className="text-white/70 text-sm">Score: <span className="text-yellow-300 font-bold">{uiScore.toLocaleString()}</span></p>
              <p className="text-white/50 text-xs">+{500 * uiLevel} bonus points</p>
              <button
                onClick={nextLevel}
                className="mt-2 px-8 py-3 rounded-2xl font-heading font-bold text-white transition-all hover:scale-105"
                style={{ background: "linear-gradient(135deg, #4444ff, #8888ff)" }}
              >
                Next Level →
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game Over overlay ── */}
        <AnimatePresence>
          {uiPhase === "gameOver" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              style={{ background: "rgba(0,0,0,0.9)" }}
            >
              <div className="text-5xl">💀</div>
              <h2 className="font-heading text-2xl font-bold text-red-400">Game Over</h2>
              <div className="text-center">
                <p className="text-white text-xl font-heading font-bold">{uiScore.toLocaleString()}</p>
                <p className="text-white/40 text-sm">pts</p>
                {uiBest > 0 && (
                  <p className="text-yellow-300 text-sm mt-1">Best: {uiBest.toLocaleString()}</p>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={resetGame}
                  className="px-6 py-2.5 rounded-xl font-heading font-semibold text-white transition-all hover:scale-105"
                  style={{ background: "linear-gradient(135deg, #FFD700, #FFA500)", color: "#000" }}
                >
                  Play Again
                </button>
                <button
                  onClick={() => { stopLoop(); setUiPhase("menu"); }}
                  className="px-6 py-2.5 rounded-xl font-heading font-semibold transition-all hover:scale-105"
                  style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff" }}
                >
                  Menu
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Paused overlay ── */}
        <AnimatePresence>
          {uiPhase === "paused" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ background: "rgba(0,0,0,0.7)" }}
            >
              <div className="text-4xl">⏸</div>
              <h2 className="font-heading text-xl font-bold text-white">Paused</h2>
              <button
                onClick={togglePause}
                className="px-8 py-3 rounded-2xl font-heading font-bold text-white transition-all hover:scale-105"
                style={{ background: "linear-gradient(135deg, #4444ff, #8888ff)" }}
              >
                Resume
              </button>
              <button
                onClick={resetGame}
                className="px-6 py-2 rounded-xl text-sm text-white/60 hover:text-white transition-colors"
              >
                Restart
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
