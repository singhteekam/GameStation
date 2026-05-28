"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import {
  useFlappyBird,
  CW, CH, GROUND_H, BIRD_R, PIPE_W, PIPE_GAP,
  type PipeObj,
} from "./useFlappyBird";

// ─── Drawing helpers ──────────────────────────────────────────────────────────

function drawBackground(ctx: CanvasRenderingContext2D, cloudOff: number) {
  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, CH - GROUND_H);
  sky.addColorStop(0, "#1a2a4a");
  sky.addColorStop(1, "#2d5a87");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CW, CH - GROUND_H);

  // Scrolling clouds
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  const clouds = [
    { x: 60,  y: 60,  w: 80, h: 28 },
    { x: 200, y: 90,  w: 100, h: 30 },
    { x: 320, y: 50,  w: 70,  h: 22 },
    { x: 420, y: 110, w: 90,  h: 26 },
  ];
  for (const c of clouds) {
    const cx = ((c.x - cloudOff * 0.4) % (CW + 120) + CW + 120) % (CW + 120) - 120;
    ctx.beginPath();
    ctx.ellipse(cx, c.y, c.w / 2, c.h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGround(ctx: CanvasRenderingContext2D, offset: number) {
  // Dirt
  ctx.fillStyle = "#8B5E3C";
  ctx.fillRect(0, CH - GROUND_H, CW, GROUND_H);
  // Grass strip
  ctx.fillStyle = "#4CAF50";
  ctx.fillRect(0, CH - GROUND_H, CW, 18);
  // Grass texture lines
  ctx.fillStyle = "#388E3C";
  for (let x = (offset % 22) - 22; x < CW; x += 22) {
    ctx.fillRect(x, CH - GROUND_H, 10, 6);
  }
  // Dirt stripes (horizontal, from original "bottom_bar" scroll)
  ctx.fillStyle = "rgba(0,0,0,0.07)";
  for (let y = CH - GROUND_H + 22; y < CH; y += 16) {
    ctx.fillRect(0, y, CW, 6);
  }
}

function drawPipes(ctx: CanvasRenderingContext2D, pipes: PipeObj[]) {
  for (const pipe of pipes) {
    const gapTop = pipe.gapY - PIPE_GAP / 2;
    const gapBot = pipe.gapY + PIPE_GAP / 2;

    // Top pipe (drawn downward from above canvas)
    drawPipeSegment(ctx, pipe.x, 0, PIPE_W, gapTop, false);
    // Bottom pipe (drawn upward from gap bottom to ground)
    drawPipeSegment(ctx, pipe.x, gapBot, PIPE_W, CH - GROUND_H - gapBot, true);
  }
}

function drawPipeSegment(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, isBottom: boolean) {
  if (h <= 0) return;

  // Pipe body gradient
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0,   "#2E7D32");
  grad.addColorStop(0.35, "#66BB6A");
  grad.addColorStop(0.65, "#43A047");
  grad.addColorStop(1,   "#1B5E20");
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Cap (wider, darker)
  const capH = 20, capW = w + 10;
  const capX = x - 5;
  const capY = isBottom ? y : y + h - capH;

  const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
  capGrad.addColorStop(0,   "#1B5E20");
  capGrad.addColorStop(0.4, "#4CAF50");
  capGrad.addColorStop(1,   "#1B5E20");
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.roundRect(capX, capY, capW, capH, 3);
  ctx.fill();

  // Highlight
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(x + 4, y, 8, h);
}

function drawBird(ctx: CanvasRenderingContext2D, birdY: number, angle: number) {
  ctx.save();
  ctx.translate(100, birdY);
  ctx.rotate((angle * Math.PI) / 180);   // original uses degrees

  // Shadow under bird
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.ellipse(3, BIRD_R + 4, BIRD_R * 0.7, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wing (simple flap indication)
  ctx.fillStyle = "#E65100";
  ctx.beginPath();
  ctx.ellipse(-4, 4, 10, 6, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Body
  const bodyGrad = ctx.createRadialGradient(-3, -3, 1, 0, 0, BIRD_R);
  bodyGrad.addColorStop(0, "#FFE082");
  bodyGrad.addColorStop(0.7, "#FFD600");
  bodyGrad.addColorStop(1, "#F9A825");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, BIRD_R, 0, Math.PI * 2);
  ctx.fill();

  // White eye
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(6, -5, 6, 0, Math.PI * 2);
  ctx.fill();
  // Pupil
  ctx.fillStyle = "#222";
  ctx.beginPath();
  ctx.arc(8, -4, 3, 0, Math.PI * 2);
  ctx.fill();
  // Gleam
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(9, -5.5, 1.2, 0, Math.PI * 2);
  ctx.fill();

  // Beak (orange triangle pointing right)
  ctx.fillStyle = "#FF7043";
  ctx.beginPath();
  ctx.moveTo(BIRD_R - 2, -3);
  ctx.lineTo(BIRD_R + 9, 0);
  ctx.lineTo(BIRD_R - 2,  4);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function FlappyBirdGame() {
  const router    = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef<number | null>(null);
  const cloudOff  = useRef(0);

  const { stateRef, tick, doInput } = useFlappyBird();

  const [uiPhase, setUiPhase] = useState<string>("prestart");
  const [uiScore, setUiScore] = useState(0);
  const [uiBest,  setUiBest]  = useState(0);

  // ── Draw ────────────────────────────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const s = stateRef.current;

    cloudOff.current += 0.5;

    ctx.clearRect(0, 0, CW, CH);
    drawBackground(ctx, cloudOff.current);
    drawPipes(ctx, s.pipes);
    drawGround(ctx, s.groundOff);
    drawBird(ctx, s.birdY, s.birdAngle);

    // Score
    ctx.fillStyle = "#fff";
    ctx.font = "bold 32px 'Sora', sans-serif";
    ctx.textAlign = "center";
    ctx.shadowBlur = 6;
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.fillText(String(s.score), CW / 2, 52);
    ctx.shadowBlur = 0;

    // Game-over dim overlay (so React layer shows on top)
    if (s.phase === "over") {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(0, 0, CW, CH);
    }
  }, [stateRef]);

  // ── Loop ────────────────────────────────────────────────────────────────────
  const loop = useCallback(() => {
    tick();
    draw();
    const s = stateRef.current;
    setUiPhase(s.phase);
    setUiScore(s.score);
    if (s.phase === "over") { setUiBest(s.bestScore); return; }
    rafRef.current = requestAnimationFrame(loop);
  }, [tick, draw, stateRef]);

  // ── Input ───────────────────────────────────────────────────────────────────
  const handleInput = useCallback(() => {
    const was = stateRef.current.phase;
    doInput();
    if (was !== "running") {
      // Restart loop
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(loop);
    }
  }, [doInput, loop, stateRef]);

  useEffect(() => {
    // Start idle draw immediately (prestart state)
    draw();
    rafRef.current = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); handleInput(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [handleInput, draw, loop]);

  return (
    <GameWrapper gameSlug="flappy-bird" title="Flappy Bird" score={uiScore} lives={0} maxLives={0}>
      <div className="relative flex flex-col items-center justify-center w-full h-full">

        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          onClick={handleInput}
          onTouchStart={(e) => { e.preventDefault(); handleInput(); }}
          style={{
            maxWidth: "100%",
            maxHeight: "calc(100dvh - var(--hud-height, 56px) - 8px)",
            aspectRatio: `${CW}/${CH}`,
            borderRadius: 12,
            boxShadow: "0 0 0 2px rgba(255,153,51,0.3), 0 8px 40px rgba(0,0,0,0.7)",
            touchAction: "none",
            cursor: "pointer",
            display: "block",
          }}
        />

        {/* ── Prestart ── */}
        <AnimatePresence>
          {uiPhase === "prestart" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4 pointer-events-none"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            >
              <motion.div className="text-6xl" animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 1.2 }}>🐤</motion.div>
              <div className="px-6 py-4 rounded-2xl text-center" style={{ background: "rgba(0,0,0,0.7)", border: "1px solid rgba(255,255,255,0.15)" }}>
                <p className="font-heading text-white text-xl font-semibold mb-1">Flappy Bird</p>
                <p className="text-white/60 text-sm">Press Space / Tap to start · Flap to fly</p>
                {uiBest > 0 && <p className="text-yellow-400 text-xs mt-2">🏆 Best: {uiBest}</p>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game Over ── */}
        <AnimatePresence>
          {uiPhase === "over" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 pointer-events-none"
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
            >
              <div className="px-8 py-5 rounded-2xl text-center" style={{ background: "rgba(0,0,0,0.82)", border: "1px solid rgba(255,100,50,0.4)" }}>
                <p className="font-heading text-white text-2xl font-semibold">Game Over</p>
                <p className="text-yellow-300 text-3xl font-heading font-bold mt-1">Score: {uiScore}</p>
                {uiBest > 0 && <p className="text-white/50 text-sm mt-1">🏆 Best: {uiBest}</p>}
                <p className="text-white/40 text-xs mt-3">Tap / Space to play again</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
