"use client";

// Ported from he-is-talha/html-css-javascript-games Ping Pong
// Original: two-player (W/S + arrows). Adapted: left=player, right=AI
// jQuery modal removed → React overlay. Ball/paddle physics unchanged.

import { useRef, useCallback } from "react";
import { audioManager } from "@/lib/audioManager";

export const CW = 600;
export const CH = 400;

const BALL_RADIUS   = 10;
const PADDLE_H      = 80;
const PADDLE_W      = 10;
const PADDLE_SPEED  = 6;
const INIT_BALL_SPD = 2.8;   // gentle start (was 5 — felt too fast)
const SPD_STEP      = 0.25;  // added per paddle hit (additive, more predictable than ×1.05)
const MAX_BALL_SPD  = 9;     // hard cap (~60% of old 14)
const MAX_SCORE     = 7;
const AI_SPEED      = 3.2;

export type PPPhase = "menu" | "playing" | "over";

export interface PPState {
  phase:       PPPhase;
  ballX:       number;
  ballY:       number;
  ballSX:      number;   // original: ballSpeedX
  ballSY:      number;   // original: ballSpeedY
  leftPadY:    number;
  rightPadY:   number;
  leftScore:   number;   // player
  rightScore:  number;   // AI
  winner:      "player" | "ai" | null;
}

export interface PPInput {
  up: boolean; down: boolean;
}

export function usePingPong() {
  const stateRef = useRef<PPState>({
    phase: "menu",
    ballX: CW / 2, ballY: CH / 2,
    ballSX: INIT_BALL_SPD, ballSY: INIT_BALL_SPD,
    leftPadY: CH / 2 - PADDLE_H / 2,
    rightPadY: CH / 2 - PADDLE_H / 2,
    leftScore: 0, rightScore: 0,
    winner: null,
  });

  // ── Reset ball (original reset()) ─────────────────────────────────────────
  function resetBall(s: PPState) {
    s.ballX  = CW / 2;
    s.ballY  = CH / 2;
    s.ballSX = -s.ballSX;                           // original: flip X
    s.ballSY = Math.random() * 10 - 5;              // original: random Y
  }

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.phase      = "playing";
    s.ballX      = CW / 2; s.ballY = CH / 2;
    s.ballSX     = INIT_BALL_SPD; s.ballSY = INIT_BALL_SPD;
    s.leftPadY   = CH / 2 - PADDLE_H / 2;
    s.rightPadY  = CH / 2 - PADDLE_H / 2;
    s.leftScore  = 0; s.rightScore = 0;
    s.winner     = null;
  }, []);

  const tick = useCallback((input: PPInput) => {
    const s = stateRef.current;
    if (s.phase !== "playing") return;

    // ── Player paddle (original: W/S keys for left player) ────────────────
    if (input.up && s.leftPadY > 0)
      s.leftPadY -= PADDLE_SPEED;
    if (input.down && s.leftPadY + PADDLE_H < CH)
      s.leftPadY += PADDLE_SPEED;

    // ── AI paddle (replaces arrow-key right player) ────────────────────────
    const aiTarget = s.ballSX > 0                       // ball moving toward AI
      ? s.ballY - PADDLE_H / 2                          // track ball
      : CH / 2 - PADDLE_H / 2;                          // return to centre when ball away
    const diff = aiTarget - s.rightPadY;
    s.rightPadY += Math.sign(diff) * Math.min(Math.abs(diff), AI_SPEED);
    s.rightPadY  = Math.max(0, Math.min(CH - PADDLE_H, s.rightPadY));

    // ── Ball movement ──────────────────────────────────────────────────────
    s.ballX += s.ballSX;
    s.ballY += s.ballSY;

    // Top / bottom bounce
    if (s.ballY - BALL_RADIUS < 0 || s.ballY + BALL_RADIUS > CH) {
      s.ballSY = -s.ballSY;
      audioManager?.play("wallHit");
    }

    // Left paddle collision
    if (
      s.ballX - BALL_RADIUS < PADDLE_W &&
      s.ballY > s.leftPadY &&
      s.ballY < s.leftPadY + PADDLE_H
    ) {
      const spd = Math.min(Math.abs(s.ballSX) + SPD_STEP, MAX_BALL_SPD);
      s.ballSX  = spd;
      audioManager?.play("paddleHit");
    }

    // Right paddle collision
    if (
      s.ballX + BALL_RADIUS > CW - PADDLE_W &&
      s.ballY > s.rightPadY &&
      s.ballY < s.rightPadY + PADDLE_H
    ) {
      const spd = Math.min(Math.abs(s.ballSX) + SPD_STEP, MAX_BALL_SPD);
      s.ballSX  = -spd;
      audioManager?.play("paddleHit");
    }

    // ── Scoring (original: ballX < 0 → right scores; ballX > CW → left scores) ──
    if (s.ballX < 0) {
      s.rightScore++;
      audioManager?.play("lifeLost");
      if (s.rightScore >= MAX_SCORE) { s.phase = "over"; s.winner = "ai"; return; }
      resetBall(s);
    } else if (s.ballX > CW) {
      s.leftScore++;
      audioManager?.play("brickBreak");
      if (s.leftScore >= MAX_SCORE) { s.phase = "over"; s.winner = "player"; return; }
      resetBall(s);
    }
  }, []);

  return { stateRef, tick, startGame,
    BALL_RADIUS, PADDLE_H, PADDLE_W, MAX_SCORE };
}

// ─── Portrait mode (mobile) ───────────────────────────────────────────────────
// Canvas is vertical; player paddle is at BOTTOM, AI at TOP.
// Player drags finger horizontally to move the blue paddle.

export const PW             = 360;
export const PH             = 580;
export const HPAD_W         = 84;          // horizontal paddle width
export const HPAD_H         = 13;          // horizontal paddle height
export const HBALL_R        = 10;
export const PORTRAIT_BOT_Y = PH - 52;    // top edge of player (bottom) paddle  → 528
export const PORTRAIT_TOP_Y = 39;         // top edge of AI (top) paddle

const H_INIT_SPD  = 2.8;   // gentle start (was 4.5)
const H_SPD_STEP  = 0.2;   // additive per hit
const H_MAX_SPD   = 8;     // hard cap (was 13)
const H_AI_SPD    = 2.8;
const H_MAX_SCORE = 7;

export interface PPPortraitState {
  phase:       PPPhase;
  ballX:       number;
  ballY:       number;
  ballSX:      number;
  ballSY:      number;
  bottomPadX:  number;  // player (blue) paddle left edge
  topPadX:     number;  // AI (orange) paddle left edge
  playerScore: number;
  aiScore:     number;
  winner:      "player" | "ai" | null;
}

export function usePingPongPortrait() {
  const stateRef = useRef<PPPortraitState>({
    phase: "menu",
    ballX: PW / 2, ballY: PH / 2,
    ballSX: 1.5, ballSY: H_INIT_SPD,
    bottomPadX: PW / 2 - HPAD_W / 2,
    topPadX:    PW / 2 - HPAD_W / 2,
    playerScore: 0, aiScore: 0, winner: null,
  });

  function resetBall(s: PPPortraitState) {
    s.ballX  = PW / 2; s.ballY = PH / 2;
    s.ballSY = -s.ballSY;                          // serve toward last scorer
    s.ballSX = (Math.random() - 0.5) * 4;
  }

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.phase      = "playing";
    s.ballX      = PW / 2;   s.ballY    = PH / 2;
    s.ballSX     = 1.5;      s.ballSY   = H_INIT_SPD;
    s.bottomPadX = PW / 2 - HPAD_W / 2;
    s.topPadX    = PW / 2 - HPAD_W / 2;
    s.playerScore = 0; s.aiScore = 0; s.winner = null;
  }, []);

  const tick = useCallback((fingerX: number | null) => {
    const s = stateRef.current;
    if (s.phase !== "playing") return;

    // ── Player paddle: snap to finger ────────────────────────────────────────
    if (fingerX !== null) {
      s.bottomPadX = Math.max(0, Math.min(PW - HPAD_W, fingerX - HPAD_W / 2));
    }

    // ── AI paddle: tracks ball when ball moving toward it ─────────────────────
    const aiTarget = s.ballSY < 0 ? s.ballX - HPAD_W / 2 : PW / 2 - HPAD_W / 2;
    const aiDiff   = aiTarget - s.topPadX;
    s.topPadX += Math.sign(aiDiff) * Math.min(Math.abs(aiDiff), H_AI_SPD);
    s.topPadX  = Math.max(0, Math.min(PW - HPAD_W, s.topPadX));

    // ── Ball movement ─────────────────────────────────────────────────────────
    s.ballX += s.ballSX;
    s.ballY += s.ballSY;

    // Left / right wall bounce
    if (s.ballX - HBALL_R < 0)  { s.ballX = HBALL_R;          s.ballSX =  Math.abs(s.ballSX); audioManager?.play("wallHit"); }
    if (s.ballX + HBALL_R > PW) { s.ballX = PW - HBALL_R;     s.ballSX = -Math.abs(s.ballSX); audioManager?.play("wallHit"); }

    // ── Bottom paddle (player) collision ──────────────────────────────────────
    const inBotY = s.ballSY > 0 &&
                   s.ballY + HBALL_R >= PORTRAIT_BOT_Y &&
                   s.ballY - HBALL_R <= PORTRAIT_BOT_Y + HPAD_H + 4;
    const inBotX = s.ballX >= s.bottomPadX - 4 && s.ballX <= s.bottomPadX + HPAD_W + 4;
    if (inBotY && inBotX) {
      s.ballY  = PORTRAIT_BOT_Y - HBALL_R;
      const spin = ((s.ballX - (s.bottomPadX + HPAD_W / 2)) / (HPAD_W / 2)) * 4;
      s.ballSX = Math.max(-6, Math.min(6, spin));
      s.ballSY = -Math.min(Math.abs(s.ballSY) + H_SPD_STEP, H_MAX_SPD);
      audioManager?.play("paddleHit");
    }

    // ── Top paddle (AI) collision ─────────────────────────────────────────────
    const inTopY = s.ballSY < 0 &&
                   s.ballY - HBALL_R <= PORTRAIT_TOP_Y + HPAD_H &&
                   s.ballY + HBALL_R >= PORTRAIT_TOP_Y - 4;
    const inTopX = s.ballX >= s.topPadX - 4 && s.ballX <= s.topPadX + HPAD_W + 4;
    if (inTopY && inTopX) {
      s.ballY  = PORTRAIT_TOP_Y + HPAD_H + HBALL_R;
      const spin = ((s.ballX - (s.topPadX + HPAD_W / 2)) / (HPAD_W / 2)) * 4;
      s.ballSX = Math.max(-6, Math.min(6, spin));
      s.ballSY = Math.min(Math.abs(s.ballSY) + H_SPD_STEP, H_MAX_SPD);
      audioManager?.play("paddleHit");
    }

    // ── Scoring ───────────────────────────────────────────────────────────────
    if (s.ballY - HBALL_R > PH) {                          // missed bottom paddle
      s.aiScore++;
      audioManager?.play("lifeLost");
      if (s.aiScore >= H_MAX_SCORE) { s.phase = "over"; s.winner = "ai"; return; }
      resetBall(s);
    } else if (s.ballY + HBALL_R < 0) {                    // missed top paddle
      s.playerScore++;
      audioManager?.play("brickBreak");
      if (s.playerScore >= H_MAX_SCORE) { s.phase = "over"; s.winner = "player"; return; }
      resetBall(s);
    }
  }, []);

  return { stateRef, tick, startGame, MAX_SCORE: H_MAX_SCORE };
}
