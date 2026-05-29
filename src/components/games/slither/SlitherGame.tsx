"use client";
import React, { useRef, useEffect, useState, useCallback } from "react";
import GameWrapper from "@/components/game-ui/GameWrapper";

// ─── LEVEL CONFIGS ────────────────────────────────────────────────────────────
interface LevelConfig {
  id: number; name: string; subtitle: string;
  worldR: number; aiCount: number; aiAggr: number;
  foodCount: number; speedMult: number; targetSegs: number;
  bg: [string, string]; gridCol: string;
  borderCol: string; borderGlow: string;
}

const LEVELS: LevelConfig[] = [
  { id:1, name:"Cosmic Nursery",  subtitle:"Learn to grow",       worldR:1200, aiCount:5,  aiAggr:0.30, foodCount:300, speedMult:1.00, targetSegs:40,   bg:["#080820","#0d0d35"], gridCol:"rgba(100,100,255,0.05)", borderCol:"rgba(110,150,255,0.55)", borderGlow:"#6699FF" },
  { id:2, name:"Neon Reef",       subtitle:"The hunt begins",     worldR:1500, aiCount:7,  aiAggr:0.50, foodCount:420, speedMult:1.15, targetSegs:70,   bg:["#031818","#052525"], gridCol:"rgba(0,200,180,0.05)",   borderCol:"rgba(0,210,190,0.55)",   borderGlow:"#00DDD0" },
  { id:3, name:"Lava Core",       subtitle:"Survive the heat",    worldR:1800, aiCount:9,  aiAggr:0.70, foodCount:540, speedMult:1.30, targetSegs:105,  bg:["#180400","#280800"], gridCol:"rgba(255,80,0,0.05)",    borderCol:"rgba(255,90,10,0.60)",   borderGlow:"#FF5500" },
  { id:4, name:"Crystal Void",    subtitle:"Ice and fury",        worldR:2100, aiCount:11, aiAggr:0.85, foodCount:660, speedMult:1.50, targetSegs:145,  bg:["#010a14","#02101e"], gridCol:"rgba(0,180,255,0.05)",   borderCol:"rgba(0,195,255,0.55)",   borderGlow:"#00CCFF" },
  { id:5, name:"The Abyss",       subtitle:"No mercy, no escape", worldR:2400, aiCount:13, aiAggr:1.00, foodCount:780, speedMult:1.70, targetSegs:9999, bg:["#000000","#060606"], gridCol:"rgba(255,200,0,0.04)",   borderCol:"rgba(255,180,0,0.55)",   borderGlow:"#FFCC00" },
];

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const CW = 480;
const CH = 560;
const SEG_DIST   = 13;
const SEG_R      = 9;
const HEAD_R     = 12;
const BASE_SPEED = 2.8;
const BOOST_MULT = 2.2;
const BOOST_MASS = 0.08;
const FOOD_MIN_R = 4;
const FOOD_MAX_R = 9;
const MAX_SEGS   = 400;
const SCORE_ORB  = 8;

const AI_NAMES = ["Arjun","Priya","Rohit","Kavya","Vikram","Ananya","Dev","Sita","Kiran","Riya","Amir","Zara","Kabir"];
const AI_PALS  = [
  {d:"#CC1133",l:"#FF3366"},{d:"#006633",l:"#00FF88"},{d:"#1144CC",l:"#4488FF"},
  {d:"#AA7700",l:"#FFCC00"},{d:"#880044",l:"#CC3388"},{d:"#6611AA",l:"#AA44FF"},
  {d:"#007788",l:"#00BBDD"},{d:"#AA2200",l:"#FF6633"},{d:"#004455",l:"#00AACC"},
  {d:"#556600",l:"#AAFF00"},{d:"#660088",l:"#CC00FF"},{d:"#993300",l:"#FF9900"},
  {d:"#003366",l:"#0066FF"},
];
const PLAYER_PAL = { d:"#AA5500", l:"#FF9933" };
const ORB_COLS   = ["#FF3355","#FF8800","#FFE600","#44FF88","#00BBDD","#AA44FF","#FF44AA","#00FFCC","#FF9933","#FFFFFF"];
const PU_COLS: Record<string,string> = { shield:"#00BBFF", magnet:"#FF44FF", ghost:"#88FFCC", freeze:"#AADDFF" };
const PU_ICONS: Record<string,string> = { shield:"S", magnet:"M", ghost:"G", freeze:"F" };

// ─── TYPES ────────────────────────────────────────────────────────────────────
interface Vec       { x: number; y: number; }
interface Orb       { x: number; y: number; r: number; color: string; value: number; pulse: number; }
interface Particle  { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; r: number; color: string; kind: "eat"|"boost"|"death"; }
interface PowerUp   { x: number; y: number; type: "shield"|"magnet"|"ghost"|"freeze"; r: number; pulse: number; active: boolean; }
interface PUEffect  { type: "shield"|"magnet"|"ghost"|"freeze"; expiresAt: number; }
interface KillEntry { text: string; color: string; t: number; }
interface Snake {
  id: number; name: string; isPlayer: boolean;
  headX: number; headY: number; angle: number; targetAngle: number;
  boosting: boolean; alive: boolean; respawnAt: number;
  colorDark: string; colorLight: string;
  score: number; segCount: number; trail: Vec[]; trailAcc: number;
  aiThink: number; aiMode: "wander"|"chase"|"flee"|"coil";
  kills: number; blinkT: number;
}
interface GS {
  orbs: Orb[]; particles: Particle[];
  powerUps: PowerUp[]; snakes: Snake[];
  killFeed: KillEntry[]; tick: number;
}

// ─── MATH ─────────────────────────────────────────────────────────────────────
function d2(ax: number, ay: number, bx: number, by: number) { return (ax-bx)**2+(ay-by)**2; }
function lerpAngle(a: number, b: number, t: number) {
  let da = b - a;
  while (da >  Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return a + da * t;
}
function randInCircle(r: number): Vec {
  const a = Math.random() * Math.PI * 2;
  const d = Math.sqrt(Math.random()) * r * 0.9;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d };
}
function hexLerp(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = ((pa>>16)&0xff) + (((pb>>16)&0xff) - ((pa>>16)&0xff)) * t | 0;
  const g = ((pa>>8)&0xff)  + (((pb>>8)&0xff)  - ((pa>>8)&0xff))  * t | 0;
  const b_ = (pa&0xff)      + ((pb&0xff)        - (pa&0xff))       * t | 0;
  return `#${((r<<16)|(g<<8)|b_).toString(16).padStart(6,"0")}`;
}
function lighten(c: string, v: number) { return hexLerp(c, "#ffffff", v); }

// helper: rounded rect path without ctx.roundRect for TS compat
function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y);
  ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(x+r,y+h);   ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r);     ctx.quadraticCurveTo(x,y,x+r,y);
  ctx.closePath();
}

// ─── FACTORIES ────────────────────────────────────────────────────────────────
function makeOrb(worldR: number): Orb {
  const p = randInCircle(worldR);
  const r = FOOD_MIN_R + Math.random() * (FOOD_MAX_R - FOOD_MIN_R);
  return { ...p, r, color: ORB_COLS[Math.floor(Math.random()*ORB_COLS.length)], value: Math.round(r/FOOD_MIN_R), pulse: Math.random()*Math.PI*2 };
}
function makePU(worldR: number): PowerUp {
  const p = randInCircle(worldR * 0.82);
  const types: Array<"shield"|"magnet"|"ghost"|"freeze"> = ["shield","magnet","ghost","freeze"];
  return { ...p, type: types[Math.floor(Math.random()*4)], r: 13, pulse: 0, active: true };
}
function makeDeathOrbs(snake: Snake, worldR: number): Orb[] {
  const out: Orb[] = [];
  const count = Math.min(snake.segCount * 2, 150);
  const pts = [{ x: snake.headX, y: snake.headY }, ...snake.trail];
  for (let i = 0; i < count; i++) {
    const p = pts[Math.floor(Math.random() * pts.length)];
    out.push({ x:p.x+(Math.random()-.5)*40, y:p.y+(Math.random()-.5)*40, r:5+Math.random()*4, color:snake.colorLight, value:3, pulse:Math.random()*Math.PI*2 });
  }
  return out;
}
function makeSnake(id: number, isPlayer: boolean, level: LevelConfig): Snake {
  const p = randInCircle(level.worldR * 0.75);
  const angle = Math.random() * Math.PI * 2;
  const pal = isPlayer ? PLAYER_PAL : AI_PALS[id % AI_PALS.length];
  const segCount = isPlayer ? 18 : 22 + Math.floor(Math.random() * 12);
  const trail: Vec[] = [];
  for (let i = segCount - 1; i >= 1; i--) {
    trail.push({ x: p.x - Math.cos(angle)*i*SEG_DIST, y: p.y - Math.sin(angle)*i*SEG_DIST });
  }
  return {
    id, name: isPlayer ? "You" : AI_NAMES[id % AI_NAMES.length], isPlayer,
    headX: p.x, headY: p.y, angle, targetAngle: angle,
    boosting: false, alive: true, respawnAt: 0,
    colorDark: pal.d, colorLight: pal.l,
    score: 0, segCount, trail, trailAcc: 0,
    aiThink: 0, aiMode: "wander", kills: 0, blinkT: 0,
  };
}

// ─── AI ───────────────────────────────────────────────────────────────────────
function thinkAI(snake: Snake, snakes: Snake[], orbs: Orb[], lv: LevelConfig) {
  const { headX: hx, headY: hy } = snake;

  // Flee world boundary
  if (hx*hx + hy*hy > (lv.worldR - 280)**2) {
    snake.targetAngle = Math.atan2(-hy, -hx) + (Math.random()-.5)*0.4;
    snake.aiMode = "wander"; snake.boosting = false; return;
  }

  // Flee larger snakes
  for (const o of snakes) {
    if (!o.alive || o === snake || o.segCount <= snake.segCount * 0.9) continue;
    if (d2(hx, hy, o.headX, o.headY) < (190 + lv.aiAggr*80)**2) {
      snake.targetAngle = Math.atan2(hy-o.headY, hx-o.headX) + (Math.random()-.5)*0.35;
      snake.aiMode = "flee"; snake.boosting = true; return;
    }
  }
  snake.boosting = false;

  // Coil / cut off smaller snakes (aggressive levels)
  if (lv.aiAggr > 0.55) {
    for (const o of snakes) {
      if (!o.alive || o === snake || o.segCount >= snake.segCount * 0.85) continue;
      if (d2(hx, hy, o.headX, o.headY) < 175**2) {
        const fx = o.headX + Math.cos(o.angle)*SEG_DIST*5;
        const fy = o.headY + Math.sin(o.angle)*SEG_DIST*5;
        snake.targetAngle = Math.atan2(fy-hy, fx-hx);
        snake.aiMode = "coil"; snake.boosting = lv.aiAggr > 0.75; return;
      }
    }
  }

  // Chase nearest orb
  let bestD2 = 195*195, bestA = snake.targetAngle;
  for (const orb of orbs) {
    const dd = d2(hx, hy, orb.x, orb.y);
    if (dd < bestD2) { bestD2 = dd; bestA = Math.atan2(orb.y-hy, orb.x-hx); }
  }
  if (bestD2 < 195*195) { snake.targetAngle = bestA; snake.aiMode = "chase"; return; }

  snake.targetAngle += (Math.random()-.5) * 0.52;
  snake.aiMode = "wander";
}

// ─── MOVEMENT ─────────────────────────────────────────────────────────────────
function stepSnake(snake: Snake, orbs: Orb[], particles: Particle[], lv: LevelConfig) {
  snake.angle = lerpAngle(snake.angle, snake.targetAngle, 0.1);
  const speed = BASE_SPEED * lv.speedMult * (snake.boosting ? BOOST_MULT : 1);

  if (snake.boosting && snake.segCount > 12) {
    snake.segCount = Math.max(12, snake.segCount - BOOST_MASS);
    if (Math.random() < 0.28) {
      orbs.push({ x:snake.headX, y:snake.headY, r:4.5, color:snake.colorLight, value:1, pulse:0 });
    }
    if (snake.trail.length > 0 && Math.random() < 0.65) {
      const tail = snake.trail[0];
      particles.push({
        x: tail.x+(Math.random()-.5)*14, y: tail.y+(Math.random()-.5)*14,
        vx:(Math.random()-.5)*2, vy:(Math.random()-.5)*2,
        life:16, maxLife:16, r:2+Math.random()*3, color:snake.colorLight, kind:"boost",
      });
    }
  }

  snake.headX += Math.cos(snake.angle) * speed;
  snake.headY += Math.sin(snake.angle) * speed;

  // Boundary bounce
  const hd = Math.sqrt(snake.headX**2 + snake.headY**2);
  if (hd > lv.worldR - 40) {
    const nx = snake.headX/hd, ny = snake.headY/hd;
    snake.headX = nx*(lv.worldR-40); snake.headY = ny*(lv.worldR-40);
    const dot = Math.cos(snake.angle)*nx + Math.sin(snake.angle)*ny;
    snake.angle = Math.atan2(Math.sin(snake.angle)-2*dot*ny, Math.cos(snake.angle)-2*dot*nx);
    snake.targetAngle = snake.angle;
  }

  snake.trailAcc += speed;
  while (snake.trailAcc >= SEG_DIST) {
    snake.trailAcc -= SEG_DIST;
    snake.trail.push({ x: snake.headX, y: snake.headY });
    while (snake.trail.length >= Math.ceil(snake.segCount)) snake.trail.shift();
  }

  snake.blinkT = (snake.blinkT + 1) % 200;
}

// ─── 3D SEGMENT DRAW ──────────────────────────────────────────────────────────
function drawSeg(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, dark: string, light: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // Drop shadow for depth illusion
  ctx.shadowColor  = "rgba(0,0,0,0.55)";
  ctx.shadowBlur   = 7;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 3;

  // Sphere gradient — light source upper-left
  const g = ctx.createRadialGradient(sx-r*0.38, sy-r*0.38, r*0.04, sx+r*0.12, sy+r*0.12, r*1.15);
  g.addColorStop(0,   lighten(light, 0.45));
  g.addColorStop(0.35, light);
  g.addColorStop(0.78, dark);
  g.addColorStop(1,   dark + "77");
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI*2);
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();

  // Rim glow
  ctx.save();
  ctx.globalAlpha = alpha * 0.32;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI*2);
  ctx.strokeStyle = light; ctx.lineWidth = 1.5;
  ctx.shadowColor = light; ctx.shadowBlur = 9;
  ctx.stroke();
  ctx.restore();

  // Specular highlight
  ctx.save();
  ctx.globalAlpha = alpha * 0.55;
  ctx.beginPath(); ctx.arc(sx - r*0.28, sy - r*0.30, r*0.24, 0, Math.PI*2);
  ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fill();
  ctx.restore();
}

// ─── DRAW SNAKE ───────────────────────────────────────────────────────────────
function drawSnake(ctx: CanvasRenderingContext2D, snake: Snake, camX: number, camY: number, tick: number) {
  if (!snake.alive) return;
  const { colorDark, colorLight, trail, segCount } = snake;
  const total = Math.min(Math.ceil(segCount), trail.length + 1);

  // Boost aura halo around head
  if (snake.boosting) {
    const hsx = snake.headX - camX + CW/2;
    const hsy = snake.headY - camY + CH/2;
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.08*Math.sin(tick*0.28);
    const ag = ctx.createRadialGradient(hsx, hsy, HEAD_R, hsx, hsy, HEAD_R*3.6);
    ag.addColorStop(0, colorLight); ag.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath(); ctx.arc(hsx, hsy, HEAD_R*3.6, 0, Math.PI*2);
    ctx.fillStyle = ag; ctx.fill();
    ctx.restore();
  }

  // Segments: tail → head
  for (let i = total - 1; i >= 0; i--) {
    let wx: number, wy: number;
    if (i === 0) { wx = snake.headX; wy = snake.headY; }
    else {
      const ti = trail.length - i;
      if (ti < 0) continue;
      wx = trail[ti].x; wy = trail[ti].y;
    }
    const sx = wx - camX + CW/2;
    const sy = wy - camY + CH/2;
    if (sx < -32 || sx > CW+32 || sy < -32 || sy > CH+32) continue;

    const isHead = i === 0;
    const r  = isHead ? HEAD_R : SEG_R;
    const t  = isHead ? 1 : 1 - i / Math.max(total-1, 1);
    const al = 0.52 + t * 0.48;
    const segLight = hexLerp(colorDark, colorLight, t * 0.88);
    const segDark  = hexLerp(colorDark, "#000000", isHead ? 0 : (1-t)*0.28);

    drawSeg(ctx, sx, sy, r, segDark, segLight, al);

    if (isHead) {
      const blink = snake.blinkT > 188;
      for (const side of [-0.42, 0.42]) {
        const ex = sx + Math.cos(snake.angle + side) * r * 0.54;
        const ey = sy + Math.sin(snake.angle + side) * r * 0.54;
        // Sclera
        ctx.beginPath(); ctx.arc(ex, ey, 3.6, 0, Math.PI*2);
        ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(255,255,255,0.6)"; ctx.shadowBlur = 4;
        ctx.fill(); ctx.shadowBlur = 0;
        if (blink) {
          ctx.beginPath(); ctx.moveTo(ex-3.2, ey); ctx.lineTo(ex+3.2, ey);
          ctx.strokeStyle = "#333"; ctx.lineWidth = 1.6; ctx.stroke();
        } else {
          const px = ex + Math.cos(snake.angle)*1.6;
          const py = ey + Math.sin(snake.angle)*1.6;
          ctx.beginPath(); ctx.arc(px, py, 2.1, 0, Math.PI*2);
          ctx.fillStyle = "#111"; ctx.fill();
          ctx.beginPath(); ctx.arc(px-0.5, py-0.5, 0.85, 0, Math.PI*2);
          ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fill();
        }
      }

      // Player crown
      if (snake.isPlayer) {
        ctx.save();
        ctx.fillStyle = "#FFD700"; ctx.shadowColor = "#FFD700"; ctx.shadowBlur = 12;
        const cx = sx, cy = sy - HEAD_R - 8;
        ctx.beginPath();
        ctx.moveTo(cx-7, cy+4); ctx.lineTo(cx-7, cy-2); ctx.lineTo(cx-3.5, cy+1);
        ctx.lineTo(cx, cy-6);   ctx.lineTo(cx+3.5, cy+1); ctx.lineTo(cx+7, cy-2);
        ctx.lineTo(cx+7, cy+4); ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // Name tag
      ctx.save();
      ctx.font = "bold 11px 'DM Sans',sans-serif";
      ctx.textAlign = "center";
      const tagY = sy - HEAD_R - (snake.isPlayer ? 22 : 7);
      const tw = ctx.measureText(snake.name).width + 12;
      ctx.fillStyle = snake.isPlayer ? "rgba(255,140,0,0.9)" : "rgba(0,0,0,0.7)";
      rrect(ctx, sx - tw/2, tagY - 12, tw, 15, 5); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(snake.name, sx, tagY - 1);
      ctx.restore();
    }
  }
}

// ─── PARTICLES ────────────────────────────────────────────────────────────────
function tickParticles(ctx: CanvasRenderingContext2D, particles: Particle[], camX: number, camY: number) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.06;
    p.life--;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    const al = p.life / p.maxLife;
    const sx = p.x - camX + CW/2, sy = p.y - camY + CH/2;
    if (sx < -20 || sx > CW+20 || sy < -20 || sy > CH+20) continue;
    ctx.save(); ctx.globalAlpha = al;
    ctx.beginPath(); ctx.arc(sx, sy, p.r * (p.kind === "eat" ? al : 1), 0, Math.PI*2);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color; ctx.shadowBlur = p.kind === "death" ? 14 : 7;
    ctx.fill(); ctx.restore();
  }
}

// ─── POWER-UPS ────────────────────────────────────────────────────────────────
function drawPUs(ctx: CanvasRenderingContext2D, pus: PowerUp[], camX: number, camY: number, tick: number) {
  for (const pu of pus) {
    if (!pu.active) continue;
    const sx = pu.x - camX + CW/2, sy = pu.y - camY + CH/2;
    if (sx < -30 || sx > CW+30 || sy < -30 || sy > CH+30) continue;
    const pulse = 0.78 + 0.22*Math.sin(tick*0.07);
    const r = pu.r * pulse;
    const col = PU_COLS[pu.type];

    // Outer orbit ring
    ctx.save(); ctx.globalAlpha = 0.3 * pulse;
    ctx.beginPath(); ctx.arc(sx, sy, r + 7, 0, Math.PI*2);
    ctx.strokeStyle = col; ctx.lineWidth = 1.5;
    ctx.shadowColor = col; ctx.shadowBlur = 14;
    ctx.stroke(); ctx.restore();

    // Body sphere
    const g = ctx.createRadialGradient(sx - r*0.3, sy - r*0.3, 1, sx, sy, r*1.1);
    g.addColorStop(0, "#fff"); g.addColorStop(0.3, col); g.addColorStop(1, col+"44");
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI*2);
    ctx.fillStyle = g; ctx.shadowColor = col; ctx.shadowBlur = 18;
    ctx.fill(); ctx.shadowBlur = 0;

    // Icon letter
    ctx.save();
    ctx.font = "bold 10px 'DM Sans',sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "#fff"; ctx.shadowBlur = 0;
    ctx.fillText(PU_ICONS[pu.type] ?? "?", sx, sy + 4);
    ctx.restore();
  }
}

// ─── MINIMAP ──────────────────────────────────────────────────────────────────
function drawMinimap(ctx: CanvasRenderingContext2D, gs: GS, player: Snake, lv: LevelConfig, tick: number) {
  const mx = CW-84, my = 8, mSz = 72;
  const scale = mSz / (lv.worldR * 2);
  const cx = mx + mSz/2, cy = my + mSz/2;

  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, mSz/2, 0, Math.PI*2); ctx.clip();
  ctx.fillStyle = "rgba(0,0,0,0.78)"; ctx.fillRect(mx, my, mSz, mSz);

  const toM = (wx: number, wy: number) => ({ x: mx+(wx+lv.worldR)*scale, y: my+(wy+lv.worldR)*scale });

  // World ring on minimap
  ctx.beginPath(); ctx.arc(cx, cy, lv.worldR*scale, 0, Math.PI*2);
  ctx.strokeStyle = lv.borderCol; ctx.lineWidth = 1; ctx.stroke();

  // Orbs (sampled)
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  for (let i = 0; i < gs.orbs.length; i += 16) {
    const p = toM(gs.orbs[i].x, gs.orbs[i].y);
    ctx.beginPath(); ctx.arc(p.x, p.y, 1, 0, Math.PI*2); ctx.fill();
  }

  // Power-ups
  for (const pu of gs.powerUps) {
    if (!pu.active) continue;
    const p = toM(pu.x, pu.y);
    ctx.fillStyle = PU_COLS[pu.type];
    ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI*2); ctx.fill();
  }

  // Snakes
  for (const s of gs.snakes) {
    if (!s.alive) continue;
    const p = toM(s.headX, s.headY);
    ctx.fillStyle = s.isPlayer ? "#FF9933" : s.colorLight;
    ctx.beginPath(); ctx.arc(p.x, p.y, s.isPlayer ? 3.5 : 2, 0, Math.PI*2); ctx.fill();
  }

  ctx.restore();
  // Border
  ctx.beginPath(); ctx.arc(cx, cy, mSz/2, 0, Math.PI*2);
  ctx.strokeStyle = `rgba(255,153,51,${0.3+0.1*Math.sin(tick*0.05)})`;
  ctx.lineWidth = 1.5; ctx.stroke();
}

// ─── HUD ──────────────────────────────────────────────────────────────────────
function drawHUD(ctx: CanvasRenderingContext2D, gs: GS, player: Snake|undefined, lv: LevelConfig, tick: number, effects: PUEffect[]) {
  // Leaderboard
  const alive = gs.snakes.filter(s => s.alive).sort((a,b) => b.segCount - a.segCount).slice(0, 5);
  const lbX = CW-122, lbH = alive.length*20 + 32;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.68)";
  rrect(ctx, lbX, 90, 118, lbH, 7); ctx.fill();
  ctx.strokeStyle = "rgba(255,153,51,0.28)"; ctx.lineWidth = 1;
  rrect(ctx, lbX, 90, 118, lbH, 7); ctx.stroke();
  ctx.font = "bold 9px 'DM Sans',sans-serif"; ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,215,0,0.9)"; ctx.fillText("⚡ LEADERS", lbX+8, 106);
  alive.forEach((s, i) => {
    ctx.fillStyle = s.isPlayer ? "#FF9933" : s.colorLight;
    ctx.font = `${s.isPlayer?"bold ":""}9.5px 'DM Sans',sans-serif`;
    ctx.fillText(`${i+1}. ${s.name.slice(0,8)}  ${Math.ceil(s.segCount)}`, lbX+8, 122+i*20);
  });
  ctx.restore();

  // Level progress bar
  if (player?.alive && lv.targetSegs < 9999) {
    const prog = Math.min(1, player.segCount / lv.targetSegs);
    const bx = 10, by = CH-22, bw = CW-20-96, bh = 10;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.62)"; rrect(ctx, bx, by, bw, bh, 5); ctx.fill();
    const bg = ctx.createLinearGradient(bx, 0, bx+bw, 0);
    bg.addColorStop(0, lv.borderGlow); bg.addColorStop(1, lv.borderCol);
    ctx.fillStyle = bg; rrect(ctx, bx, by, bw*prog, bh, 5); ctx.fill();
    ctx.font = "8px 'DM Sans',sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(`${Math.ceil(player.segCount)} / ${lv.targetSegs} to advance`, bx+bw/2, by+8);
    ctx.restore();
  }

  // Active power-up pills
  const now = Date.now();
  let ex = 10;
  for (const eff of effects) {
    if (eff.expiresAt < now) continue;
    const rem = Math.ceil((eff.expiresAt - now) / 1000);
    const col = PU_COLS[eff.type];
    ctx.save();
    ctx.fillStyle = col + "cc"; rrect(ctx, ex, CH-40, 56, 16, 8); ctx.fill();
    ctx.font = "bold 9px 'DM Sans',sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    ctx.fillText(`${PU_ICONS[eff.type]} ${rem}s`, ex+28, CH-28);
    ctx.restore(); ex += 62;
  }

  // Kill feed
  let ky = 50;
  const stale = gs.tick;
  for (let i = gs.killFeed.length-1; i >= 0; i--) {
    const kf = gs.killFeed[i];
    const age = stale - kf.t;
    if (age > 200) { gs.killFeed.splice(i, 1); continue; }
    const al = Math.max(0, 1 - age/160);
    ctx.save(); ctx.globalAlpha = al;
    ctx.font = "bold 10px 'DM Sans',sans-serif"; ctx.textAlign = "left";
    const tw = ctx.measureText(kf.text).width + 14;
    ctx.fillStyle = "rgba(0,0,0,0.6)"; rrect(ctx, 10, ky-13, tw, 16, 5); ctx.fill();
    ctx.fillStyle = kf.color; ctx.fillText(kf.text, 17, ky);
    ctx.restore(); ky += 19;
  }
}

// ─── WORLD ────────────────────────────────────────────────────────────────────
function drawWorld(ctx: CanvasRenderingContext2D, camX: number, camY: number, gs: GS, player: Snake|undefined, lv: LevelConfig, tick: number, effects: PUEffect[]) {
  // Background
  const bgG = ctx.createLinearGradient(0, 0, CW, CH);
  bgG.addColorStop(0, lv.bg[0]); bgG.addColorStop(1, lv.bg[1]);
  ctx.fillStyle = bgG; ctx.fillRect(0, 0, CW, CH);

  // Animated nebula blobs
  ctx.save(); ctx.globalAlpha = 0.022 + 0.008*Math.sin(tick*0.009);
  for (let i = 0; i < 3; i++) {
    const bx = CW*(0.18+i*0.32) + Math.sin(tick*0.003+i)*28;
    const by = CH*(0.28+i*0.18) + Math.cos(tick*0.004+i)*22;
    const nb = ctx.createRadialGradient(bx, by, 0, bx, by, 115);
    nb.addColorStop(0, lv.borderGlow); nb.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath(); ctx.arc(bx, by, 115, 0, Math.PI*2);
    ctx.fillStyle = nb; ctx.fill();
  }
  ctx.restore();

  // Grid dots
  const gSz = 55;
  const ox = ((-camX % gSz) + gSz) % gSz, oy = ((-camY % gSz) + gSz) % gSz;
  ctx.fillStyle = lv.gridCol;
  for (let gx = ox-gSz; gx < CW+gSz; gx += gSz)
    for (let gy = oy-gSz; gy < CH+gSz; gy += gSz) {
      ctx.beginPath(); ctx.arc(gx, gy, 1.5, 0, Math.PI*2); ctx.fill();
    }

  // Outside-world darkness
  const bx = -camX + CW/2, by = -camY + CH/2;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, CW, CH);
  ctx.arc(bx, by, lv.worldR, 0, Math.PI*2, true);
  ctx.fillStyle = "rgba(0,0,0,0.62)"; ctx.fill();
  ctx.restore();

  // Animated border ring
  const ba = 0.38 + 0.14*Math.sin(tick*0.04);
  ctx.save(); ctx.globalAlpha = ba;
  ctx.beginPath(); ctx.arc(bx, by, lv.worldR, 0, Math.PI*2);
  ctx.strokeStyle = lv.borderCol; ctx.lineWidth = 6;
  ctx.shadowColor = lv.borderGlow; ctx.shadowBlur = 22 + 8*Math.sin(tick*0.04);
  ctx.stroke();
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 22;
  ctx.strokeStyle = lv.borderGlow;
  ctx.stroke();
  ctx.restore(); ctx.lineWidth = 1; ctx.shadowBlur = 0;

  // Power-ups
  drawPUs(ctx, gs.powerUps, camX, camY, tick);

  // Orbs
  for (const orb of gs.orbs) {
    const sx = orb.x - camX + CW/2, sy = orb.y - camY + CH/2;
    if (sx < -18 || sx > CW+18 || sy < -18 || sy > CH+18) continue;
    orb.pulse = (orb.pulse + 0.055) % (Math.PI*2);
    const pr = orb.r * (0.88 + 0.12*Math.sin(orb.pulse));
    ctx.beginPath(); ctx.arc(sx, sy, pr, 0, Math.PI*2);
    ctx.fillStyle = orb.color; ctx.shadowColor = orb.color; ctx.shadowBlur = 10;
    ctx.fill(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(sx - pr*0.28, sy - pr*0.32, pr*0.3, 0, Math.PI*2);
    ctx.fillStyle = "rgba(255,255,255,0.65)"; ctx.fill();
  }

  // Particles
  tickParticles(ctx, gs.particles, camX, camY);

  // Snakes sorted: dead first, player on top
  const sorted = [...gs.snakes].sort((a, b) => {
    if (!a.alive && b.alive) return -1; if (a.alive && !b.alive) return 1;
    if (a.isPlayer) return 1; if (b.isPlayer) return -1; return 0;
  });
  for (const s of sorted) drawSnake(ctx, s, camX, camY, tick);

  // Player active-effect aura
  if (player?.alive) {
    const now = Date.now();
    for (const eff of effects) {
      if (eff.expiresAt < now) continue;
      const psx = player.headX - camX + CW/2, psy = player.headY - camY + CH/2;
      const col = PU_COLS[eff.type];
      ctx.save(); ctx.globalAlpha = 0.14 + 0.07*Math.sin(tick*0.1);
      ctx.beginPath(); ctx.arc(psx, psy, HEAD_R*2.6 + 5*Math.sin(tick*0.08), 0, Math.PI*2);
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      ctx.shadowColor = col; ctx.shadowBlur = 16;
      ctx.stroke(); ctx.restore();
    }
  }

  if (player?.alive) drawMinimap(ctx, gs, player, lv, tick);
  drawHUD(ctx, gs, player, lv, tick, effects);
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
type Phase = "levelSelect" | "playing" | "dead" | "levelComplete";

export default function SlitherGame() {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const rafRef       = useRef<number>(0);
  const gsRef        = useRef<GS | null>(null);
  const mouseRef     = useRef<Vec>({ x: CW/2, y: CH/2 });
  const boostRef     = useRef(false);
  const tickRef      = useRef(0);
  const lvRef        = useRef<LevelConfig>(LEVELS[0]);
  const effectsRef   = useRef<PUEffect[]>([]);

  const [phase,       setPhase]       = useState<Phase>("levelSelect");
  const [score,       setScore]       = useState(0);
  const [finalScore,  setFinalScore]  = useState(0);
  const [curLevel,    setCurLevel]    = useState(0);
  const [bests,       setBests]       = useState<number[]>([0,0,0,0,0]);
  const [nameInput,   setNameInput]   = useState("");
  const [showName,    setShowName]    = useState(false);
  const [pendingScore,setPendingScore]= useState(0);

  const startLevel = useCallback((idx: number) => {
    const lv = LEVELS[idx];
    lvRef.current = lv;
    effectsRef.current = [];
    tickRef.current = 0;

    const orbs: Orb[] = [];
    for (let i = 0; i < lv.foodCount; i++) orbs.push(makeOrb(lv.worldR));

    const powerUps: PowerUp[] = [];
    for (let i = 0; i < 7; i++) powerUps.push(makePU(lv.worldR));

    const snakes: Snake[] = [makeSnake(0, true, lv)];
    for (let i = 0; i < lv.aiCount; i++) snakes.push(makeSnake(i+1, false, lv));

    gsRef.current = { orbs, particles: [], powerUps, snakes, killFeed: [], tick: 0 };
    setScore(0); setCurLevel(idx); setPhase("playing");
  }, []);

  // ── Game loop ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let running = true;

    const loop = () => {
      if (!running) return;
      const gs = gsRef.current;
      if (!gs) {
        ctx.fillStyle = "#080820"; ctx.fillRect(0, 0, CW, CH);
        rafRef.current = requestAnimationFrame(loop); return;
      }

      const lv  = lvRef.current;
      tickRef.current++;
      gs.tick = tickRef.current;
      const t   = tickRef.current;
      const now = Date.now();
      const player = gs.snakes.find(s => s.isPlayer);

      // Player direction
      if (player?.alive) {
        const dx = mouseRef.current.x - CW/2, dy = mouseRef.current.y - CH/2;
        if (dx*dx + dy*dy > 25) player.targetAngle = Math.atan2(dy, dx);
        player.boosting = boostRef.current;
      }

      // Move snakes
      for (const snake of gs.snakes) {
        if (!snake.alive) continue;
        if (!snake.isPlayer) {
          snake.aiThink--;
          if (snake.aiThink <= 0) {
            thinkAI(snake, gs.snakes, gs.orbs, lv);
            snake.aiThink = 10 + Math.floor(Math.random()*16);
          }
        }
        stepSnake(snake, gs.orbs, gs.particles, lv);
      }

      // Magnet effect
      const hasMagnet = player?.alive && effectsRef.current.some(e => e.type==="magnet" && e.expiresAt>now);

      // Orb eating
      for (const snake of gs.snakes) {
        if (!snake.alive) continue;
        for (let i = gs.orbs.length-1; i >= 0; i--) {
          const o = gs.orbs[i];
          if (hasMagnet && snake.isPlayer) {
            const dd = d2(snake.headX, snake.headY, o.x, o.y);
            if (dd < 160*160) {
              const da = Math.atan2(snake.headY-o.y, snake.headX-o.x);
              o.x += Math.cos(da)*3.8; o.y += Math.sin(da)*3.8;
            }
          }
          const eatR = (HEAD_R + o.r + (hasMagnet && snake.isPlayer ? 18 : 0))**2;
          if (d2(snake.headX, snake.headY, o.x, o.y) < eatR) {
            snake.score   += SCORE_ORB * o.value;
            snake.segCount = Math.min(MAX_SEGS, snake.segCount + o.value*2);
            for (let p = 0; p < 5; p++) {
              gs.particles.push({
                x:o.x, y:o.y, vx:(Math.random()-.5)*5.5, vy:(Math.random()-.5)*5.5-1.5,
                life:15+Math.floor(Math.random()*10), maxLife:25,
                r:2+Math.random()*2.5, color:o.color, kind:"eat",
              });
            }
            gs.orbs.splice(i, 1); gs.orbs.push(makeOrb(lv.worldR));
            if (snake.isPlayer) setScore(snake.score);
          }
        }
      }

      // Power-up collection
      if (player?.alive) {
        for (const pu of gs.powerUps) {
          if (!pu.active) continue;
          if (d2(player.headX, player.headY, pu.x, pu.y) < (HEAD_R + pu.r)**2) {
            pu.active = false;
            effectsRef.current = effectsRef.current.filter(e => e.type !== pu.type);
            effectsRef.current.push({ type: pu.type, expiresAt: now + 8000 });
            setTimeout(() => { gs.powerUps.push(makePU(lv.worldR)); }, 14000);
          }
        }
      }

      // Collision
      const hasGhost  = player?.alive && effectsRef.current.some(e => e.type==="ghost"  && e.expiresAt>now);
      const hasShield = player?.alive && effectsRef.current.some(e => e.type==="shield" && e.expiresAt>now);
      const hasFreeze = player?.alive && effectsRef.current.some(e => e.type==="freeze" && e.expiresAt>now);

      for (const attacker of gs.snakes) {
        if (!attacker.alive) continue;
        for (const victim of gs.snakes) {
          if (!victim.alive || attacker === victim) continue;
          if (attacker.isPlayer && hasGhost) continue;
          if (hasFreeze && !victim.isPlayer && !attacker.isPlayer) continue;

          const hitR2 = (HEAD_R + SEG_R + 3)**2;
          let hit = false;
          for (const pt of victim.trail) {
            if (d2(attacker.headX, attacker.headY, pt.x, pt.y) < hitR2) { hit = true; break; }
          }
          if (!hit) continue;

          if (attacker.isPlayer && hasShield) {
            effectsRef.current = effectsRef.current.filter(e => e.type !== "shield"); continue;
          }

          attacker.alive = false;
          attacker.respawnAt = now + 3500;
          const dOrbs = makeDeathOrbs(attacker, lv.worldR);
          for (const o of dOrbs) gs.orbs.push(o);
          for (let p = 0; p < 22; p++) {
            gs.particles.push({
              x:attacker.headX, y:attacker.headY,
              vx:(Math.random()-.5)*9, vy:(Math.random()-.5)*9-2,
              life:32+Math.floor(Math.random()*22), maxLife:54,
              r:3+Math.random()*4.5, color:attacker.colorLight, kind:"death",
            });
          }
          victim.kills++;
          gs.killFeed.push({ text:`${victim.name} ate ${attacker.name}`, color:victim.colorLight, t:tickRef.current });

          if (attacker.isPlayer) {
            const fs = attacker.score;
            setFinalScore(fs); setPendingScore(fs);
            setBests(prev => { const u=[...prev]; u[curLevel]=Math.max(u[curLevel],fs); return u; });
            setPhase("dead");
          }
          break;
        }
      }

      // Respawn dead AI
      for (let i = 0; i < gs.snakes.length; i++) {
        const s = gs.snakes[i];
        if (!s.alive && !s.isPlayer && now >= s.respawnAt && s.respawnAt > 0) {
          gs.snakes[i] = makeSnake(i, false, lv);
        }
      }

      // Maintain orb count
      while (gs.orbs.length < lv.foodCount) gs.orbs.push(makeOrb(lv.worldR));

      // Level complete
      if (player?.alive && player.segCount >= lv.targetSegs && lv.targetSegs < 9999) {
        const fs = player.score;
        setFinalScore(fs); setPendingScore(fs);
        setBests(prev => { const u=[...prev]; u[curLevel]=Math.max(u[curLevel],fs); return u; });
        setPhase("levelComplete");
      }

      const camX = player?.alive ? player.headX : 0;
      const camY = player?.alive ? player.headY : 0;
      drawWorld(ctx, camX, camY, gs, player, lv, t, effectsRef.current);

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => { running = false; cancelAnimationFrame(rafRef.current); };
  }, [curLevel]);

  // ── Input ─────────────────────────────────────────────────────────────────
  const onMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    mouseRef.current = { x: (e.clientX-r.left)*(CW/r.width), y: (e.clientY-r.top)*(CH/r.height) };
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const r  = e.currentTarget.getBoundingClientRect();
    const tt = e.touches[0];
    mouseRef.current = { x: (tt.clientX-r.left)*(CW/r.width), y: (tt.clientY-r.top)*(CH/r.height) };
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => { if (["Space","ShiftLeft","ShiftRight"].includes(e.code)) { e.preventDefault(); boostRef.current = true; } };
    const ku = (e: KeyboardEvent) => { if (["Space","ShiftLeft","ShiftRight"].includes(e.code)) boostRef.current = false; };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup",   ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, []);

  const submitScore = useCallback(async () => {
    const name = nameInput.trim() || "Anonymous";
    try {
      await fetch("/api/scores", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ game:"slither", username:name, score:pendingScore }),
      });
    } catch { /* non-fatal */ }
    setShowName(false);
  }, [nameInput, pendingScore]);

  // ── Styles ────────────────────────────────────────────────────────────────
  const overlay: React.CSSProperties = {
    position:"absolute", inset:0, display:"flex", flexDirection:"column",
    alignItems:"center", justifyContent:"center",
    background:"rgba(0,0,0,0.9)", zIndex:10, fontFamily:"'DM Sans',sans-serif",
  };
  const btn = (bg = "linear-gradient(135deg,#FF9933,#CC6600)", extra: React.CSSProperties = {}): React.CSSProperties => ({
    background:bg, border:"none", borderRadius:10, padding:"11px 26px",
    color:"#fff", fontSize:15, fontWeight:700, cursor:"pointer",
    fontFamily:"'DM Sans',sans-serif", ...extra,
  });

  return (
    <GameWrapper gameSlug="slither" title="Slither" score={score}
      onRestart={() => startLevel(curLevel)} mobileHintText="Drag to steer · Tap BOOST">
      <div className="relative flex flex-col items-center justify-center w-full h-full" style={{ background:"#080820" }}>

        <canvas
          ref={canvasRef} width={CW} height={CH}
          style={{ display:"block", maxWidth:"100%", maxHeight:"calc(100dvh - 56px - 8px)", cursor:"crosshair", touchAction:"none" }}
          onMouseMove={onMouseMove}
          onMouseDown={() => { boostRef.current = true; }}
          onMouseUp={()   => { boostRef.current = false; }}
          onTouchMove={onTouchMove}
          onTouchStart={e => {
            e.preventDefault();
            const r = e.currentTarget.getBoundingClientRect();
            const tt = e.touches[0];
            mouseRef.current = { x:(tt.clientX-r.left)*(CW/r.width), y:(tt.clientY-r.top)*(CH/r.height) };
          }}
        />

        {/* Mobile boost */}
        {phase === "playing" && (
          <button
            onTouchStart={e => { e.preventDefault(); boostRef.current = true; }}
            onTouchEnd={() => { boostRef.current = false; }}
            style={{ position:"absolute", bottom:20, right:16, width:68, height:68, borderRadius:"50%",
              background:"linear-gradient(135deg,#FF9933,#CC6600)", border:"2px solid rgba(255,153,51,0.55)",
              color:"#fff", fontSize:12, fontWeight:800, fontFamily:"'DM Sans',sans-serif",
              zIndex:5, cursor:"pointer", boxShadow:"0 0 22px rgba(255,153,51,0.5)" }}>
            BOOST
          </button>
        )}

        {/* ── Level Select ─────────────────────────────────────────────── */}
        {phase === "levelSelect" && (
          <div style={overlay}>
            <div style={{ fontSize:54 }}>🐍</div>
            <div style={{ color:"#FF9933", fontSize:30, fontWeight:800, textShadow:"0 0 22px rgba(255,153,51,0.7)", marginTop:6 }}>
              SLITHER
            </div>
            <div style={{ color:"rgba(255,255,255,0.45)", fontSize:13, marginBottom:22 }}>
              Choose your arena
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:10, width:292 }}>
              {LEVELS.map((lv, i) => (
                <button key={lv.id} onClick={() => startLevel(i)}
                  style={{ background:`linear-gradient(135deg,${lv.bg[0]},${lv.bg[1]})`,
                    border:`1px solid ${lv.borderCol}`, borderRadius:10, padding:"10px 14px",
                    display:"flex", alignItems:"center", justifyContent:"space-between",
                    cursor:"pointer", boxShadow:`0 0 14px ${lv.borderGlow}44`,
                    transition:"transform 0.12s" }}
                  onMouseEnter={e => { e.currentTarget.style.transform = "scale(1.025)"; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = "scale(1)"; }}>
                  <div style={{ textAlign:"left" }}>
                    <div style={{ color:lv.borderGlow, fontWeight:700, fontSize:13.5, fontFamily:"'DM Sans',sans-serif" }}>
                      Level {lv.id}: {lv.name}
                    </div>
                    <div style={{ color:"rgba(255,255,255,0.5)", fontSize:11, marginTop:2, fontFamily:"'DM Sans',sans-serif" }}>
                      {lv.subtitle} · {lv.aiCount} opponents · ×{lv.speedMult}
                    </div>
                  </div>
                  {bests[i] > 0 && (
                    <div style={{ color:"rgba(255,215,0,0.85)", fontSize:11, textAlign:"right", fontFamily:"'DM Sans',sans-serif" }}>
                      Best<br />{bests[i].toLocaleString()}
                    </div>
                  )}
                </button>
              ))}
            </div>
            <div style={{ color:"rgba(255,255,255,0.28)", fontSize:11, marginTop:18, textAlign:"center" }}>
              Mouse / drag to steer · Space / Hold to boost
            </div>
          </div>
        )}

        {/* ── Dead ─────────────────────────────────────────────────────── */}
        {phase === "dead" && (
          <div style={overlay}>
            <div style={{ fontSize:52 }}>💀</div>
            <div style={{ color:"#FF3355", fontSize:26, fontWeight:800, marginTop:8, textShadow:"0 0 18px rgba(255,51,85,0.7)" }}>
              You were eaten!
            </div>
            <div style={{ color:"#FF9933", fontSize:20, fontWeight:600, marginTop:8 }}>
              Score: {finalScore.toLocaleString()}
            </div>
            {!showName ? (
              <div style={{ display:"flex", gap:12, marginTop:22 }}>
                <button style={btn()} onClick={() => setShowName(true)}>Submit Score</button>
                <button style={btn("rgba(255,255,255,0.1)", { border:"1px solid rgba(255,255,255,0.2)", fontWeight:500 })}
                  onClick={() => startLevel(curLevel)}>Retry</button>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:10, marginTop:18 }}>
                <input type="text" placeholder="Your name" value={nameInput}
                  onChange={e => setNameInput(e.target.value)} maxLength={20}
                  style={{ background:"rgba(255,255,255,0.1)", border:"1px solid rgba(255,153,51,0.5)",
                    borderRadius:8, padding:"8px 14px", color:"#fff", fontSize:14,
                    fontFamily:"'DM Sans',sans-serif", outline:"none", width:200, textAlign:"center" }} />
                <button style={btn()} onClick={submitScore}>Submit</button>
              </div>
            )}
            <button onClick={() => { gsRef.current=null; setPhase("levelSelect"); setShowName(false); }}
              style={{ marginTop:14, background:"transparent", border:"none", color:"rgba(255,255,255,0.38)", fontSize:13, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
              ← Level Select
            </button>
          </div>
        )}

        {/* ── Level Complete ────────────────────────────────────────────── */}
        {phase === "levelComplete" && (
          <div style={overlay}>
            <div style={{ fontSize:52 }}>🏆</div>
            <div style={{ color:"#FFD700", fontSize:26, fontWeight:800, marginTop:8, textShadow:"0 0 22px rgba(255,215,0,0.7)" }}>
              Level Complete!
            </div>
            <div style={{ color:lvRef.current.borderGlow, fontSize:16, fontWeight:600, marginTop:4 }}>
              {lvRef.current.name}
            </div>
            <div style={{ color:"#FF9933", fontSize:20, marginTop:8 }}>
              Score: {finalScore.toLocaleString()}
            </div>
            <div style={{ display:"flex", gap:12, marginTop:24 }}>
              {curLevel < LEVELS.length - 1 && (
                <button style={btn("linear-gradient(135deg,#FFD700,#FF9933)", { color:"#111" })}
                  onClick={() => startLevel(curLevel + 1)}>
                  Next Level →
                </button>
              )}
              <button style={btn("rgba(255,255,255,0.1)", { border:"1px solid rgba(255,255,255,0.2)", fontWeight:500 })}
                onClick={() => startLevel(curLevel)}>
                Replay
              </button>
            </div>
            <button onClick={() => { gsRef.current=null; setPhase("levelSelect"); }}
              style={{ marginTop:14, background:"transparent", border:"none", color:"rgba(255,255,255,0.38)", fontSize:13, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
              ← Level Select
            </button>
          </div>
        )}

      </div>
    </GameWrapper>
  );
}
