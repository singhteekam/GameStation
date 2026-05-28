"use client";
import React, { useRef, useEffect, useState, useCallback } from "react";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const CW = 480;
const CH = 560;
const WORLD_R = 1800;

const SEG_DIST = 13;
const SEG_RADIUS = 9;
const HEAD_RADIUS = 11;
const BASE_SPEED = 2.8;
const BOOST_MULT = 2.1;
const BOOST_MASS_RATE = 0.08;

const FOOD_COUNT = 500;
const FOOD_MIN_R = 4;
const FOOD_MAX_R = 9;

const AI_COUNT = 7;
const AI_START_SEGS = 22;
const PLAYER_START_SEGS = 16;
const MAX_SEGS = 350;
const SCORE_PER_ORB = 8;

const AI_NAMES = ["Arjun", "Priya", "Rohit", "Kavya", "Vikram", "Ananya", "Dev"];
const AI_PALETTES = [
  { dark: "#CC1133", light: "#FF3366" },
  { dark: "#00AA44", light: "#00FF88" },
  { dark: "#1144CC", light: "#4488FF" },
  { dark: "#BB8800", light: "#FFCC00" },
  { dark: "#880044", light: "#CC3388" },
  { dark: "#6611AA", light: "#AA44FF" },
  { dark: "#007788", light: "#00BBDD" },
];
const PLAYER_PAL = { dark: "#AA5500", light: "#FF9933" };
const ORB_COLORS = [
  "#FF3355","#FF8800","#FFE600","#44FF88","#00BBDD",
  "#AA44FF","#FF44AA","#00FFCC","#FFFFFF","#FF9933",
];

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────
interface Vec { x: number; y: number; }
interface Orb { x: number; y: number; r: number; color: string; value: number; }
interface Snake {
  id: number; name: string; isPlayer: boolean;
  headX: number; headY: number;
  angle: number; targetAngle: number;
  boosting: boolean; alive: boolean;
  colorDark: string; colorLight: string;
  score: number; segCount: number;
  trail: Vec[];    // [0]=tail … [n-1]=closest to head
  trailAcc: number;
  aiThink: number; aiMode: "wander" | "chase" | "flee";
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function randInCircle(r: number): Vec {
  const a = Math.random() * Math.PI * 2;
  const d = Math.sqrt(Math.random()) * r * 0.92;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d };
}
function d2(ax: number, ay: number, bx: number, by: number) {
  return (ax - bx) ** 2 + (ay - by) ** 2;
}
function lerpAngle(from: number, to: number, t: number) {
  let da = to - from;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return from + da * t;
}
function hexLerp(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const [ar, ag, ab] = [(pa >> 16) & 0xff, (pa >> 8) & 0xff, pa & 0xff];
  const [br, bg, bb] = [(pb >> 16) & 0xff, (pb >> 8) & 0xff, pb & 0xff];
  const r = (ar + (br - ar) * t) | 0, g = (ag + (bg - ag) * t) | 0, bv = (ab + (bb - ab) * t) | 0;
  return `#${((r << 16) | (g << 8) | bv).toString(16).padStart(6, "0")}`;
}

function makeOrb(): Orb {
  const pos = randInCircle(WORLD_R);
  const r = FOOD_MIN_R + Math.random() * (FOOD_MAX_R - FOOD_MIN_R);
  const color = ORB_COLORS[Math.floor(Math.random() * ORB_COLORS.length)];
  return { ...pos, r, color, value: Math.round(r / FOOD_MIN_R) };
}

function makeDeathOrbs(snake: Snake): Orb[] {
  const result: Orb[] = [];
  const count = Math.min(snake.segCount * 2, 120);
  const pts = [{ x: snake.headX, y: snake.headY }, ...snake.trail];
  for (let i = 0; i < count; i++) {
    const p = pts[Math.floor(Math.random() * pts.length)];
    result.push({
      x: p.x + (Math.random() - 0.5) * 40,
      y: p.y + (Math.random() - 0.5) * 40,
      r: 6 + Math.random() * 3,
      color: snake.colorLight,
      value: 3,
    });
  }
  return result;
}

function makeSnake(id: number, isPlayer: boolean): Snake {
  const pos = randInCircle(WORLD_R * 0.78);
  const angle = Math.random() * Math.PI * 2;
  const pal = isPlayer ? PLAYER_PAL : AI_PALETTES[id % AI_PALETTES.length];
  const segCount = isPlayer ? PLAYER_START_SEGS : AI_START_SEGS;
  // Build initial trail: tail → head
  const trail: Vec[] = [];
  for (let i = segCount - 1; i >= 1; i--) {
    trail.push({ x: pos.x - Math.cos(angle) * i * SEG_DIST, y: pos.y - Math.sin(angle) * i * SEG_DIST });
  }
  return {
    id, name: isPlayer ? "You" : AI_NAMES[id % AI_NAMES.length], isPlayer,
    headX: pos.x, headY: pos.y, angle, targetAngle: angle,
    boosting: false, alive: true,
    colorDark: pal.dark, colorLight: pal.light,
    score: 0, segCount, trail, trailAcc: 0,
    aiThink: 0, aiMode: "wander",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// AI LOGIC
// ─────────────────────────────────────────────────────────────────────────────
function thinkAI(snake: Snake, snakes: Snake[], orbs: Orb[]) {
  const { headX, headY } = snake;

  // World boundary — turn inward first
  if (headX * headX + headY * headY > (WORLD_R - 250) ** 2) {
    snake.targetAngle = Math.atan2(-headY, -headX) + (Math.random() - 0.5) * 0.4;
    snake.aiMode = "wander";
    return;
  }

  // Flee from closer larger snakes
  for (const other of snakes) {
    if (!other.alive || other === snake || other.segCount <= snake.segCount) continue;
    const dd = d2(headX, headY, other.headX, other.headY);
    if (dd < 220 * 220) {
      snake.targetAngle = Math.atan2(headY - other.headY, headX - other.headX) + (Math.random() - 0.5) * 0.3;
      snake.aiMode = "flee";
      snake.boosting = true;
      return;
    }
  }
  snake.boosting = false;

  // Chase nearest orb within range
  let bestD2 = 180 * 180;
  let bestAngle = snake.targetAngle;
  for (const orb of orbs) {
    const dd = d2(headX, headY, orb.x, orb.y);
    if (dd < bestD2) { bestD2 = dd; bestAngle = Math.atan2(orb.y - headY, orb.x - headX); }
  }
  if (bestD2 < 180 * 180) {
    snake.targetAngle = bestAngle;
    snake.aiMode = "chase";
    return;
  }

  // Wander
  snake.targetAngle += (Math.random() - 0.5) * 0.55;
  snake.aiMode = "wander";
}

// ─────────────────────────────────────────────────────────────────────────────
// SNAKE MOVEMENT
// ─────────────────────────────────────────────────────────────────────────────
function stepSnake(snake: Snake, orbs: Orb[]) {
  // Smooth turn
  snake.angle = lerpAngle(snake.angle, snake.targetAngle, 0.1);

  const speed = BASE_SPEED * (snake.boosting ? BOOST_MULT : 1);

  // Boost consumes mass
  if (snake.boosting && snake.segCount > 12) {
    snake.segCount = Math.max(12, snake.segCount - BOOST_MASS_RATE);
    if (Math.random() < 0.25) {
      orbs.push({ x: snake.headX, y: snake.headY, r: 5, color: snake.colorLight, value: 1 });
    }
  }

  snake.headX += Math.cos(snake.angle) * speed;
  snake.headY += Math.sin(snake.angle) * speed;

  // World boundary — bounce
  const headDist = Math.sqrt(snake.headX ** 2 + snake.headY ** 2);
  if (headDist > WORLD_R - 40) {
    const nx = snake.headX / headDist, ny = snake.headY / headDist;
    snake.headX = nx * (WORLD_R - 40);
    snake.headY = ny * (WORLD_R - 40);
    const dot = Math.cos(snake.angle) * nx + Math.sin(snake.angle) * ny;
    snake.angle = Math.atan2(Math.sin(snake.angle) - 2 * dot * ny, Math.cos(snake.angle) - 2 * dot * nx);
    snake.targetAngle = snake.angle;
  }

  // Advance trail
  snake.trailAcc += speed;
  while (snake.trailAcc >= SEG_DIST) {
    snake.trailAcc -= SEG_DIST;
    snake.trail.push({ x: snake.headX, y: snake.headY });
    while (snake.trail.length >= Math.ceil(snake.segCount)) {
      snake.trail.shift();
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DRAWING
// ─────────────────────────────────────────────────────────────────────────────
function drawSnake(ctx: CanvasRenderingContext2D, snake: Snake, camX: number, camY: number) {
  if (!snake.alive) return;
  const { colorDark, colorLight, trail, segCount } = snake;
  const total = Math.min(Math.ceil(segCount), trail.length + 1);

  // Draw from tail to head so head is on top
  for (let i = total - 1; i >= 0; i--) {
    let wx: number, wy: number;
    if (i === 0) {
      wx = snake.headX; wy = snake.headY;
    } else {
      const ti = trail.length - i;
      if (ti < 0) continue;
      wx = trail[ti].x; wy = trail[ti].y;
    }
    const sx = wx - camX + CW / 2;
    const sy = wy - camY + CH / 2;
    if (sx < -20 || sx > CW + 20 || sy < -20 || sy > CH + 20) continue;

    const isHead = i === 0;
    const r = isHead ? HEAD_RADIUS : SEG_RADIUS;
    const t = i === 0 ? 1 : 1 - i / Math.max(total - 1, 1); // 1=head, 0=tail

    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);

    if (isHead) {
      const grd = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 1, sx, sy, r * 1.2);
      grd.addColorStop(0, colorLight);
      grd.addColorStop(1, colorDark);
      ctx.fillStyle = grd;
      ctx.shadowColor = colorLight;
      ctx.shadowBlur = snake.isPlayer ? 22 : 14;
    } else {
      ctx.fillStyle = hexLerp(colorDark, colorLight, t * 0.7);
      ctx.shadowColor = colorLight;
      ctx.shadowBlur = snake.isPlayer ? t * 12 : t * 7;
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    if (isHead) {
      // Eyes
      for (const side of [-0.45, 0.45]) {
        const ex = sx + Math.cos(snake.angle + side) * r * 0.52;
        const ey = sy + Math.sin(snake.angle + side) * r * 0.52;
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#111";
        ctx.beginPath(); ctx.arc(ex + Math.cos(snake.angle) * 1.5, ey + Math.sin(snake.angle) * 1.5, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      // Name
      ctx.save();
      ctx.font = `bold 11px 'DM Sans', sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.shadowColor = "rgba(0,0,0,0.9)";
      ctx.shadowBlur = 5;
      ctx.fillText(snake.name, sx, sy - HEAD_RADIUS - 4);
      ctx.restore();
    }
  }
}

function drawWorld(
  ctx: CanvasRenderingContext2D,
  camX: number, camY: number,
  orbs: Orb[], snakes: Snake[],
  player: Snake | undefined,
) {
  // Background
  ctx.fillStyle = "#070712";
  ctx.fillRect(0, 0, CW, CH);

  // Grid dots
  const gSz = 55;
  const ox = ((-camX % gSz) + gSz) % gSz;
  const oy = ((-camY % gSz) + gSz) % gSz;
  ctx.fillStyle = "rgba(255,255,255,0.035)";
  for (let gx = ox - gSz; gx < CW + gSz; gx += gSz)
    for (let gy = oy - gSz; gy < CH + gSz; gy += gSz) {
      ctx.beginPath(); ctx.arc(gx, gy, 1.5, 0, Math.PI * 2); ctx.fill();
    }

  // World boundary
  const bx = -camX + CW / 2, by = -camY + CH / 2;
  ctx.save();
  // Darken outside world
  ctx.beginPath();
  ctx.rect(0, 0, CW, CH);
  ctx.arc(bx, by, WORLD_R, 0, Math.PI * 2, true);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fill();
  ctx.restore();
  // Border ring
  ctx.beginPath();
  ctx.arc(bx, by, WORLD_R, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,153,51,0.45)";
  ctx.lineWidth = 8;
  ctx.shadowColor = "#FF9933";
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.shadowBlur = 0; ctx.lineWidth = 1;

  // Orbs
  for (const orb of orbs) {
    const sx = orb.x - camX + CW / 2;
    const sy = orb.y - camY + CH / 2;
    if (sx < -15 || sx > CW + 15 || sy < -15 || sy > CH + 15) continue;
    ctx.beginPath(); ctx.arc(sx, sy, orb.r, 0, Math.PI * 2);
    ctx.fillStyle = orb.color;
    ctx.shadowColor = orb.color;
    ctx.shadowBlur = 10;
    ctx.fill();
    // Shine
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(sx - orb.r * 0.3, sy - orb.r * 0.35, orb.r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fill();
  }

  // Snakes (dead first, AI, player on top)
  const sorted = [...snakes].sort((a, b) => {
    if (!a.alive && b.alive) return -1;
    if (a.alive && !b.alive) return 1;
    if (a.isPlayer) return 1;
    if (b.isPlayer) return -1;
    return 0;
  });
  for (const s of sorted) drawSnake(ctx, s, camX, camY);

  // Minimap
  if (player && player.alive) drawMinimap(ctx, orbs, snakes, player);

  // Leaderboard sidebar
  const alive = snakes.filter(s => s.alive).sort((a, b) => b.segCount - a.segCount).slice(0, 5);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(CW - 112, 96, 108, alive.length * 22 + 10);
  ctx.font = "bold 10px 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(255,215,0,0.8)";
  ctx.textAlign = "left";
  ctx.fillText("LEADERS", CW - 108, 110);
  alive.forEach((s, i) => {
    ctx.fillStyle = s.isPlayer ? "#FF9933" : s.colorLight;
    ctx.font = `${s.isPlayer ? "bold" : ""} 10px 'DM Sans', sans-serif`;
    ctx.fillText(`${i + 1}. ${s.name} ${s.segCount}`, CW - 108, 125 + i * 22);
  });
}

function drawMinimap(ctx: CanvasRenderingContext2D, orbs: Orb[], snakes: Snake[], player: Snake) {
  const mx = CW - 88, my = 8, mSize = 76;
  const scale = mSize / (WORLD_R * 2);

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.72)";
  ctx.beginPath(); ctx.arc(mx + mSize / 2, my + mSize / 2, mSize / 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,153,51,0.35)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(mx + mSize / 2, my + mSize / 2, mSize / 2, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx + mSize / 2, my + mSize / 2, mSize / 2 - 2, 0, Math.PI * 2); ctx.clip();

  const toMm = (wx: number, wy: number) => ({
    x: mx + (wx + WORLD_R) * scale,
    y: my + (wy + WORLD_R) * scale,
  });

  // Orbs (sampled)
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  for (let i = 0; i < orbs.length; i += 12) {
    const p = toMm(orbs[i].x, orbs[i].y);
    ctx.beginPath(); ctx.arc(p.x, p.y, 1, 0, Math.PI * 2); ctx.fill();
  }

  // Snakes
  for (const s of snakes) {
    if (!s.alive) continue;
    const p = toMm(s.headX, s.headY);
    ctx.fillStyle = s.isPlayer ? "#FF9933" : s.colorLight;
    ctx.beginPath(); ctx.arc(p.x, p.y, s.isPlayer ? 3.5 : 2, 0, Math.PI * 2); ctx.fill();
  }

  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
export default function SlitherGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const orbsRef = useRef<Orb[]>([]);
  const snakesRef = useRef<Snake[]>([]);
  const mouseRef = useRef<{ x: number; y: number }>({ x: CW / 2, y: CH / 2 });
  const boostRef = useRef(false);
  const playingRef = useRef(false);

  type Phase = "menu" | "playing" | "dead";
  const [phase, setPhase] = useState<Phase>("menu");
  const [score, setScore] = useState(0);
  const [finalScore, setFinalScore] = useState(0);

  const startGame = useCallback(() => {
    orbsRef.current = Array.from({ length: FOOD_COUNT }, makeOrb);
    snakesRef.current = [
      makeSnake(0, true),
      ...Array.from({ length: AI_COUNT }, (_, i) => makeSnake(i + 1, false)),
    ];
    playingRef.current = true;
    setScore(0);
    setPhase("playing");
  }, []);

  // ── Game loop ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let running = true;

    const tick = () => {
      if (!running) return;

      if (!playingRef.current) {
        ctx.fillStyle = "#070712";
        ctx.fillRect(0, 0, CW, CH);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const orbs = orbsRef.current;
      const snakes = snakesRef.current;
      const player = snakes.find(s => s.isPlayer);

      if (player?.alive) {
        // Update player direction from mouse
        const dx = mouseRef.current.x - CW / 2;
        const dy = mouseRef.current.y - CH / 2;
        if (dx * dx + dy * dy > 25) {
          player.targetAngle = Math.atan2(dy, dx);
        }
        player.boosting = boostRef.current;
      }

      // Move all snakes + AI think
      for (const snake of snakes) {
        if (!snake.alive) continue;
        if (!snake.isPlayer) {
          snake.aiThink--;
          if (snake.aiThink <= 0) {
            thinkAI(snake, snakes, orbs);
            snake.aiThink = 12 + Math.floor(Math.random() * 18);
          }
        }
        stepSnake(snake, orbs);
      }

      // Orb eating
      for (const snake of snakes) {
        if (!snake.alive) continue;
        for (let i = orbs.length - 1; i >= 0; i--) {
          const o = orbs[i];
          const eatR = (HEAD_RADIUS + o.r) ** 2;
          if (d2(snake.headX, snake.headY, o.x, o.y) < eatR) {
            snake.score += SCORE_PER_ORB * o.value;
            snake.segCount = Math.min(MAX_SEGS, snake.segCount + o.value * 2);
            orbs.splice(i, 1);
            orbs.push(makeOrb());
            if (snake.isPlayer) setScore(snake.score);
          }
        }
      }

      // Snake-vs-snake collision
      for (const attacker of snakes) {
        if (!attacker.alive) continue;
        for (const victim of snakes) {
          if (!victim.alive || attacker === victim) continue;
          const hitR = (HEAD_RADIUS + SEG_RADIUS + 3) ** 2;
          // Head vs victim trail
          let hit = false;
          for (const pt of victim.trail) {
            if (d2(attacker.headX, attacker.headY, pt.x, pt.y) < hitR) { hit = true; break; }
          }
          if (!hit) continue;

          // Kill attacker
          attacker.alive = false;
          const deathOrbs = makeDeathOrbs(attacker);
          for (const o of deathOrbs) orbs.push(o);

          if (attacker.isPlayer) {
            playingRef.current = false;
            setFinalScore(attacker.score);
            setPhase("dead");
            scoreService.saveScore("slither", attacker.score, { extra: { length: Math.ceil(attacker.segCount) } });
          }
          break;
        }
      }

      // Respawn dead AI
      for (let i = 0; i < snakes.length; i++) {
        if (!snakes[i].alive && !snakes[i].isPlayer) {
          snakes[i] = makeSnake(i, false);
        }
      }

      // Keep orb count stable
      while (orbs.length < FOOD_COUNT) orbs.push(makeOrb());

      const camX = player?.alive ? player.headX : 0;
      const camY = player?.alive ? player.headY : 0;
      drawWorld(ctx, camX, camY, orbs, snakes, player);

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => { running = false; cancelAnimationFrame(rafRef.current); };
  }, []);

  // ── Input ────────────────────────────────────────────────────────────────────
  const onMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = CW / r.width, sy = CH / r.height;
    mouseRef.current = { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const sx = CW / r.width, sy = CH / r.height;
    const t = e.touches[0];
    mouseRef.current = { x: (t.clientX - r.left) * sx, y: (t.clientY - r.top) * sy };
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => { if (e.code === "Space" || e.code === "ShiftLeft") { e.preventDefault(); boostRef.current = true; } };
    const ku = (e: KeyboardEvent) => { if (e.code === "Space" || e.code === "ShiftLeft") boostRef.current = false; };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, []);

  const overlayStyle: React.CSSProperties = {
    position: "absolute", inset: 0,
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    background: "rgba(0,0,0,0.82)", zIndex: 10,
  };
  const titleStyle: React.CSSProperties = {
    color: "#FF9933", fontSize: 30, fontWeight: 800,
    fontFamily: "'DM Sans', sans-serif", marginTop: 8,
    textShadow: "0 0 20px rgba(255,153,51,0.7)",
  };
  const btnStyle: React.CSSProperties = {
    marginTop: 24,
    background: "linear-gradient(135deg, #FF9933, #CC6600)",
    border: "none", borderRadius: 12,
    padding: "13px 36px", color: "#fff",
    fontSize: 18, fontWeight: 700,
    fontFamily: "'DM Sans', sans-serif",
    cursor: "pointer",
    boxShadow: "0 0 24px rgba(255,153,51,0.55)",
  };

  return (
    <GameWrapper
      gameSlug="slither"
      title="Slither"
      score={score}
      onRestart={startGame}
      mobileHintText="Drag to steer · Tap BOOST to speed up"
    >
      <div className="relative flex flex-col items-center justify-center w-full h-full" style={{ background: "#070712" }}>
        <canvas
          ref={canvasRef}
          width={CW} height={CH}
          style={{ display: "block", maxWidth: "100%", maxHeight: "calc(100dvh - 56px - 8px)", cursor: "crosshair", touchAction: "none" }}
          onMouseMove={onMouseMove}
          onMouseDown={() => { boostRef.current = true; }}
          onMouseUp={() => { boostRef.current = false; }}
          onTouchMove={onTouchMove}
          onTouchStart={e => onTouchMove(e)}
        />

        {/* Mobile boost button */}
        {phase === "playing" && (
          <button
            onTouchStart={e => { e.preventDefault(); boostRef.current = true; }}
            onTouchEnd={() => { boostRef.current = false; }}
            style={{
              position: "absolute", bottom: 16, right: 16,
              width: 64, height: 64, borderRadius: "50%",
              background: "linear-gradient(135deg, #FF9933, #CC6600)",
              border: "2px solid rgba(255,153,51,0.6)",
              color: "#fff", fontSize: 11, fontWeight: 800,
              fontFamily: "'DM Sans', sans-serif",
              zIndex: 5, cursor: "pointer",
              boxShadow: "0 0 16px rgba(255,153,51,0.5)",
            }}
          >
            BOOST
          </button>
        )}

        {/* Menu */}
        {phase === "menu" && (
          <div style={overlayStyle}>
            <div style={{ fontSize: 52 }}>🐍</div>
            <div style={titleStyle}>Slither</div>
            <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, fontFamily: "'DM Sans', sans-serif", marginTop: 10, textAlign: "center", maxWidth: 280, lineHeight: 1.5 }}>
              Eat glowing orbs to grow longer.<br />
              Make enemies crash into your body.<br />
              Don&apos;t hit anyone else!
            </div>
            <button style={btnStyle} onClick={startGame}>Play</button>
            <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 12, marginTop: 14, fontFamily: "'DM Sans', sans-serif", textAlign: "center" }}>
              Mouse to steer · Space / Hold to boost
            </div>
          </div>
        )}

        {/* Dead */}
        {phase === "dead" && (
          <div style={overlayStyle}>
            <div style={{ fontSize: 52 }}>💀</div>
            <div style={{ ...titleStyle, color: "#FF3355" }}>You died!</div>
            <div style={{ color: "#FF9933", fontSize: 22, fontFamily: "'DM Sans', sans-serif", marginTop: 10 }}>
              Score: {finalScore.toLocaleString()}
            </div>
            <button style={btnStyle} onClick={startGame}>Play Again</button>
          </div>
        )}
      </div>
    </GameWrapper>
  );
}
