"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import GameOverModal from "@/components/game-ui/GameOverModal";
import LevelCompleteModal from "@/components/game-ui/LevelCompleteModal";
import { useBounceBall, PADDLE_H, PADDLE_Y } from "./useBounceBall";
import { levels, CANVAS_W, CANVAS_H, BALL_R } from "./levels";
import { drawParticles } from "@/lib/particleSystem";
import { useLocalScore } from "@/hooks/useLocalScore";
import { useKeyboard } from "@/hooks/useKeyboard";
import type { GameState } from "@/types";

export default function BounceBallGame() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef<number | null>(null);
  const { refs, actions } = useBounceBall();
  const { localScore, saveScore } = useLocalScore("bounce-ball");

  // React state only for UI redraws — kept minimal
  const [uiState, setUiState]     = useState<GameState>("menu");
  const [uiScore, setUiScore]     = useState(0);
  const [uiLives, setUiLives]     = useState(3);
  const [uiLevel, setUiLevel]     = useState(0);
  const [isPaused, setIsPaused]     = useState(false);
  const [levelBonus, setLevelBonus] = useState(0);
  const lastTimeRef = useRef<number>(0);

  // Keyboard controls
  useKeyboard((key) => {
    if (key === "ArrowLeft")  actions.movePaddle(-1);
    if (key === "ArrowRight") actions.movePaddle(1);
    if (key === " " || key === "Enter") actions.launchBall();
    if (key === "p" || key === "P") setIsPaused((p) => !p);
  }, uiState === "playing");

  // ── Render loop (pure canvas — no React state inside) ──────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const lvl = levels[refs.levelRef.current];

    // Clear
    ctx.clearRect(0, 0, W, H);

    // Background gradient (changes per level)
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, lvl.bgGradient[0]);
    bg.addColorStop(1, lvl.bgGradient[1]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Solid visible boundary walls (distinct from the dark background)
    // Left wall
    const leftGrad = ctx.createLinearGradient(0, 0, 8, 0);
    leftGrad.addColorStop(0, `${lvl.ballColor}CC`);
    leftGrad.addColorStop(1, `${lvl.ballColor}22`);
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, 6, H);

    // Right wall
    const rightGrad = ctx.createLinearGradient(W, 0, W - 8, 0);
    rightGrad.addColorStop(0, `${lvl.ballColor}CC`);
    rightGrad.addColorStop(1, `${lvl.ballColor}22`);
    ctx.fillStyle = rightGrad;
    ctx.fillRect(W - 6, 0, 6, H);

    // Top wall
    const topGrad = ctx.createLinearGradient(0, 0, 0, 8);
    topGrad.addColorStop(0, `${lvl.ballColor}CC`);
    topGrad.addColorStop(1, `${lvl.ballColor}22`);
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 6);

    // Outer border stroke for clarity
    ctx.strokeStyle = `${lvl.ballColor}66`;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

    // Twinkling stars
    for (const s of refs.starsRef.current) {
      const alpha = 0.2 + 0.5 * Math.sin(s.phase);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fill();
    }

    // Bricks
    for (const brick of refs.bricksRef.current) {
      if (!brick.alive) continue;
      const bx = brick.x + brick.shakeOffset;
      const by = brick.y;

      // Gradient fill
      const grad = ctx.createLinearGradient(bx, by, bx, by + brick.height);
      grad.addColorStop(0, brick.color + "EE");
      grad.addColorStop(1, brick.color + "99");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(bx, by, brick.width, brick.height, 4);
      ctx.fill();

      // Shine highlight on top edge
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.beginPath();
      ctx.roundRect(bx + 2, by + 2, brick.width - 4, 4, 2);
      ctx.fill();

      // HP dots at bottom
      if (brick.maxHp > 1) {
        for (let d = 0; d < brick.hp; d++) {
          ctx.beginPath();
          ctx.arc(
            bx + brick.width / 2 + (d - (brick.hp - 1) / 2) * 6,
            by + brick.height - 4,
            2,
            0, Math.PI * 2
          );
          ctx.fillStyle = "rgba(255,255,255,0.7)";
          ctx.fill();
        }
        // Crack lines as HP decreases
        if (brick.hp < brick.maxHp) {
          const crackAlpha = (1 - brick.hp / brick.maxHp) * 0.6;
          ctx.strokeStyle = `rgba(255,255,255,${crackAlpha})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(bx + brick.width * 0.3, by + 2);
          ctx.lineTo(bx + brick.width * 0.5, by + brick.height - 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(bx + brick.width * 0.6, by + 2);
          ctx.lineTo(bx + brick.width * 0.45, by + brick.height - 2);
          ctx.stroke();
        }
      }
    }

    // Ball trail
    for (let i = refs.trailRef.current.length - 1; i >= 0; i--) {
      const tp = refs.trailRef.current[i];
      const alpha = (1 - i / refs.trailRef.current.length) * 0.25;
      const radius = BALL_R * (1 - i / refs.trailRef.current.length) * 0.8;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `${lvl.ballColor}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
      ctx.fill();
    }

    // Ball
    const ball = refs.ballRef.current;
    ctx.save();
    ctx.shadowBlur = 20;
    ctx.shadowColor = lvl.ballColor;
    const ballGrad = ctx.createRadialGradient(ball.x - 3, ball.y - 3, 1, ball.x, ball.y, BALL_R);
    ballGrad.addColorStop(0, "#fff");
    ballGrad.addColorStop(0.5, lvl.ballColor);
    ballGrad.addColorStop(1, lvl.ballColor + "88");
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Floor zone: subtle darker strip below paddle for clear depth cue
    const floorGrad = ctx.createLinearGradient(0, PADDLE_Y + PADDLE_H, 0, H);
    floorGrad.addColorStop(0, `${lvl.ballColor}18`);
    floorGrad.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, PADDLE_Y + PADDLE_H, W, H - PADDLE_Y - PADDLE_H);

    // Danger line at bottom boundary
    ctx.strokeStyle = `${lvl.ballColor}55`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(6, H - 8);
    ctx.lineTo(W - 6, H - 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Paddle
    const pad = refs.paddleRef.current;
    ctx.save();
    ctx.shadowBlur = 15;
    ctx.shadowColor = lvl.ballColor;
    const padGrad = ctx.createLinearGradient(pad.x, PADDLE_Y, pad.x + pad.width, PADDLE_Y);
    padGrad.addColorStop(0, lvl.ballColor);
    padGrad.addColorStop(0.5, "#ffffff");
    padGrad.addColorStop(1, lvl.ballColor);
    ctx.fillStyle = padGrad;
    ctx.beginPath();
    ctx.roundRect(pad.x, PADDLE_Y, pad.width, PADDLE_H, 7);
    ctx.fill();
    // Glow outline so paddle pops against dark floor zone
    ctx.strokeStyle = "#ffffff44";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pad.x, PADDLE_Y, pad.width, PADDLE_H, 7);
    ctx.stroke();
    ctx.restore();

    // Particles
    drawParticles(ctx, refs.particlesRef.current);

    // "Launch ball" hint
    if (!refs.ballRef.current.launched && refs.gameState.current === "playing") {
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.font = "bold 13px 'Sora', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Space / Click / Tap to launch", W / 2, PADDLE_Y - 22);
    }
  }, [refs]);

  // ── Main game loop ──────────────────────────────────────────────────────
  const loop = useCallback((timestamp: number) => {
    if (isPaused) {
      lastTimeRef.current = timestamp;
      rafRef.current = requestAnimationFrame(loop);
      return;
    }

    // Cap dt to 50ms so a tab-switch / scroll pause doesn't cause a huge jump
    const dt = lastTimeRef.current === 0 ? 16.67 : Math.min(timestamp - lastTimeRef.current, 50);
    lastTimeRef.current = timestamp;

    const result = actions.tick(dt);
    draw();

    // Sync React UI state on change
    setUiScore(refs.scoreRef.current);
    setUiLives(refs.livesRef.current);

    if (result.stateChanged) {
      setUiState(result.stateChanged);
      if (result.stateChanged === "gameOver" || result.stateChanged === "victory") {
        saveScore(refs.scoreRef.current, refs.levelRef.current + 1);
      }
      if (result.stateChanged === "levelComplete") {
        setLevelBonus(500 * (refs.levelRef.current + 1));
      }
      return; // Stop loop until user acts
    }

    rafRef.current = requestAnimationFrame(loop);
  }, [isPaused, actions, draw, refs, saveScore]);

  // Start loop when playing
  useEffect(() => {
    if (uiState === "playing") {
      lastTimeRef.current = 0; // reset so first frame uses default 16.67ms
      rafRef.current = requestAnimationFrame(loop);
    }
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [uiState, loop]);

  // Mouse / touch handlers
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    actions.handleMouseMove((e.clientX - rect.left) * scaleX);
  }, [actions]);

  // Non-passive native touchmove so preventDefault actually suppresses browser scroll
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onTouch = (e: TouchEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      actions.handleTouchMove((e.touches[0].clientX - rect.left) * scaleX);
    };
    canvas.addEventListener("touchmove", onTouch, { passive: false });
    return () => canvas.removeEventListener("touchmove", onTouch);
  }, [actions]);

  const handleClick = useCallback(() => {
    if (uiState === "playing") actions.launchBall();
  }, [uiState, actions]);

  // ── Handlers for modals ─────────────────────────────────────────────────
  const handleStartLevel = (levelIdx: number) => {
    actions.startLevel(levelIdx);
    setUiScore(0);
    setUiLives(3);
    setUiLevel(levelIdx);
    setUiState("playing");
  };

  const handleRetry = () => {
    actions.resetGame();
    handleStartLevel(0);
  };

  const handleContinue = () => {
    const next = refs.levelRef.current + 1;
    handleStartLevel(next);
  };

  const handleHome = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    router.back();
  };

  const handlePauseToggle = () => setIsPaused((p) => !p);

  return (
    <GameWrapper
      gameSlug="bounce-ball"
      title="Bounce Ball"
      score={uiScore}
      lives={uiLives}
      level={uiState === "playing" ? levels[uiLevel]?.name : undefined}
      isPaused={isPaused}
      onPauseToggle={handlePauseToggle}
      onRestart={handleRetry}
      mobileHintText="Slide to move · Tap to launch"
    >
      <div className="relative flex items-center justify-center w-full h-full">
        {/* Canvas */}
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onMouseMove={handleMouseMove}
          onClick={handleClick}
          onTouchEnd={handleClick}
          onWheel={(e) => e.preventDefault()}
          className="rounded-xl"
          style={{
            maxWidth: "100%",
            maxHeight: "calc(100dvh - var(--hud-height, 56px) - 16px)",
            aspectRatio: `${CANVAS_W}/${CANVAS_H}`,
            display: uiState === "menu" ? "none" : "block",
            boxShadow: "0 0 40px rgba(0,0,0,0.8), 0 0 0 2px rgba(255,153,51,0.25)",
            outline: "2px solid rgba(255,255,255,0.1)",
            touchAction: "none",
          }}
        />

        {/* ── Menu ── */}
        <AnimatePresence>
          {uiState === "menu" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ repeat: Infinity, duration: 2.5 }}
                className="text-7xl mb-4"
                style={{ filter: "drop-shadow(0 0 20px #FF993380)" }}
              >
                🎯
              </motion.div>
              <h1 className="font-heading text-3xl font-semibold text-white mb-3">Bounce Ball</h1>
              <p className="text-white/50 text-sm max-w-xs mb-6">
                Break all bricks with the ball. 6 levels of increasing challenge.
              </p>

              {/* Level selector */}
              <div className="grid grid-cols-3 gap-2 mb-6 w-full max-w-xs">
                {levels.map((lv, i) => (
                  <button
                    key={lv.id}
                    onClick={() => handleStartLevel(i)}
                    className="rounded-xl py-2.5 text-sm font-heading font-semibold transition-all hover:scale-105"
                    style={{
                      background: `linear-gradient(135deg, ${lv.bgGradient[1]}aa, ${lv.bgGradient[0]}aa)`,
                      border: `1px solid ${lv.ballColor}44`,
                      color: lv.ballColor,
                    }}
                  >
                    <div className="text-lg mb-0.5">{i + 1}</div>
                    <div className="text-[10px] text-white/60">{lv.name}</div>
                  </button>
                ))}
              </div>

              <p className="text-white/30 text-xs">
                🖱️ Mouse / Arrow keys · Space to launch · P to pause
              </p>
              {localScore.bestScore > 0 && (
                <p className="text-white/40 text-xs mt-2">
                  🏆 Best: {localScore.bestScore.toLocaleString()}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Level Complete ── */}
        <LevelCompleteModal
          visible={uiState === "levelComplete"}
          levelName={`Level ${uiLevel + 1} · ${levels[uiLevel]?.name}`}
          score={uiScore}
          bonus={levelBonus}
          onContinue={handleContinue}
          isFinalLevel={false}
        />

        {/* ── Victory ── */}
        <LevelCompleteModal
          visible={uiState === "victory"}
          levelName="All 6 Levels Complete!"
          score={uiScore}
          bonus={0}
          onContinue={handleHome}
          isFinalLevel={true}
        />

        {/* ── Game Over ── */}
        <GameOverModal
          visible={uiState === "gameOver"}
          score={uiScore}
          bestScore={localScore.bestScore}
          onRetry={handleRetry}
          onHome={handleHome}
        />
      </div>
    </GameWrapper>
  );
}
