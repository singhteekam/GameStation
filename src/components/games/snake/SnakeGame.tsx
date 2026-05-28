"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import GameOverModal from "@/components/game-ui/GameOverModal";
import { useSnake, GRID_COLS, GRID_ROWS, CELL_SIZE } from "./useSnake";
import { drawParticles } from "@/lib/particleSystem";
import { useLocalScore } from "@/hooks/useLocalScore";
import { useKeyboard } from "@/hooks/useKeyboard";
import { useGameStore } from "@/store/gameStore";
import type { Direction, GameState } from "@/types";

const CANVAS_W = GRID_COLS * CELL_SIZE;
const CANVAS_H = GRID_ROWS * CELL_SIZE;

// On-screen D-pad for touch mode
function DPad({ onDirection }: { onDirection: (d: Direction) => void }) {
  const btn = (label: string, dir: Direction, style: React.CSSProperties) => (
    <button
      onPointerDown={() => onDirection(dir)}
      className="w-12 h-12 rounded-xl flex items-center justify-center text-white/70 text-xl active:scale-95 active:text-white transition-all"
      style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.15)", ...style }}
    >
      {label}
    </button>
  );
  return (
    <div className="flex flex-col items-center gap-1 mt-3">
      {btn("▲", "UP",    {})}
      <div className="flex gap-1">
        {btn("◀", "LEFT",  {})}
        <div className="w-12 h-12" />
        {btn("▶", "RIGHT", {})}
      </div>
      {btn("▼", "DOWN",  {})}
    </div>
  );
}

export default function SnakeGame() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef<number | null>(null);
  const { refs, actions } = useSnake();
  const { localScore, saveScore } = useLocalScore("snake");
  const { touchMode } = useGameStore();

  const [uiState, setUiState]   = useState<GameState>("menu");
  const [uiScore, setUiScore]   = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Touch swipe tracking
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useKeyboard((key) => {
    const map: Record<string, Direction> = {
      ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT",
      w: "UP",       s: "DOWN",        a: "LEFT",         d: "RIGHT",
    };
    if (map[key]) actions.setDirection(map[key]);
    if (key === "p" || key === "P") setIsPaused((p) => !p);
  }, uiState === "playing");

  // ── Draw ─────────────────────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Background
    // Background — slightly lighter than the page bg so the border is distinct
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Grid lines — subtle but visible
    ctx.strokeStyle = "rgba(57,255,20,0.06)";
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= GRID_COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL_SIZE, 0);
      ctx.lineTo(x * CELL_SIZE, CANVAS_H);
      ctx.stroke();
    }
    for (let y = 0; y <= GRID_ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL_SIZE);
      ctx.lineTo(CANVAS_W, y * CELL_SIZE);
      ctx.stroke();
    }

    // Visible boundary border
    ctx.strokeStyle = "rgba(57,255,20,0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_W - 2, CANVAS_H - 2);

    // Particles
    drawParticles(ctx, refs.particles.current);

    // Food — glowing pulsing circle
    const food = refs.food.current;
    const pulse = 0.8 + 0.2 * Math.sin(food.pulse);
    const fx = food.x * CELL_SIZE + CELL_SIZE / 2;
    const fy = food.y * CELL_SIZE + CELL_SIZE / 2;

    // Outer glow
    ctx.save();
    ctx.shadowBlur = 20;
    ctx.shadowColor = "#FF1744";
    ctx.beginPath();
    ctx.arc(fx, fy, CELL_SIZE * 0.35 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = "#FF1744";
    ctx.fill();

    // Inner bright spot
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(fx - 2, fy - 2, CELL_SIZE * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fill();
    ctx.restore();

    // Snake
    const snakeSegs = refs.snake.current;
    for (let i = 0; i < snakeSegs.length; i++) {
      const seg = snakeSegs[i];
      const sx  = seg.x * CELL_SIZE + 1;
      const sy  = seg.y * CELL_SIZE + 1;
      const sw  = CELL_SIZE - 2;
      const sh  = CELL_SIZE - 2;

      if (i === 0) {
        // Head — brighter with eyes
        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = "#39FF14";
        ctx.fillStyle = "#39FF14";
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 5);
        ctx.fill();
        ctx.restore();

        // Eyes
        const dir = refs.direction.current;
        const eyeOffset = { x: 0, y: 0 };
        if (dir === "RIGHT") eyeOffset.x = 4;
        if (dir === "LEFT")  eyeOffset.x = -4;
        if (dir === "DOWN")  eyeOffset.y = 4;
        if (dir === "UP")    eyeOffset.y = -4;

        const ex = seg.x * CELL_SIZE + CELL_SIZE / 2 + eyeOffset.x;
        const ey = seg.y * CELL_SIZE + CELL_SIZE / 2 + eyeOffset.y;

        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(ex - 3, ey - 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 3, ey - 2, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.arc(ex - 3, ey - 2, 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 3, ey - 2, 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Body — fading green
        const alpha = 1 - (i / snakeSegs.length) * 0.6;
        ctx.fillStyle = `rgba(30,200,30,${alpha})`;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 4);
        ctx.fill();
      }
    }
  }, [refs]);

  // ── Game loop ────────────────────────────────────────────────────────
  const loop = useCallback(() => {
    if (isPaused) {
      rafRef.current = requestAnimationFrame(loop);
      return;
    }

    const result = actions.tick();
    draw();
    setUiScore(refs.score.current);

    if (result.stateChanged === "gameOver") {
      saveScore(refs.score.current);
      setUiState("gameOver");
      return;
    }

    rafRef.current = requestAnimationFrame(loop);
  }, [isPaused, actions, draw, refs, saveScore]);

  useEffect(() => {
    if (uiState === "playing") {
      rafRef.current = requestAnimationFrame(loop);
    }
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [uiState, loop]);

  // Swipe detection
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const dx = e.changedTouches[0].clientX - touchStart.current.x;
    const dy = e.changedTouches[0].clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      actions.setDirection(dx > 0 ? "RIGHT" : "LEFT");
    } else {
      actions.setDirection(dy > 0 ? "DOWN" : "UP");
    }
  };

  const handleStart = () => {
    actions.startGame();
    setUiState("playing");
  };

  const handleRetry = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    actions.resetGame();
    handleStart();
  };

  return (
    <GameWrapper
      gameSlug="snake"
      title="Snake"
      score={uiScore}
      lives={1}
      maxLives={1}
      isPaused={isPaused}
      onPauseToggle={() => setIsPaused((p) => !p)}
      onRestart={handleRetry}
      mobileHintText="Swipe to change direction"
    >
      <div
        className="relative flex flex-col items-center justify-center w-full h-full"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="rounded-xl"
          style={{
            maxWidth: "100%",
            maxHeight: "calc(100dvh - var(--hud-height,56px) - 160px)",
            aspectRatio: "1/1",
            display: uiState === "menu" ? "none" : "block",
            boxShadow: "0 0 40px rgba(0,0,0,0.8), 0 0 0 2px rgba(57,255,20,0.35)",
            border: "2px solid rgba(57,255,20,0.5)",
          }}
        />

        {/* Touch D-pad */}
        {touchMode && uiState === "playing" && (
          <DPad onDirection={actions.setDirection} />
        )}

        {/* Menu */}
        <AnimatePresence>
          {uiState === "menu" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                animate={{ y: [0, -8, 0] }}
                transition={{ repeat: Infinity, duration: 2 }}
                className="text-7xl mb-4"
                style={{ filter: "drop-shadow(0 0 16px #39FF1466)" }}
              >
                🐍
              </motion.div>
              <h1 className="font-heading text-3xl font-semibold text-white mb-3">Snake</h1>
              <p className="text-white/50 text-sm max-w-xs mb-6">
                Eat the glowing food, grow longer, don&apos;t hit the walls or yourself!
              </p>
              <button onClick={handleStart} className="game-btn game-btn-primary px-10 py-3">
                ▶ Start Game
              </button>
              <p className="text-white/30 text-xs mt-4">
                Arrow keys / WASD · Swipe on mobile
              </p>
              {localScore.bestScore > 0 && (
                <p className="text-white/40 text-xs mt-1">
                  🏆 Best: {localScore.bestScore}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <GameOverModal
          visible={uiState === "gameOver"}
          score={uiScore}
          bestScore={localScore.bestScore}
          onRetry={handleRetry}
          onHome={() => router.back()}
        />
      </div>
    </GameWrapper>
  );
}
