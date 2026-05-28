"use client";
import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─── Constants ────────────────────────────────────────────────────────────────

const CW = 400;
const CH = 600;

type Phase = "menu" | "playing" | "gameOver";
type Difficulty = "easy" | "medium" | "hard";

// ─── Fruit definitions ────────────────────────────────────────────────────────

interface FruitDef {
  emoji: string;
  r: number;
  fillA: string;
  fillB: string;
  juiceColor: string;
}

const FRUIT_DEFS: FruitDef[] = [
  { emoji: "🍉", r: 30, fillA: "#2d8a2d", fillB: "#e8384d", juiceColor: "#f43f5e" },
  { emoji: "🍊", r: 22, fillA: "#f97316", fillB: "#fdba74", juiceColor: "#fb923c" },
  { emoji: "🍎", r: 22, fillA: "#dc2626", fillB: "#fca5a5", juiceColor: "#ef4444" },
  { emoji: "🍍", r: 25, fillA: "#854d0e", fillB: "#fde047", juiceColor: "#facc15" },
  { emoji: "🥭", r: 22, fillA: "#d97706", fillB: "#fde68a", juiceColor: "#fbbf24" },
  { emoji: "🍌", r: 20, fillA: "#ca8a04", fillB: "#fef08a", juiceColor: "#fef08a" },
];

// ─── Game object types ────────────────────────────────────────────────────────

interface Fruit {
  id: number;
  def: FruitDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotSpeed: number;
  active: boolean;
  sliced: boolean;
}

interface FruitHalf {
  id: number;
  def: FruitDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotSpeed: number;
  side: "left" | "right";
  alpha: number;
  born: number;
}

interface Bomb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotSpeed: number;
  active: boolean;
  sparkPhase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
  born: number;
  life: number;
}

interface BladePoint {
  x: number;
  y: number;
  t: number;
}

interface GameState {
  fruits: Fruit[];
  halves: FruitHalf[];
  bombs: Bomb[];
  particles: Particle[];
  blade: BladePoint[];
  bladeActive: boolean;
  score: number;
  lives: number;
  idCounter: number;
  lastSpawn: number;
  frameFlash: number;
  swipeSliceCount: number;
  swipeStartTime: number;
  bombHit: boolean;
}

interface DifficultyConfig {
  spawnInterval: number;
  gravityMult: number;
  speedMult: number;
  bombsFrom: number | null;
  bombRatio: number;
}

const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy:   { spawnInterval: 1200, gravityMult: 0.15 / 0.2, speedMult: 0.8,  bombsFrom: null,     bombRatio: 0 },
  medium: { spawnInterval: 800,  gravityMult: 1.0,         speedMult: 1.0,  bombsFrom: 5,        bombRatio: 1/5 },
  hard:   { spawnInterval: 500,  gravityMult: 0.25 / 0.2, speedMult: 1.3,  bombsFrom: 0,        bombRatio: 1/3 },
};

const BASE_GRAVITY = 0.2;

// ─── Geometry helpers ─────────────────────────────────────────────────────────

function distPointToSegment(
  px: number, py: number,
  ax: number, ay: number,
  bx: number, by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// ─── Drawing helpers ──────────────────────────────────────────────────────────

function drawBackground(ctx: CanvasRenderingContext2D, flashAlpha: number) {
  // Dark radial gradient background
  const bg = ctx.createRadialGradient(CW / 2, CH / 2, 60, CW / 2, CH / 2, CH * 0.85);
  bg.addColorStop(0, "#0f0f1e");
  bg.addColorStop(1, "#1a0a2e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CW, CH);

  // Subtle grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.025)";
  ctx.lineWidth = 0.5;
  const GRID = 40;
  for (let x = 0; x <= CW; x += GRID) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CH); ctx.stroke();
  }
  for (let y = 0; y <= CH; y += GRID) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CW, y); ctx.stroke();
  }

  // White flash after slicing
  if (flashAlpha > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flashAlpha})`;
    ctx.fillRect(0, 0, CW, CH);
  }
}

function drawFruit(ctx: CanvasRenderingContext2D, f: Fruit) {
  const { x, y, def, rotation } = f;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  // Gradient fill
  const grad = ctx.createRadialGradient(-def.r * 0.3, -def.r * 0.3, def.r * 0.1, 0, 0, def.r);
  grad.addColorStop(0, def.fillB);
  grad.addColorStop(1, def.fillA);

  // Shadow glow
  ctx.shadowBlur = 12;
  ctx.shadowColor = def.fillA + "99";

  ctx.beginPath();
  ctx.arc(0, 0, def.r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Dark outline
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Emoji
  const fontSize = Math.floor(def.r * 1.4);
  ctx.font = `${fontSize}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff"; // not needed for emoji but safe
  ctx.fillText(def.emoji, 0, 1);

  ctx.restore();
}

function drawFruitHalf(ctx: CanvasRenderingContext2D, h: FruitHalf, now: number) {
  const age = now - h.born;
  const alpha = Math.max(0, h.alpha * (1 - age / 500));
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(h.x, h.y);
  ctx.rotate(h.rotation);

  const { def, side } = h;

  // Clip to half-circle
  ctx.beginPath();
  if (side === "left") {
    ctx.arc(0, 0, def.r, Math.PI / 2, (3 * Math.PI) / 2);
  } else {
    ctx.arc(0, 0, def.r, -Math.PI / 2, Math.PI / 2);
  }
  ctx.closePath();
  ctx.clip();

  // Draw full gradient circle clipped to half
  const grad = ctx.createRadialGradient(-def.r * 0.3, -def.r * 0.3, def.r * 0.1, 0, 0, def.r);
  grad.addColorStop(0, def.fillB);
  grad.addColorStop(1, def.fillA);
  ctx.beginPath();
  ctx.arc(0, 0, def.r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Emoji (slightly shifted for each half)
  const fontSize = Math.floor(def.r * 1.4);
  ctx.font = `${fontSize}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(def.emoji, side === "left" ? -def.r * 0.15 : def.r * 0.15, 1);

  // Cut face — bright inner color stripe
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = alpha * 0.8;
  ctx.translate(h.x, h.y);
  ctx.rotate(h.rotation);
  ctx.strokeStyle = def.fillB;
  ctx.lineWidth = 3;
  if (side === "left") {
    ctx.beginPath();
    ctx.moveTo(0, -def.r);
    ctx.lineTo(0, def.r);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBomb(ctx: CanvasRenderingContext2D, b: Bomb, now: number) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.rotation);

  const R = 25;

  // Body gradient (dark sphere)
  const grad = ctx.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.05, 0, 0, R);
  grad.addColorStop(0, "#555");
  grad.addColorStop(0.6, "#1a1a1a");
  grad.addColorStop(1, "#000");
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.shadowBlur = 8;
  ctx.shadowColor = "#000";
  ctx.fill();

  // White highlight
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(-R * 0.3, -R * 0.3, R * 0.18, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fill();

  // White stripes
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, R, (i * Math.PI) / 6, (i * Math.PI) / 6 + Math.PI / 8);
    ctx.stroke();
  }

  // Fuse (short line at top)
  ctx.strokeStyle = "#8B4513";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -R);
  ctx.bezierCurveTo(6, -R - 8, -4, -R - 14, 2, -R - 18);
  ctx.stroke();

  // Spark at fuse tip (animated)
  const sparkPhase = (now / 80 + b.sparkPhase) % (Math.PI * 2);
  const sparkColors = ["#ff0", "#ffa500", "#fff", "#f80"];
  for (let i = 0; i < 5; i++) {
    const angle = sparkPhase + (i * Math.PI * 2) / 5;
    const len = 3 + 2 * Math.sin(sparkPhase * 2 + i);
    ctx.strokeStyle = sparkColors[i % sparkColors.length];
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2, -R - 18);
    ctx.lineTo(2 + Math.cos(angle) * len, -R - 18 + Math.sin(angle) * len);
    ctx.stroke();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[], now: number) {
  for (const p of particles) {
    const age = now - p.born;
    const alpha = Math.max(0, p.alpha * (1 - age / p.life));
    if (alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.restore();
  }
}

function drawBlade(ctx: CanvasRenderingContext2D, blade: BladePoint[], now: number) {
  if (blade.length < 2) return;
  const maxAge = 120; // ms
  const recent = blade.filter(pt => now - pt.t < maxAge);
  if (recent.length < 2) return;

  for (let i = 1; i < recent.length; i++) {
    const a = recent[i - 1];
    const b = recent[i];
    const progress = i / recent.length; // 0 at tail, 1 at head
    const age = now - b.t;
    const fadeByAge = Math.max(0, 1 - age / maxAge);
    const alpha = progress * fadeByAge;
    const width = 1 + progress * 5;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = `rgba(180,240,255,1)`;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.shadowBlur = 10 * progress;
    ctx.shadowColor = "rgba(120,220,255,0.9)";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  // Bright tip dot
  const tip = recent[recent.length - 1];
  ctx.save();
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.shadowBlur = 14;
  ctx.shadowColor = "#7feeff";
  ctx.fill();
  ctx.restore();
}

// ─── Toast type ───────────────────────────────────────────────────────────────

interface ComboToast {
  id: number;
  text: string;
  pts: number;
  x: number;
  y: number;
  born: number;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function FruitSlicerGame() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const difficultyRef = useRef<Difficulty>("medium");
  const toastIdRef = useRef(0);

  const [phase, setPhase] = useState<Phase>("menu");
  const [uiScore, setUiScore] = useState(0);
  const [uiLives, setUiLives] = useState(3);
  const [uiBest, setUiBest] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [toasts, setToasts] = useState<ComboToast[]>([]);
  const [bombHitOverlay, setBombHitOverlay] = useState(false);

  // Load best score
  useEffect(() => {
    scoreService.getStats("fruit-slicer").then(s => setUiBest(s.bestScore));
  }, []);

  // ── State factory ──────────────────────────────────────────────────────────

  function makeState(): GameState {
    return {
      fruits: [],
      halves: [],
      bombs: [],
      particles: [],
      blade: [],
      bladeActive: false,
      score: 0,
      lives: 3,
      idCounter: 0,
      lastSpawn: performance.now(),
      frameFlash: 0,
      swipeSliceCount: 0,
      swipeStartTime: 0,
      bombHit: false,
    };
  }

  // ── Spawning ───────────────────────────────────────────────────────────────

  function spawnFruit(state: GameState, cfg: DifficultyConfig): void {
    const def = FRUIT_DEFS[Math.floor(Math.random() * FRUIT_DEFS.length)];
    const x = def.r + Math.random() * (CW - def.r * 2);
    const baseVy = -(8 + Math.random() * 6) * cfg.speedMult;
    const vx = (Math.random() * 4 - 2) * cfg.speedMult;
    state.fruits.push({
      id: ++state.idCounter,
      def,
      x,
      y: CH + def.r,
      vx,
      vy: baseVy,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.08,
      active: true,
      sliced: false,
    });
  }

  function spawnBomb(state: GameState, cfg: DifficultyConfig): void {
    const x = 25 + Math.random() * (CW - 50);
    const vx = (Math.random() * 3 - 1.5) * cfg.speedMult;
    const vy = -(9 + Math.random() * 4) * cfg.speedMult;
    state.bombs.push({
      id: ++state.idCounter,
      x,
      y: CH + 25,
      vx,
      vy,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.06,
      active: true,
      sparkPhase: Math.random() * Math.PI * 2,
    });
  }

  function spawnJuice(state: GameState, x: number, y: number, color: string): void {
    const count = 8;
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 2 + Math.random() * 4;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        r: 2 + Math.random() * 3,
        color,
        alpha: 0.9,
        born: now,
        life: 400 + Math.random() * 200,
      });
    }
  }

  // ── Slicing logic ──────────────────────────────────────────────────────────

  function checkSlice(state: GameState, cfg: DifficultyConfig, addToast: (t: ComboToast) => void): void {
    const blade = state.blade;
    if (blade.length < 2) return;
    const b1 = blade[blade.length - 2];
    const b2 = blade[blade.length - 1];

    let slicedThisFrame = 0;

    // Check fruits
    for (const f of state.fruits) {
      if (!f.active || f.sliced) continue;
      const dist = distPointToSegment(f.x, f.y, b1.x, b1.y, b2.x, b2.y);
      if (dist < f.def.r) {
        f.sliced = true;
        f.active = false;
        slicedThisFrame++;
        state.frameFlash = 0.25;

        // Spawn halves
        const now = performance.now();
        const speed = 2 + Math.random() * 2;
        const upV = -(2 + Math.random() * 3);
        state.halves.push(
          {
            id: ++state.idCounter,
            def: f.def,
            x: f.x,
            y: f.y,
            vx: -speed,
            vy: upV,
            rotation: f.rotation,
            rotSpeed: -0.08 - Math.random() * 0.06,
            side: "left",
            alpha: 1,
            born: now,
          },
          {
            id: ++state.idCounter,
            def: f.def,
            x: f.x,
            y: f.y,
            vx: speed,
            vy: upV,
            rotation: f.rotation,
            rotSpeed: 0.08 + Math.random() * 0.06,
            side: "right",
            alpha: 1,
            born: now,
          }
        );

        spawnJuice(state, f.x, f.y, f.def.juiceColor);
        state.swipeSliceCount++;
      }
    }

    // Check bombs
    for (const bomb of state.bombs) {
      if (!bomb.active) continue;
      const dist = distPointToSegment(bomb.x, bomb.y, b1.x, b1.y, b2.x, b2.y);
      if (dist < 25) {
        state.bombHit = true;
      }
    }

    // Combo scoring
    if (slicedThisFrame > 0) {
      let pts = 0;
      let comboText = "";
      const total = state.swipeSliceCount;

      if (total >= 4) {
        pts = total * 5;
        comboText = "FRENZY! ×5";
      } else if (total === 3) {
        pts = 3 * 3;
        comboText = "TRIPLE! ×3";
      } else if (total === 2) {
        pts = 2 * 2;
        comboText = "DOUBLE! ×2";
      } else {
        pts = slicedThisFrame;
      }

      state.score += pts;

      if (comboText && slicedThisFrame > 0 && total >= 2) {
        const toast: ComboToast = {
          id: ++toastIdRef.current,
          text: comboText,
          pts,
          x: CW / 2,
          y: CH / 2,
          born: performance.now(),
        };
        addToast(toast);
      }
    }
  }

  // ── Game loop ──────────────────────────────────────────────────────────────

  const addToastRef = useRef<(t: ComboToast) => void>(() => {});

  const runLoop = useCallback((
    state: GameState,
    cfg: DifficultyConfig,
    onGameOver: (score: number, bombHit: boolean) => void,
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const now = performance.now();
    const gravity = BASE_GRAVITY * cfg.gravityMult;

    // ── Spawn ──────────────────────────────────────────────────────────
    const elapsed = now - state.lastSpawn;
    if (elapsed >= cfg.spawnInterval) {
      state.lastSpawn = now;
      const shouldBomb =
        cfg.bombsFrom !== null &&
        state.score >= cfg.bombsFrom &&
        Math.random() < cfg.bombRatio;

      if (shouldBomb) {
        spawnBomb(state, cfg);
      } else {
        spawnFruit(state, cfg);
      }
      // Extra fruit burst occasionally
      if (Math.random() < 0.2) spawnFruit(state, cfg);
    }

    // ── Update fruits ──────────────────────────────────────────────────
    for (const f of state.fruits) {
      if (!f.active) continue;
      f.vy += gravity;
      f.x += f.vx;
      f.y += f.vy;
      f.rotation += f.rotSpeed;

      // Bounce off left/right walls so fruits stay visible
      if (f.x - f.def.r < 0) {
        f.x = f.def.r;
        f.vx = Math.abs(f.vx);
      } else if (f.x + f.def.r > CW) {
        f.x = CW - f.def.r;
        f.vx = -Math.abs(f.vx);
      }

      // Only deduct a life when the fruit exits through the bottom while falling down
      if (f.y > CH + f.def.r * 2 && f.vy > 0) {
        f.active = false;
        if (!f.sliced) {
          state.lives = Math.max(0, state.lives - 1);
        }
      }
    }

    // ── Update bombs ───────────────────────────────────────────────────
    for (const b of state.bombs) {
      if (!b.active) continue;
      b.vy += gravity;
      b.x += b.vx;
      b.y += b.vy;
      b.rotation += b.rotSpeed;
      if (b.y > CH + 50) b.active = false;
    }

    // ── Update halves ──────────────────────────────────────────────────
    for (const h of state.halves) {
      h.vy += gravity * 0.7;
      h.x += h.vx;
      h.y += h.vy;
      h.rotation += h.rotSpeed;
    }

    // ── Update particles ───────────────────────────────────────────────
    for (const p of state.particles) {
      p.vy += gravity * 0.4;
      p.x += p.vx;
      p.y += p.vy;
    }

    // ── Check slicing ──────────────────────────────────────────────────
    if (state.bladeActive) {
      checkSlice(state, cfg, addToastRef.current);
    }

    // ── Decay flash ────────────────────────────────────────────────────
    state.frameFlash = Math.max(0, state.frameFlash - 0.04);

    // ── Clean up dead objects ──────────────────────────────────────────
    state.fruits  = state.fruits.filter(f => f.active || f.y <= CH + 60);
    state.bombs   = state.bombs.filter(b => b.active);
    state.halves  = state.halves.filter(h => now - h.born < 600);
    state.particles = state.particles.filter(p => now - p.born < p.life + 100);
    state.blade   = state.blade.filter(pt => now - pt.t < 150);

    // ── Draw ───────────────────────────────────────────────────────────
    drawBackground(ctx, state.frameFlash);
    drawParticles(ctx, state.particles, now);

    for (const h of state.halves) drawFruitHalf(ctx, h, now);
    for (const f of state.fruits)  if (f.active) drawFruit(ctx, f);
    for (const b of state.bombs)   if (b.active) drawBomb(ctx, b, now);

    drawBlade(ctx, state.blade, now);

    // ── Sync React state ───────────────────────────────────────────────
    setUiScore(state.score);
    setUiLives(state.lives);

    // ── Game over checks ───────────────────────────────────────────────
    if (state.bombHit || state.lives <= 0) {
      onGameOver(state.score, state.bombHit);
      return;
    }

    rafRef.current = requestAnimationFrame(() =>
      runLoop(state, cfg, onGameOver)
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Game control ───────────────────────────────────────────────────────────

  const startGame = useCallback((diff: Difficulty) => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    const state = makeState();
    stateRef.current = state;
    difficultyRef.current = diff;
    const cfg = DIFFICULTY_CONFIGS[diff];

    setUiScore(0);
    setUiLives(3);
    setBombHitOverlay(false);
    setToasts([]);
    setPhase("playing");

    const onGameOver = async (finalScore: number, wasBomb: boolean) => {
      setBombHitOverlay(wasBomb);
      setPhase("gameOver");
      const saved = await scoreService.saveScore("fruit-slicer", finalScore);
      const stats = await scoreService.getStats("fruit-slicer");
      setUiBest(stats.bestScore);
      void saved;
    };

    // Give React a frame to update phase before starting RAF
    requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(() =>
        runLoop(state, cfg, onGameOver)
      );
    });
  }, [runLoop]);

  const resetGame = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    stateRef.current = null;
    setPhase("menu");
    setUiScore(0);
    setUiLives(3);
    setToasts([]);
    setBombHitOverlay(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Wire up addToast
  useEffect(() => {
    addToastRef.current = (t: ComboToast) => {
      setToasts(prev => [...prev, t]);
      setTimeout(() => {
        setToasts(prev => prev.filter(x => x.id !== t.id));
      }, 1200);
    };
  }, []);

  // ── Input handling ─────────────────────────────────────────────────────────

  function getCanvasPos(clientX: number, clientY: number): { x: number; y: number } {
    const rect = canvasRef.current!.getBoundingClientRect();
    const scaleX = CW / rect.width;
    const scaleY = CH / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function onPointerStart(e: React.MouseEvent) {
    const state = stateRef.current;
    if (!state) return;
    state.bladeActive = true;
    state.swipeSliceCount = 0;
    state.swipeStartTime = performance.now();
    const pos = getCanvasPos(e.clientX, e.clientY);
    state.blade = [{ ...pos, t: performance.now() }];
  }

  function onPointerMove(e: React.MouseEvent) {
    const state = stateRef.current;
    if (!state || !state.bladeActive) return;
    const pos = getCanvasPos(e.clientX, e.clientY);
    state.blade.push({ ...pos, t: performance.now() });
    if (state.blade.length > 30) state.blade.shift();
  }

  function onPointerEnd() {
    const state = stateRef.current;
    if (!state) return;
    state.bladeActive = false;
    state.blade = [];
    state.swipeSliceCount = 0;
  }

  function onTouchStart(e: React.TouchEvent) {
    e.preventDefault();
    const state = stateRef.current;
    if (!state) return;
    state.bladeActive = true;
    state.swipeSliceCount = 0;
    state.swipeStartTime = performance.now();
    const t = e.touches[0];
    const pos = getCanvasPos(t.clientX, t.clientY);
    state.blade = [{ ...pos, t: performance.now() }];
  }

  function onTouchMove(e: React.TouchEvent) {
    e.preventDefault();
    const state = stateRef.current;
    if (!state || !state.bladeActive) return;
    const t = e.touches[0];
    const pos = getCanvasPos(t.clientX, t.clientY);
    state.blade.push({ ...pos, t: performance.now() });
    if (state.blade.length > 30) state.blade.shift();
  }

  function onTouchEnd(e: React.TouchEvent) {
    e.preventDefault();
    const state = stateRef.current;
    if (!state) return;
    state.bladeActive = false;
    state.blade = [];
    state.swipeSliceCount = 0;
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <GameWrapper
      gameSlug="fruit-slicer"
      title="Fruit Slicer"
      score={uiScore}
      lives={uiLives}
      maxLives={3}
      onRestart={resetGame}
      mobileHintText="Swipe to slice!"
    >
      <div className="relative flex items-center justify-center w-full h-full">
        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          onMouseDown={onPointerStart}
          onMouseMove={onPointerMove}
          onMouseUp={onPointerEnd}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          style={{
            maxWidth: "100%",
            maxHeight: "calc(100dvh - 56px - 8px)",
            borderRadius: 12,
            touchAction: "none",
            cursor: "crosshair",
            display: "block",
          }}
        />

        {/* ── Combo toasts ─────────────────────────────────────────────── */}
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              className="absolute pointer-events-none select-none"
              style={{
                left: "50%",
                top: "40%",
                transform: "translateX(-50%)",
                zIndex: 30,
              }}
              initial={{ opacity: 0, scale: 0.6, y: 0 }}
              animate={{ opacity: 1, scale: 1.15, y: -20 }}
              exit={{ opacity: 0, scale: 0.8, y: -50 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              <div
                className="px-5 py-2 rounded-2xl font-bold text-lg text-white text-center"
                style={{
                  background: "linear-gradient(135deg, rgba(255,80,0,0.85), rgba(255,200,0,0.85))",
                  boxShadow: "0 0 24px rgba(255,160,0,0.7), 0 2px 12px rgba(0,0,0,0.5)",
                  fontFamily: "'DM Sans', sans-serif",
                  letterSpacing: "0.05em",
                  border: "1px solid rgba(255,255,255,0.3)",
                  whiteSpace: "nowrap",
                }}
              >
                {toast.text}
                <span className="ml-2 text-yellow-200 text-base">+{toast.pts}</span>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* ── Menu overlay ─────────────────────────────────────────────── */}
        <AnimatePresence>
          {phase === "menu" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-6"
              style={{ background: "rgba(5,3,18,0.92)", borderRadius: 12, zIndex: 20 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {/* Floating fruit emojis */}
              <div className="relative flex gap-3 mb-4 h-16 items-center">
                {["🍉", "🍊", "🍎", "🍍", "🥭", "🍌"].map((emoji, i) => (
                  <motion.span
                    key={emoji}
                    className="text-3xl select-none"
                    animate={{
                      y: [0, -10, 0],
                      rotate: [-8, 8, -8],
                    }}
                    transition={{
                      duration: 2 + i * 0.18,
                      repeat: Infinity,
                      ease: "easeInOut",
                      delay: i * 0.22,
                    }}
                    style={{ filter: "drop-shadow(0 0 8px rgba(255,180,0,0.5))" }}
                  >
                    {emoji}
                  </motion.span>
                ))}
              </div>

              <h1
                className="font-heading text-4xl font-bold text-white mb-1"
                style={{ textShadow: "0 0 24px rgba(255,140,0,0.8)" }}
              >
                Fruit Slicer
              </h1>
              <p className="text-white/50 text-sm mb-5">
                Swipe to slice fruits. Avoid the bombs!
              </p>

              {/* Best score */}
              {uiBest > 0 && (
                <div className="mb-4 px-4 py-2 rounded-xl text-sm text-yellow-300/80"
                  style={{ background: "rgba(255,200,0,0.08)", border: "1px solid rgba(255,200,0,0.15)" }}
                >
                  🏆 Best: {uiBest}
                </div>
              )}

              {/* Difficulty selector */}
              <div className="flex gap-2 mb-6">
                {(["easy", "medium", "hard"] as Difficulty[]).map(d => (
                  <button
                    key={d}
                    onClick={() => setDifficulty(d)}
                    className="px-4 py-2 rounded-xl text-sm font-semibold capitalize transition-all"
                    style={{
                      background: difficulty === d
                        ? d === "easy" ? "rgba(34,197,94,0.3)"
                          : d === "medium" ? "rgba(234,179,8,0.3)"
                          : "rgba(239,68,68,0.3)"
                        : "rgba(255,255,255,0.07)",
                      border: `1.5px solid ${
                        difficulty === d
                          ? d === "easy" ? "#22c55e"
                            : d === "medium" ? "#eab308"
                            : "#ef4444"
                          : "rgba(255,255,255,0.12)"
                      }`,
                      color: difficulty === d ? "#fff" : "rgba(255,255,255,0.45)",
                      transform: difficulty === d ? "scale(1.07)" : "scale(1)",
                    }}
                  >
                    {d === "easy" ? "🟢" : d === "medium" ? "🟡" : "🔴"} {d}
                  </button>
                ))}
              </div>

              <motion.button
                onClick={() => startGame(difficulty)}
                className="px-10 py-3 rounded-2xl text-white font-bold text-lg"
                style={{
                  background: "linear-gradient(135deg, #f97316, #fbbf24)",
                  boxShadow: "0 0 28px rgba(249,115,22,0.55)",
                  border: "none",
                  fontFamily: "'DM Sans', sans-serif",
                  letterSpacing: "0.04em",
                }}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.96 }}
              >
                ▶ Start Game
              </motion.button>

              <p className="text-white/25 text-xs mt-4">
                Mouse drag or touch swipe to slice
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game Over overlay ─────────────────────────────────────────── */}
        <AnimatePresence>
          {phase === "gameOver" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-6"
              style={{ background: "rgba(5,3,18,0.93)", borderRadius: 12, zIndex: 20 }}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              {bombHitOverlay ? (
                <>
                  <motion.div
                    animate={{ scale: [1, 1.25, 1] }}
                    transition={{ duration: 0.5, repeat: 2 }}
                    className="text-6xl mb-3"
                  >
                    💣
                  </motion.div>
                  <h2
                    className="font-heading text-3xl font-bold text-red-400 mb-1"
                    style={{ textShadow: "0 0 20px rgba(239,68,68,0.9)" }}
                  >
                    BOOM!
                  </h2>
                  <p className="text-white/50 text-sm mb-4">You hit a bomb!</p>
                </>
              ) : (
                <>
                  <div className="text-5xl mb-3">💀</div>
                  <h2 className="font-heading text-3xl font-bold text-white mb-1">Game Over</h2>
                  <p className="text-white/50 text-sm mb-4">You ran out of lives!</p>
                </>
              )}

              {/* Score display */}
              <div className="mb-2 px-6 py-3 rounded-2xl"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}
              >
                <div className="text-3xl font-bold text-white font-heading">{uiScore}</div>
                <div className="text-xs text-white/40 mt-0.5">Final Score</div>
              </div>

              {uiBest > 0 && (
                <div className="mb-5 text-sm text-yellow-400/80">
                  🏆 Best: {uiBest}
                  {uiScore >= uiBest && uiScore > 0 && (
                    <span className="ml-2 text-yellow-300 font-semibold">New Record!</span>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <motion.button
                  onClick={() => startGame(difficultyRef.current)}
                  className="px-7 py-3 rounded-xl text-white font-semibold"
                  style={{
                    background: "linear-gradient(135deg, #f97316, #fbbf24)",
                    boxShadow: "0 0 18px rgba(249,115,22,0.4)",
                    fontFamily: "'DM Sans', sans-serif",
                  }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  🔄 Retry
                </motion.button>
                <motion.button
                  onClick={() => router.back()}
                  className="px-7 py-3 rounded-xl text-white/70 font-semibold"
                  style={{
                    background: "rgba(255,255,255,0.07)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    fontFamily: "'DM Sans', sans-serif",
                  }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  🏠 Home
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
