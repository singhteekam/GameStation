"use client";
import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─── Constants ────────────────────────────────────────────────────────────────

const CW = 360;
const CH = 580;

const PLAYER_W = 30;
const PLAYER_H = 30;
const PLAT_H = 10;

// ─── Types ────────────────────────────────────────────────────────────────────

type Difficulty = "easy" | "medium" | "hard";
type Phase = "menu" | "playing" | "gameOver";

interface DifficultyConfig {
  gravity: number;
  jumpVel: number;
  platMinGap: number;
  platMaxGap: number;
  normalWeight: number;
  movingWeight: number;
  breakableWeight: number;
  springWeight: number;
  enemyScoreThreshold: number;
}

const DIFF_CONFIG: Record<Difficulty, DifficultyConfig> = {
  easy: {
    gravity: 0.25,
    jumpVel: -13,
    platMinGap: 60,
    platMaxGap: 90,
    normalWeight: 70,
    movingWeight: 15,
    breakableWeight: 10,
    springWeight: 5,
    enemyScoreThreshold: 300,
  },
  medium: {
    gravity: 0.3,
    jumpVel: -12,
    platMinGap: 70,
    platMaxGap: 110,
    normalWeight: 55,
    movingWeight: 20,
    breakableWeight: 18,
    springWeight: 7,
    enemyScoreThreshold: 200,
  },
  hard: {
    gravity: 0.35,
    jumpVel: -11,
    platMinGap: 85,
    platMaxGap: 130,
    normalWeight: 40,
    movingWeight: 28,
    breakableWeight: 25,
    springWeight: 7,
    enemyScoreThreshold: 100,
  },
};

interface Platform {
  id: number;
  x: number;
  y: number;         // world y (grows upward → lower number = higher in world)
  w: number;
  type: "normal" | "moving" | "breakable" | "spring";
  // moving
  moveDir: number;
  moveOriginX: number;
  moveRange: number;
  moveSpeed: number;
  // breakable
  broken: boolean;
  breakProgress: number; // 0..1
  // spring
  springComp: number;   // spring compression 0..1
}

interface Enemy {
  id: number;
  x: number;
  y: number;         // world y
  dir: number;
  speed: number;
  color: string;
  dead: boolean;
  deadVy: number;
}

interface Star {
  x: number;
  y: number;         // screen y (fixed)
  r: number;
  phase: number;
  speed: number;
}

interface GameState {
  player: {
    x: number;
    y: number;        // world y of player center
    vx: number;
    vy: number;
    facingRight: boolean;
    jumping: boolean;
  };
  camera: {
    y: number;        // world y shown at the bottom of the screen
  };
  platforms: Platform[];
  enemies: Enemy[];
  maxHeight: number;  // maximum upward travel in px
  score: number;
  nextPlatId: number;
  nextEnemyId: number;
  highestPlatY: number; // lowest world-y generated so far (highest visually)
  redFlash: number;     // 0..1 for game over flash
  stars: Star[];
  tick: number;
  difficulty: Difficulty;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function randBetween(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function pickPlatType(cfg: DifficultyConfig): Platform["type"] {
  const total = cfg.normalWeight + cfg.movingWeight + cfg.breakableWeight + cfg.springWeight;
  let r = Math.random() * total;
  if ((r -= cfg.normalWeight) <= 0) return "normal";
  if ((r -= cfg.movingWeight) <= 0) return "moving";
  if ((r -= cfg.breakableWeight) <= 0) return "breakable";
  return "spring";
}

function makePlatform(id: number, x: number, y: number, w: number, type: Platform["type"]): Platform {
  return {
    id, x, y, w, type,
    moveDir: Math.random() < 0.5 ? 1 : -1,
    moveOriginX: x,
    moveRange: 80,
    moveSpeed: 1.5,
    broken: false,
    breakProgress: 0,
    springComp: 0,
  };
}

function generateStars(): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < 60; i++) {
    stars.push({
      x: Math.random() * CW,
      y: Math.random() * CH,
      r: randBetween(0.5, 2.2),
      phase: Math.random() * Math.PI * 2,
      speed: randBetween(0.02, 0.06),
    });
  }
  return stars;
}

function buildInitialState(difficulty: Difficulty): GameState {
  const cfg = DIFF_CONFIG[difficulty];

  // Generate initial platforms
  const platforms: Platform[] = [];
  let pid = 0;

  // Starting platform right below player
  const startPlatY = CH * 0.8;
  platforms.push(makePlatform(pid++, CW / 2 - 40, startPlatY, 80, "normal"));

  let highestY = startPlatY;

  for (let i = 1; i < 20; i++) {
    const gap = randBetween(cfg.platMinGap, cfg.platMaxGap);
    const y = highestY - gap;
    const w = randBetween(60, 80);
    const x = randBetween(10, CW - w - 10);
    // First few platforms are always normal for a fair start
    const type = i < 4 ? "normal" : pickPlatType(cfg);
    platforms.push(makePlatform(pid++, x, y, w, type));
    highestY = y;
  }

  return {
    player: {
      x: CW / 2,
      y: startPlatY - PLAYER_H / 2,
      vx: 0,
      vy: cfg.jumpVel,
      facingRight: true,
      jumping: false,
    },
    camera: {
      y: CH,
    },
    platforms,
    enemies: [],
    maxHeight: 0,
    score: 0,
    nextPlatId: pid,
    nextEnemyId: 0,
    highestPlatY: highestY,
    redFlash: 0,
    stars: generateStars(),
    tick: 0,
    difficulty,
  };
}

// ─── Drawing ──────────────────────────────────────────────────────────────────

function worldToScreen(worldY: number, cameraY: number): number {
  // cameraY = world y at the bottom of the screen
  return CH - (cameraY - worldY);
}

function drawBackground(ctx: CanvasRenderingContext2D, stars: Star[], tick: number) {
  const bg = ctx.createLinearGradient(0, 0, 0, CH);
  bg.addColorStop(0, "#0a0a1a");
  bg.addColorStop(1, "#1a0a2e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CW, CH);

  // Stars
  for (const s of stars) {
    const alpha = 0.4 + 0.4 * Math.sin(s.phase + tick * s.speed);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlatform(ctx: CanvasRenderingContext2D, p: Platform, screenY: number) {
  if (screenY < -PLAT_H - 20 || screenY > CH + 20) return;

  ctx.save();

  if (p.type === "normal") {
    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x + 2, screenY + 2, p.w, PLAT_H, 5);
    else ctx.rect(p.x + 2, screenY + 2, p.w, PLAT_H);
    ctx.fill();

    // Body
    const grad = ctx.createLinearGradient(p.x, screenY, p.x, screenY + PLAT_H);
    grad.addColorStop(0, "#66BB6A");
    grad.addColorStop(1, "#388E3C");
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x, screenY, p.w, PLAT_H, 5);
    else ctx.rect(p.x, screenY, p.w, PLAT_H);
    ctx.fill();

    // Shine
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x + 4, screenY + 1, p.w - 8, 3, 2);
    else ctx.rect(p.x + 4, screenY + 1, p.w - 8, 3);
    ctx.fill();

  } else if (p.type === "moving") {
    // Glow
    ctx.shadowColor = "#2196F3";
    ctx.shadowBlur = 8;

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x + 2, screenY + 2, p.w, PLAT_H, 5);
    else ctx.rect(p.x + 2, screenY + 2, p.w, PLAT_H);
    ctx.fill();

    const grad = ctx.createLinearGradient(p.x, screenY, p.x, screenY + PLAT_H);
    grad.addColorStop(0, "#64B5F6");
    grad.addColorStop(1, "#1565C0");
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x, screenY, p.w, PLAT_H, 5);
    else ctx.rect(p.x, screenY, p.w, PLAT_H);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Shine
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x + 4, screenY + 1, p.w - 8, 3, 2);
    else ctx.rect(p.x + 4, screenY + 1, p.w - 8, 3);
    ctx.fill();

  } else if (p.type === "breakable") {
    if (p.broken) {
      // Draw two falling pieces
      const bp = p.breakProgress;
      const fallDist = bp * 40;
      const spread = bp * 20;
      ctx.globalAlpha = Math.max(0, 1 - bp * 1.5);

      ctx.fillStyle = "#6D4C41";
      // Left piece
      ctx.save();
      ctx.translate(-spread, fallDist);
      ctx.rotate(-bp * 0.4);
      ctx.beginPath();
      ctx.rect(p.x, screenY, p.w / 2 - 1, PLAT_H);
      ctx.fill();
      ctx.restore();
      // Right piece
      ctx.save();
      ctx.translate(spread, fallDist);
      ctx.rotate(bp * 0.4);
      ctx.beginPath();
      ctx.rect(p.x + p.w / 2 + 1, screenY, p.w / 2 - 1, PLAT_H);
      ctx.fill();
      ctx.restore();

      ctx.globalAlpha = 1;
    } else {
      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(p.x + 2, screenY + 2, p.w, PLAT_H, 4);
      else ctx.rect(p.x + 2, screenY + 2, p.w, PLAT_H);
      ctx.fill();

      const grad = ctx.createLinearGradient(p.x, screenY, p.x, screenY + PLAT_H);
      grad.addColorStop(0, "#A1887F");
      grad.addColorStop(1, "#4E342E");
      ctx.fillStyle = grad;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(p.x, screenY, p.w, PLAT_H, 4);
      else ctx.rect(p.x, screenY, p.w, PLAT_H);
      ctx.fill();

      // Crack lines
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const cx = p.x + p.w / 2;
      ctx.moveTo(cx, screenY);
      ctx.lineTo(cx - 3, screenY + PLAT_H / 2);
      ctx.lineTo(cx + 2, screenY + PLAT_H);
      ctx.stroke();
    }

  } else if (p.type === "spring") {
    // Base platform
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x + 2, screenY + 2, p.w, PLAT_H, 4);
    else ctx.rect(p.x + 2, screenY + 2, p.w, PLAT_H);
    ctx.fill();

    const grad = ctx.createLinearGradient(p.x, screenY, p.x, screenY + PLAT_H);
    grad.addColorStop(0, "#BDBDBD");
    grad.addColorStop(1, "#757575");
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.x, screenY, p.w, PLAT_H, 4);
    else ctx.rect(p.x, screenY, p.w, PLAT_H);
    ctx.fill();

    // Spring coil (zigzag) in the center
    const springH = 12 - p.springComp * 6;
    const springX = p.x + p.w / 2;
    const springTop = screenY - springH;
    const coilW = 10;
    const coilSegs = 4;

    ctx.strokeStyle = "#F44336";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(springX, screenY);
    for (let i = 0; i <= coilSegs; i++) {
      const t = i / coilSegs;
      const cy = screenY - t * springH;
      const cx = springX + (i % 2 === 0 ? -coilW / 2 : coilW / 2);
      ctx.lineTo(cx, cy);
    }
    ctx.lineTo(springX, springTop);
    ctx.stroke();

    // Spring top cap
    ctx.fillStyle = "#EF5350";
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(springX - 6, springTop - 4, 12, 4, 2) : ctx.rect(springX - 6, springTop - 4, 12, 4);
    ctx.fill();
  }

  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  facingRight: boolean,
) {
  ctx.save();
  ctx.translate(screenX, screenY);
  if (!facingRight) ctx.scale(-1, 1);

  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(0, PLAYER_H / 2 + 4, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body (torso) — rectangle
  const bodyGrad = ctx.createLinearGradient(-7, -4, 7, 10);
  bodyGrad.addColorStop(0, "#A5D6A7");
  bodyGrad.addColorStop(1, "#2E7D32");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-7, -4, 14, 14, 3);
  else ctx.rect(-7, -4, 14, 14);
  ctx.fill();

  // Head (circle)
  const headGrad = ctx.createRadialGradient(-2, -16, 1, 0, -12, 11);
  headGrad.addColorStop(0, "#C8E6C9");
  headGrad.addColorStop(1, "#388E3C");
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(0, -12, 11, 0, Math.PI * 2);
  ctx.fill();

  // Eyes — white
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.ellipse(4, -14, 4, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pupil
  ctx.fillStyle = "#1a1a2e";
  ctx.beginPath();
  ctx.arc(5.5, -14, 2, 0, Math.PI * 2);
  ctx.fill();

  // Gleam
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(6, -15, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Mouth (smile)
  ctx.strokeStyle = "#1B5E20";
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(2, -10, 3, 0.2, Math.PI - 0.2);
  ctx.stroke();

  // Feet
  ctx.fillStyle = "#1B5E20";
  ctx.beginPath();
  ctx.ellipse(-4, 10, 5, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(4, 10, 5, 3, 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, screenY: number) {
  if (e.dead) return;
  ctx.save();
  ctx.translate(e.x + 15, screenY + 15);

  // Blob body
  const blobGrad = ctx.createRadialGradient(-3, -5, 1, 0, 0, 16);
  blobGrad.addColorStop(0, e.color === "purple" ? "#CE93D8" : "#A5D6A7");
  blobGrad.addColorStop(1, e.color === "purple" ? "#6A1B9A" : "#1B5E20");
  ctx.fillStyle = blobGrad;
  ctx.beginPath();
  // Blob shape using bezier curves
  ctx.moveTo(0, -14);
  ctx.bezierCurveTo(10, -16, 18, -6, 15, 4);
  ctx.bezierCurveTo(18, 12, 10, 15, 0, 14);
  ctx.bezierCurveTo(-10, 15, -18, 12, -15, 4);
  ctx.bezierCurveTo(-18, -6, -10, -16, 0, -14);
  ctx.fill();

  // Eyes
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.ellipse(-5, -4, 5, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(5, -4, 5, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pupils
  ctx.fillStyle = "#1a1a2e";
  ctx.beginPath();
  ctx.arc(-4, -4, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(6, -4, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Angry brow
  ctx.strokeStyle = e.color === "purple" ? "#6A1B9A" : "#1B5E20";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-9, -10);
  ctx.lineTo(-2, -7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(9, -10);
  ctx.lineTo(2, -7);
  ctx.stroke();

  ctx.restore();
}

function drawScoreHUD(ctx: CanvasRenderingContext2D, score: number, best: number) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 16px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.fillText(`Score: ${score}`, CW / 2 + 1, 31);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(`Score: ${score}`, CW / 2, 30);

  ctx.font = "12px 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(255,215,0,0.8)";
  ctx.fillText(`Best: ${best}`, CW / 2, 48);
  ctx.restore();
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function DoodleJumpGame() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const stateRef = useRef<GameState>(buildInitialState("medium"));

  const [phase, setPhase] = useState<Phase>("menu");
  const [uiScore, setUiScore] = useState(0);
  const [uiBest, setUiBest] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");

  // Keys & touch
  const keysRef = useRef<Set<string>>(new Set());
  const touchRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });

  // Load best score
  useEffect(() => {
    scoreService.getStats("doodle-jump").then((s) => setUiBest(s.bestScore));
  }, []);

  // ── Update (game logic) ──────────────────────────────────────────────────────

  const update = useCallback(() => {
    const s = stateRef.current;
    const cfg = DIFF_CONFIG[s.difficulty];
    s.tick++;

    // ── Player horizontal movement ──
    const leftPressed =
      keysRef.current.has("ArrowLeft") ||
      keysRef.current.has("a") ||
      keysRef.current.has("A") ||
      touchRef.current.left;
    const rightPressed =
      keysRef.current.has("ArrowRight") ||
      keysRef.current.has("d") ||
      keysRef.current.has("D") ||
      touchRef.current.right;

    if (leftPressed) {
      s.player.vx -= 0.5;
      s.player.facingRight = false;
    }
    if (rightPressed) {
      s.player.vx += 0.5;
      s.player.facingRight = true;
    }
    s.player.vx = Math.max(-5, Math.min(5, s.player.vx));
    if (!leftPressed && !rightPressed) {
      s.player.vx *= 0.85;
    }

    // ── Gravity ──
    s.player.vy += cfg.gravity;

    // ── Position update ──
    s.player.x += s.player.vx;
    s.player.y += s.player.vy;

    // ── Screen wrap ──
    if (s.player.x < -PLAYER_W / 2) s.player.x = CW + PLAYER_W / 2;
    if (s.player.x > CW + PLAYER_W / 2) s.player.x = -PLAYER_W / 2;

    // ── Camera ratchet ──
    // Keep player in lower 40% when moving up
    const targetCameraY = s.player.y + CH * 0.4;
    if (targetCameraY > s.camera.y) {
      // Don't scroll down
    } else {
      s.camera.y = targetCameraY;
    }

    // ── Track max height ──
    const currentHeight = -(s.player.y - CH * 0.8);
    if (currentHeight > s.maxHeight) {
      s.maxHeight = currentHeight;
    }
    s.score = Math.floor(s.maxHeight / 10);

    // ── Platform collision ──
    if (s.player.vy > 0) {
      // Falling — check for platform landing
      const playerBottom = s.player.y + PLAYER_H / 2;
      const playerTop = s.player.y - PLAYER_H / 2;
      const playerLeft = s.player.x - PLAYER_W / 2;
      const playerRight = s.player.x + PLAYER_W / 2;

      for (const p of s.platforms) {
        if (p.broken && p.breakProgress >= 1) continue;
        if (p.broken) continue;

        const prevBottom = playerBottom - s.player.vy;

        // Check horizontal overlap
        if (playerRight < p.x || playerLeft > p.x + p.w) continue;

        // Check vertical: player bottom crossed platform top
        const platTop = p.y;
        if (prevBottom <= platTop && playerBottom >= platTop && playerTop < platTop + PLAT_H) {
          if (p.type === "breakable") {
            // Break the platform
            p.broken = true;
            p.breakProgress = 0;
            // Allow one more bounce — actually: doesn't launch, just falls through
            // (common Doodle Jump behavior: breakable breaks immediately on touch)
          } else if (p.type === "spring") {
            // Double jump velocity
            s.player.vy = cfg.jumpVel * 2;
            s.player.y = platTop - PLAYER_H / 2;
            p.springComp = 1;
          } else {
            // Normal / moving: jump
            s.player.vy = cfg.jumpVel;
            s.player.y = platTop - PLAYER_H / 2;
          }
        }
      }
    }

    // ── Update platforms ──
    for (const p of s.platforms) {
      // Moving platform
      if (p.type === "moving" && !p.broken) {
        p.x += p.moveDir * p.moveSpeed;
        if (p.x < p.moveOriginX - p.moveRange / 2 || p.x > p.moveOriginX + p.moveRange / 2) {
          p.moveDir *= -1;
        }
        // Clamp to canvas
        p.x = Math.max(0, Math.min(CW - p.w, p.x));
      }
      // Breakable: animate break
      if (p.type === "breakable" && p.broken) {
        p.breakProgress = Math.min(1, p.breakProgress + 0.04);
      }
      // Spring: release compression
      if (p.type === "spring") {
        p.springComp = Math.max(0, p.springComp - 0.1);
      }
    }

    // ── Generate new platforms as camera moves up ──
    while (s.highestPlatY > s.camera.y - CH) {
      const gap = randBetween(cfg.platMinGap, cfg.platMaxGap);
      const newY = s.highestPlatY - gap;
      const w = randBetween(60, 80);
      const x = randBetween(10, CW - w - 10);
      const type = pickPlatType(cfg);
      s.platforms.push(makePlatform(s.nextPlatId++, x, newY, w, type));
      s.highestPlatY = newY;
    }

    // Remove platforms that are too far below camera
    s.platforms = s.platforms.filter(
      (p) => p.y < s.camera.y + CH * 0.5
    );

    // ── Enemies ──
    const enemyThreshold = cfg.enemyScoreThreshold;
    if (s.score > enemyThreshold) {
      // Spawn enemies occasionally
      const spawnChance = 0.003 + (s.score - enemyThreshold) * 0.000005;
      if (Math.random() < spawnChance && s.enemies.filter((e) => !e.dead).length < 5) {
        const enemyY = s.camera.y - CH * 0.9 - Math.random() * CH * 0.3;
        s.enemies.push({
          id: s.nextEnemyId++,
          x: Math.random() * (CW - 30),
          y: enemyY,
          dir: Math.random() < 0.5 ? 1 : -1,
          speed: randBetween(0.8, 1.8),
          color: Math.random() < 0.5 ? "green" : "purple",
          dead: false,
          deadVy: 0,
        });
      }
    }

    // Update enemies
    for (const e of s.enemies) {
      if (e.dead) {
        e.deadVy += 0.4;
        e.y += e.deadVy;
        continue;
      }
      e.x += e.dir * e.speed;
      if (e.x < 0 || e.x > CW - 30) {
        e.dir *= -1;
        e.x = Math.max(0, Math.min(CW - 30, e.x));
      }

      // Check collision with player
      const ex = e.x + 15;
      const ey = e.y + 15;
      const px = s.player.x;
      const py = s.player.y;
      const dist = Math.hypot(ex - px, ey - py);

      if (dist < 22) {
        // Player is above enemy center and falling → kill enemy
        if (s.player.vy > 0 && py < ey) {
          e.dead = true;
          e.deadVy = -5;
          s.player.vy = DIFF_CONFIG[s.difficulty].jumpVel;
          s.maxHeight += 500; // +50 score bonus (maxHeight/10)
        } else {
          // Touched from side or below → game over
          return "gameOver";
        }
      }
    }

    // Remove enemies far below camera
    s.enemies = s.enemies.filter((e) => e.y < s.camera.y + CH);

    // ── Game Over: player fell below screen ──
    const playerScreenY = worldToScreen(s.player.y, s.camera.y);
    if (playerScreenY > CH + 60) {
      return "gameOver";
    }

    return "playing";
  }, []);

  // ── Draw (render) ─────────────────────────────────────────────────────────────

  const draw = useCallback((best: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const s = stateRef.current;

    ctx.clearRect(0, 0, CW, CH);
    drawBackground(ctx, s.stars, s.tick);

    // Platforms
    for (const p of s.platforms) {
      const screenY = worldToScreen(p.y, s.camera.y);
      drawPlatform(ctx, p, screenY);
    }

    // Enemies
    for (const e of s.enemies) {
      const screenY = worldToScreen(e.y, s.camera.y);
      drawEnemy(ctx, e, screenY);
    }

    // Player
    const playerScreenX = s.player.x;
    const playerScreenY = worldToScreen(s.player.y, s.camera.y);
    drawPlayer(ctx, playerScreenX, playerScreenY, s.player.facingRight);

    // HUD
    drawScoreHUD(ctx, s.score, best);

    // Red flash on game over
    if (s.redFlash > 0) {
      ctx.fillStyle = `rgba(220,50,50,${s.redFlash * 0.5})`;
      ctx.fillRect(0, 0, CW, CH);
    }
  }, []);

  // ── Game Loop ─────────────────────────────────────────────────────────────────

  const stopLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const startLoop = useCallback(() => {
    // We need best score from state; use a ref trick via closure-captured setter
    let localBest = 0;
    scoreService.getStats("doodle-jump").then((s) => {
      localBest = s.bestScore;
    });

    const loop = () => {
      const result = update();
      draw(localBest);

      const score = Math.floor(stateRef.current.maxHeight / 10);
      setUiScore(score);

      if (result === "gameOver") {
        // Flash
        stateRef.current.redFlash = 1;
        draw(localBest);

        // Save score
        const finalScore = score;
        scoreService.saveScore("doodle-jump", finalScore).then(() => {
          scoreService.getStats("doodle-jump").then((stats) => {
            localBest = stats.bestScore;
            setUiBest(stats.bestScore);
          });
        });

        // Fade flash out over a few frames then show game over
        let flashFrames = 0;
        const flashLoop = () => {
          flashFrames++;
          stateRef.current.redFlash = Math.max(0, 1 - flashFrames / 20);
          draw(localBest);
          if (flashFrames < 20) {
            rafRef.current = requestAnimationFrame(flashLoop);
          } else {
            stateRef.current.redFlash = 0;
            setPhase("gameOver");
          }
        };
        rafRef.current = requestAnimationFrame(flashLoop);
        return;
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  }, [update, draw]);

  // ── Reset / Start ─────────────────────────────────────────────────────────────

  const resetGame = useCallback(() => {
    stopLoop();
    stateRef.current = buildInitialState(difficulty);
    setUiScore(0);
    setPhase("menu");
  }, [difficulty, stopLoop]);

  const startGame = useCallback((diff: Difficulty) => {
    stopLoop();
    stateRef.current = buildInitialState(diff);
    setUiScore(0);
    setPhase("playing");
    startLoop();
  }, [stopLoop, startLoop]);

  // ── Input ──────────────────────────────────────────────────────────────────────

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.key);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  // Touch input on canvas
  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CW / rect.width;
    for (let i = 0; i < e.touches.length; i++) {
      const touch = e.touches[i];
      const x = (touch.clientX - rect.left) * scaleX;
      if (x < CW / 2) touchRef.current.left = true;
      else touchRef.current.right = true;
    }
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    // Reset based on remaining touches
    touchRef.current.left = false;
    touchRef.current.right = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CW / rect.width;
    for (let i = 0; i < e.touches.length; i++) {
      const touch = e.touches[i];
      const x = (touch.clientX - rect.left) * scaleX;
      if (x < CW / 2) touchRef.current.left = true;
      else touchRef.current.right = true;
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    touchRef.current.left = false;
    touchRef.current.right = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CW / rect.width;
    for (let i = 0; i < e.touches.length; i++) {
      const touch = e.touches[i];
      const x = (touch.clientX - rect.left) * scaleX;
      if (x < CW / 2) touchRef.current.left = true;
      else touchRef.current.right = true;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopLoop();
    };
  }, [stopLoop]);

  // Draw idle menu frame
  useEffect(() => {
    if (phase === "menu") {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      // Draw a nice static background
      drawBackground(ctx, stateRef.current.stars, 0);
      // Draw a few platforms for visual
      const s = stateRef.current;
      for (const p of s.platforms.slice(0, 8)) {
        const screenY = worldToScreen(p.y, s.camera.y);
        drawPlatform(ctx, p, screenY);
      }
    }
  }, [phase]);

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <GameWrapper
      gameSlug="doodle-jump"
      title="Doodle Jump"
      score={uiScore}
      lives={0}
      maxLives={0}
      onRestart={resetGame}
      mobileHintText="Tilt or tap sides to move"
    >
      <div className="relative flex flex-col items-center justify-center w-full h-full">
        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchMove={handleTouchMove}
          style={{
            maxWidth: "100%",
            maxHeight: "calc(100dvh - 56px - 8px)",
            borderRadius: 12,
            touchAction: "none",
            display: "block",
          }}
        />

        {/* ── Menu overlay ── */}
        <AnimatePresence>
          {phase === "menu" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {/* Background blur layer */}
              <div
                className="absolute inset-0"
                style={{ background: "rgba(10,10,26,0.65)", borderRadius: 12 }}
              />

              <div className="relative z-10 flex flex-col items-center gap-5 px-6 w-full max-w-xs">
                {/* Logo / title */}
                <motion.div
                  className="text-6xl"
                  animate={{ y: [0, -10, 0] }}
                  transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                >
                  🐸
                </motion.div>

                <div className="text-center">
                  <h2
                    className="font-heading text-3xl font-bold text-white"
                    style={{ textShadow: "0 2px 12px rgba(76,175,80,0.6)" }}
                  >
                    Doodle Jump
                  </h2>
                  <p className="text-white/50 text-sm mt-1">Jump as high as you can!</p>
                  {uiBest > 0 && (
                    <p className="text-yellow-400 text-sm mt-1 font-semibold">
                      Best: {uiBest}
                    </p>
                  )}
                </div>

                {/* Difficulty selector */}
                <div className="w-full">
                  <p className="text-white/60 text-xs text-center mb-2 uppercase tracking-wider">
                    Difficulty
                  </p>
                  <div className="flex gap-2 justify-center">
                    {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        className="flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all"
                        style={{
                          background:
                            difficulty === d
                              ? d === "easy"
                                ? "rgba(76,175,80,0.8)"
                                : d === "medium"
                                ? "rgba(255,152,0,0.8)"
                                : "rgba(244,67,54,0.8)"
                              : "rgba(255,255,255,0.08)",
                          color: difficulty === d ? "#fff" : "rgba(255,255,255,0.5)",
                          border:
                            difficulty === d
                              ? "1px solid rgba(255,255,255,0.3)"
                              : "1px solid rgba(255,255,255,0.1)",
                          transform: difficulty === d ? "scale(1.05)" : "scale(1)",
                        }}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Start button */}
                <motion.button
                  onClick={() => startGame(difficulty)}
                  className="w-full py-3 rounded-2xl font-heading text-lg font-bold text-white"
                  style={{
                    background: "linear-gradient(135deg, #4CAF50, #2E7D32)",
                    boxShadow: "0 4px 20px rgba(76,175,80,0.4)",
                  }}
                  whileHover={{ scale: 1.04, boxShadow: "0 6px 28px rgba(76,175,80,0.6)" }}
                  whileTap={{ scale: 0.97 }}
                >
                  Start Game
                </motion.button>

                <p className="text-white/30 text-xs text-center">
                  ← → Arrow keys or tap sides to move
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game Over overlay ── */}
        <AnimatePresence>
          {phase === "gameOver" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
            >
              {/* Background blur layer */}
              <div
                className="absolute inset-0"
                style={{ background: "rgba(10,10,26,0.75)", borderRadius: 12 }}
              />

              <div className="relative z-10 flex flex-col items-center gap-5 px-8 w-full max-w-xs">
                <div className="text-5xl">💀</div>

                <div
                  className="w-full text-center rounded-2xl px-6 py-5"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,100,100,0.3)",
                  }}
                >
                  <p className="font-heading text-2xl font-bold text-white">Game Over</p>
                  <p
                    className="font-heading text-4xl font-extrabold mt-2"
                    style={{ color: "#FFD700", textShadow: "0 2px 8px rgba(255,215,0,0.4)" }}
                  >
                    {uiScore}
                  </p>
                  <p className="text-white/40 text-xs mt-1">Score</p>
                  {uiBest > 0 && (
                    <p className="text-yellow-400/70 text-sm mt-3">
                      Best: {uiBest}
                    </p>
                  )}
                  {uiScore >= uiBest && uiScore > 0 && (
                    <motion.p
                      className="text-yellow-400 text-sm font-bold mt-1"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.3, type: "spring" }}
                    >
                      New Best!
                    </motion.p>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex gap-3 w-full">
                  <motion.button
                    onClick={() => startGame(difficulty)}
                    className="flex-1 py-3 rounded-2xl font-heading font-bold text-white"
                    style={{
                      background: "linear-gradient(135deg, #4CAF50, #2E7D32)",
                      boxShadow: "0 4px 16px rgba(76,175,80,0.4)",
                    }}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    Retry
                  </motion.button>

                  <motion.button
                    onClick={() => router.back()}
                    className="flex-1 py-3 rounded-2xl font-heading font-bold"
                    style={{
                      background: "rgba(255,255,255,0.08)",
                      color: "rgba(255,255,255,0.7)",
                      border: "1px solid rgba(255,255,255,0.12)",
                    }}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    Home
                  </motion.button>
                </div>

                <button
                  onClick={resetGame}
                  className="text-white/30 text-xs hover:text-white/60 transition-colors"
                >
                  Change Difficulty
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
