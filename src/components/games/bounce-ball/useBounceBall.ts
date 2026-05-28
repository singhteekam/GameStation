"use client";

import { useRef, useState, useCallback } from "react";
import type { BallState, PaddleState, Brick, BallTrailPoint, Star, Particle, GameState } from "@/types";
import { CANVAS_W, CANVAS_H, BALL_R, BRICK_H, BRICK_GAP, BRICK_COLS, levels } from "./levels";
import { emitBurst, updateParticles } from "@/lib/particleSystem";
import { audioManager } from "@/lib/audioManager";

const PADDLE_H   = 14;
const PADDLE_Y   = CANVAS_H - 55;  // more bottom clearance so paddle is clearly visible
const STAR_COUNT = 60;
const TRAIL_LEN  = 12;

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function makeBricks(levelIndex: number): Brick[] {
  const level  = levels[levelIndex];
  const brickW = (CANVAS_W - (BRICK_COLS + 1) * BRICK_GAP) / BRICK_COLS;
  const bricks: Brick[] = [];
  const offsetX = BRICK_GAP;
  const offsetY = 60;

  for (let row = 0; row < level.rows; row++) {
    const hp    = level.hpPerRow[row] ?? 1;
    const color = level.rowColors[row] ?? "#FF9933";
    for (let col = 0; col < BRICK_COLS; col++) {
      bricks.push({
        x: offsetX + col * (brickW + BRICK_GAP),
        y: offsetY + row * (BRICK_H + BRICK_GAP),
        width: brickW,
        height: BRICK_H,
        hp,
        maxHp: hp,
        color,
        alive: true,
        shakeOffset: 0,
        shakeFrames: 0,
      });
    }
  }
  return bricks;
}

function makeStars(): Star[] {
  return Array.from({ length: STAR_COUNT }, (_, i) => ({
    x: Math.random() * CANVAS_W,
    y: Math.random() * CANVAS_H,
    r: Math.random() * 1.5 + 0.3,
    phase: (i / STAR_COUNT) * Math.PI * 2,
    speed: 0.02 + Math.random() * 0.03,
  }));
}

export interface BounceBallRefs {
  gameState:    React.MutableRefObject<GameState>;
  ballRef:      React.MutableRefObject<BallState>;
  paddleRef:    React.MutableRefObject<PaddleState>;
  bricksRef:    React.MutableRefObject<Brick[]>;
  scoreRef:     React.MutableRefObject<number>;
  livesRef:     React.MutableRefObject<number>;
  levelRef:     React.MutableRefObject<number>;
  particlesRef: React.MutableRefObject<Particle[]>;
  trailRef:     React.MutableRefObject<BallTrailPoint[]>;
  starsRef:     React.MutableRefObject<Star[]>;
  shakeRef:     React.MutableRefObject<number>;
  frameRef:     React.MutableRefObject<number>;
}

export interface BounceBallActions {
  startLevel: (levelIndex: number) => void;
  launchBall: () => void;
  handleMouseMove: (canvasX: number) => void;
  handleTouchMove:  (canvasX: number) => void;
  movePaddle: (dir: -1 | 1) => void;
  tick: (dt: number) => { stateChanged: GameState | null };
  resetGame: () => void;
}

export function useBounceBall(): { refs: BounceBallRefs; actions: BounceBallActions } {
  // All game state in refs — never in React state (avoids re-renders mid-loop)
  const gameState    = useRef<GameState>("menu");
  const ballRef      = useRef<BallState>({ x: 0, y: 0, vx: 0, vy: 0, launched: false });
  const paddleRef    = useRef<PaddleState>({ x: 0, targetX: 0, width: 90 });
  const bricksRef    = useRef<Brick[]>([]);
  const scoreRef     = useRef<number>(0);
  const livesRef     = useRef<number>(3);
  const levelRef     = useRef<number>(0);
  const particlesRef = useRef<Particle[]>([]);
  const trailRef     = useRef<BallTrailPoint[]>([]);
  const starsRef     = useRef<Star[]>(makeStars());
  const shakeRef     = useRef<number>(0);
  const frameRef     = useRef<number>(0);

  const startLevel = useCallback((levelIndex: number) => {
    const level = levels[levelIndex];
    levelRef.current     = levelIndex;
    bricksRef.current    = makeBricks(levelIndex);
    particlesRef.current = [];
    trailRef.current     = [];
    shakeRef.current     = 0;

    // Place paddle in center
    const padW = level.paddleWidth;
    paddleRef.current = {
      x: CANVAS_W / 2 - padW / 2,
      targetX: CANVAS_W / 2 - padW / 2,
      width: padW,
    };

    // Ball sits on paddle
    ballRef.current = {
      x: CANVAS_W / 2,
      y: PADDLE_Y - BALL_R,
      vx: 0,
      vy: 0,
      launched: false,
    };

    gameState.current = "playing";
  }, []);

  const launchBall = useCallback(() => {
    if (gameState.current !== "playing") return;
    const ball = ballRef.current;
    if (ball.launched) return;

    const level = levels[levelRef.current];
    const angle  = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    const launch = level.ballSpeed * 0.70;   // start gentle, ramps as bricks fall
    ball.vx      = launch * Math.cos(angle);
    ball.vy      = launch * Math.sin(angle);
    ball.launched = true;
  }, []);

  const handleMouseMove = useCallback((canvasX: number) => {
    const padW = paddleRef.current.width;
    paddleRef.current.targetX = clamp(canvasX - padW / 2, 0, CANVAS_W - padW);
  }, []);

  const handleTouchMove = useCallback((canvasX: number) => {
    handleMouseMove(canvasX);
  }, [handleMouseMove]);

  const movePaddle = useCallback((dir: -1 | 1) => {
    const pad = paddleRef.current;
    pad.targetX = clamp(pad.targetX + dir * 25, 0, CANVAS_W - pad.width);
  }, []);

  const tick = useCallback((dt: number): { stateChanged: GameState | null } => {
    if (gameState.current !== "playing") return { stateChanged: null };

    frameRef.current++;
    const ball  = ballRef.current;
    const pad   = paddleRef.current;
    const level = levels[levelRef.current];

    // ── Dynamic speed target: 70 % at level start → 100 % when all bricks gone
    const totalBricks   = bricksRef.current.length;
    const clearedBricks = bricksRef.current.filter((b) => !b.alive).length;
    const clearRatio    = totalBricks > 0 ? clearedBricks / totalBricks : 0;
    const dynamicTarget = level.ballSpeed * (0.70 + 0.30 * clearRatio);

    // ── Smooth paddle lerp ──────────────────────────────────────
    pad.x += (pad.targetX - pad.x) * 0.18;

    // ── Advance star twinkle ──────────────────────────────────────
    for (const s of starsRef.current) {
      s.phase += s.speed;
    }

    // ── Update particles ─────────────────────────────────────────
    particlesRef.current = updateParticles(particlesRef.current);

    // ── Shake decay ───────────────────────────────────────────────
    if (shakeRef.current > 0) shakeRef.current--;

    if (!ball.launched) {
      // Ball rides on paddle before launch
      ball.x = pad.x + pad.width / 2;
      ball.y = PADDLE_Y - BALL_R;
      return { stateChanged: null };
    }

    // ── Move ball ─────────────────────────────────────────────────
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    // Softly nudge toward dynamic target (prevents drift, ensures gradual ramp)
    if (Math.abs(speed - dynamicTarget) > 0.05) {
      const ratio = dynamicTarget / speed;
      const lerp  = 0.015;
      ball.vx *= ratio * lerp + (1 - lerp);
      ball.vy *= ratio * lerp + (1 - lerp);
    }

    ball.x += ball.vx;
    ball.y += ball.vy;

    // Store trail
    trailRef.current.unshift({ x: ball.x, y: ball.y });
    if (trailRef.current.length > TRAIL_LEN) trailRef.current.pop();

    // ── Wall collisions ───────────────────────────────────────────
    if (ball.x - BALL_R < 0) {
      ball.x = BALL_R;
      ball.vx = Math.abs(ball.vx);
      audioManager?.play("wallHit");
    }
    if (ball.x + BALL_R > CANVAS_W) {
      ball.x = CANVAS_W - BALL_R;
      ball.vx = -Math.abs(ball.vx);
      audioManager?.play("wallHit");
    }
    if (ball.y - BALL_R < 0) {
      ball.y = BALL_R;
      ball.vy = Math.abs(ball.vy);
      audioManager?.play("wallHit");
    }

    // ── Ball falls off bottom ─────────────────────────────────────
    if (ball.y - BALL_R > CANVAS_H) {
      livesRef.current--;
      shakeRef.current = 8;
      audioManager?.play("lifeLost");

      if (livesRef.current <= 0) {
        gameState.current = "gameOver";
        return { stateChanged: "gameOver" };
      }

      // Reset ball to paddle
      ball.x = pad.x + pad.width / 2;
      ball.y = PADDLE_Y - BALL_R;
      ball.vx = 0;
      ball.vy = 0;
      ball.launched = false;
      trailRef.current = [];
      return { stateChanged: null };
    }

    // ── Paddle collision ──────────────────────────────────────────
    const padLeft  = pad.x;
    const padRight = pad.x + pad.width;
    const padTop   = PADDLE_Y;

    if (
      ball.vy > 0 &&
      ball.y + BALL_R >= padTop &&
      ball.y + BALL_R <= padTop + PADDLE_H + Math.abs(ball.vy) &&
      ball.x >= padLeft - BALL_R &&
      ball.x <= padRight + BALL_R
    ) {
      ball.y = padTop - BALL_R;
      const hitPos = (ball.x - padLeft) / pad.width; // 0..1
      const angle  = (hitPos - 0.5) * 2.4;           // -1.2..+1.2 rad
      const sp     = Math.sqrt(ball.vx ** 2 + ball.vy ** 2);
      ball.vx = sp * Math.sin(angle);
      ball.vy = -sp * Math.cos(angle);
      audioManager?.play("paddleHit");

      emitBurst(particlesRef.current, ball.x, padTop, level.ballColor, 6, 2);
    }

    // ── Brick collisions (AABB + circle) ─────────────────────────
    let levelCleared = true;

    for (const brick of bricksRef.current) {
      if (!brick.alive) continue;
      levelCleared = false;

      const nearX = clamp(ball.x, brick.x, brick.x + brick.width);
      const nearY = clamp(ball.y, brick.y, brick.y + brick.height);
      const dx    = ball.x - nearX;
      const dy    = ball.y - nearY;

      if (dx * dx + dy * dy >= BALL_R * BALL_R) continue;

      // Hit!
      brick.hp--;
      brick.shakeFrames = 4;

      const pointsPerHit = brick.maxHp === 1 ? 10 : brick.maxHp === 2 ? 30 : 50;
      scoreRef.current += pointsPerHit;

      if (brick.hp <= 0) {
        brick.alive = false;
        emitBurst(particlesRef.current, brick.x + brick.width / 2, brick.y + brick.height / 2, brick.color, 12, 3);
        audioManager?.play("brickBreak");
      } else {
        emitBurst(particlesRef.current, nearX, nearY, brick.color, 5, 2);
        audioManager?.play("brickHit");
      }

      // Determine which face was hit to bounce correctly
      const overlapLeft   = ball.x + BALL_R - brick.x;
      const overlapRight  = brick.x + brick.width - (ball.x - BALL_R);
      const overlapTop    = ball.y + BALL_R - brick.y;
      const overlapBottom = brick.y + brick.height - (ball.y - BALL_R);

      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

      if (minOverlap === overlapTop || minOverlap === overlapBottom) {
        ball.vy = -ball.vy;
      } else {
        ball.vx = -ball.vx;
      }

      break; // Only one brick per frame to avoid tunnelling
    }

    // Update brick shake
    for (const brick of bricksRef.current) {
      if (brick.shakeFrames > 0) {
        brick.shakeOffset = (Math.random() - 0.5) * 4;
        brick.shakeFrames--;
      } else {
        brick.shakeOffset = 0;
      }
    }

    // ── Level complete ────────────────────────────────────────────
    if (levelCleared || bricksRef.current.filter((b) => b.alive).length === 0) {
      const bonus = 500 * (levelRef.current + 1);
      scoreRef.current += bonus;

      if (levelRef.current >= levels.length - 1) {
        gameState.current = "victory";
        return { stateChanged: "victory" };
      }

      gameState.current = "levelComplete";
      return { stateChanged: "levelComplete" };
    }

    return { stateChanged: null };
  }, []);

  const resetGame = useCallback(() => {
    scoreRef.current     = 0;
    livesRef.current     = 3;
    levelRef.current     = 0;
    particlesRef.current = [];
    trailRef.current     = [];
    starsRef.current     = makeStars();
    gameState.current    = "menu";
  }, []);

  return {
    refs: { gameState, ballRef, paddleRef, bricksRef, scoreRef, livesRef, levelRef, particlesRef, trailRef, starsRef, shakeRef, frameRef },
    actions: { startLevel, launchBall, handleMouseMove, handleTouchMove, movePaddle, tick, resetGame },
  };
}

export { PADDLE_H, PADDLE_Y };
