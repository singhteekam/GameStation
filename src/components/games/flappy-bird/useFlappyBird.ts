"use client";

// Ported from he-is-talha/html-css-javascript-games Flappy Bird
// Original: FPS=40, gravity=1, jump=-10, pipe_speed=-2
// Adapted: RAF loop, drawn with canvas API (no image assets), infinite pipe spawning

import { useRef, useCallback } from "react";
import { audioManager } from "@/lib/audioManager";

export const CW          = 400;
export const CH          = 580;
export const GROUND_H    = 80;
export const BIRD_R      = 16;
export const PIPE_W      = 58;
export const PIPE_GAP    = 145;  // same opening as original (140)

// Original ran at 40 fps; scale physics so 60-fps RAF feels equivalent
const GRAVITY      = 0.5;        // 1 * (40/60)² ≈ 0.44 → 0.5 feels right
const JUMP_V       = -7.5;       // -10 * (40/60) → gentler arc at 60 fps
const MAX_FALL     = 8;          // cap terminal velocity
const BASE_SPEED   = 1.8;        // original 2 px/frame at 40 fps ≈ 1.33 at 60 fps
const SPAWN_EVERY  = 100;        // frames between pipe spawns (slightly longer gaps)

export type FlappyPhase = "prestart" | "running" | "over";

export interface PipeObj {
  x: number;
  gapY: number;   // centre of opening
  passed: boolean;
}

export interface FlappyState {
  phase:      FlappyPhase;
  birdY:      number;
  birdVY:     number;
  birdAngle:  number;   // degrees (matches original tilt logic)
  pipes:      PipeObj[];
  score:      number;
  bestScore:  number;
  groundOff:  number;   // scrolling ground offset
}

export function useFlappyBird() {
  const stateRef = useRef<FlappyState>({
    phase: "prestart",
    birdY: CH / 2, birdVY: 0, birdAngle: 0,
    pipes: [], score: 0, bestScore: 0, groundOff: 0,
  });
  const frameRef    = useRef(0);
  const lastInputTs = useRef(0);   // cooldown to prevent double-flap on tap+click

  const reset = useCallback(() => {
    const s = stateRef.current;
    s.phase     = "running";
    s.birdY     = CH / 2;
    s.birdVY    = 0;
    s.birdAngle = 0;
    s.pipes     = [];
    s.score     = 0;
    s.groundOff = 0;
    frameRef.current = 0;
  }, []);

  // Space / tap / click → flap  (150 ms cooldown prevents double-fire on touch→click)
  const doInput = useCallback(() => {
    const now = Date.now();
    if (now - lastInputTs.current < 150) return;
    lastInputTs.current = now;
    const s = stateRef.current;
    if (s.phase === "prestart") { reset(); return; }
    if (s.phase === "running")  { s.birdVY = JUMP_V; s.birdAngle = -15; audioManager?.play("paddleHit"); return; }
    if (s.phase === "over")     { reset(); }
  }, [reset]);

  const tick = useCallback(() => {
    frameRef.current++;
    const s = stateRef.current;
    const f = frameRef.current;
    if (s.phase !== "running") return;

    // ── Bird physics (original logic) ────────────────────────────────────────
    if (s.birdVY < MAX_FALL) s.birdVY += GRAVITY;
    s.birdY += s.birdVY;

    // Tilt (same as original)
    if (s.birdVY < 0)      s.birdAngle = -15;
    else if (s.birdAngle < 70) s.birdAngle += 4;

    // Ground / ceiling
    if (s.birdY + BIRD_R >= CH - GROUND_H) {
      s.birdY = CH - GROUND_H - BIRD_R;
      s.phase = "over";
      s.bestScore = Math.max(s.bestScore, s.score);
      audioManager?.play("lifeLost");
      return;
    }
    if (s.birdY - BIRD_R <= 0) {
      s.birdY  = BIRD_R;
      s.birdVY = Math.abs(s.birdVY) * 0.3;
    }

    // Scrolling ground offset
    const speed = BASE_SPEED + s.score * 0.06;
    s.groundOff = (s.groundOff - speed + 200) % 200;

    // ── Spawn pipe ────────────────────────────────────────────────────────────
    if (f % SPAWN_EVERY === 0) {
      const gapY = 140 + Math.random() * (CH - GROUND_H - 280);
      s.pipes.push({ x: CW + 20, gapY, passed: false });
    }

    // ── Update pipes ──────────────────────────────────────────────────────────
    for (const pipe of s.pipes) {
      pipe.x -= speed;

      // Score (bird clears right edge of pipe)
      if (!pipe.passed && pipe.x + PIPE_W < 100 - BIRD_R) {
        pipe.passed = true;
        s.score++;
        audioManager?.play("brickBreak");
      }

      // Collision (circle vs rect, same as original ImagesTouching but exact)
      const bx = 100, by = s.birdY, br = BIRD_R - 3;
      const pipeLeft = pipe.x, pipeRight = pipe.x + PIPE_W;
      const topBot   = pipe.gapY - PIPE_GAP / 2;
      const botTop   = pipe.gapY + PIPE_GAP / 2;

      if (bx + br > pipeLeft && bx - br < pipeRight) {
        // Within X range of pipe
        if (by - br < topBot || by + br > botTop) {
          s.phase     = "over";
          s.bestScore = Math.max(s.bestScore, s.score);
          audioManager?.play("lifeLost");
          return;
        }
      }
    }

    s.pipes = s.pipes.filter((p) => p.x > -PIPE_W - 20);
  }, []);

  return { stateRef, frameRef, tick, doInput };
}
