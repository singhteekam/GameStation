"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import {
  usePingPong, usePingPongPortrait,
  CW, CH,
  PW, PH, HPAD_W, HPAD_H, HBALL_R, PORTRAIT_BOT_Y, PORTRAIT_TOP_Y,
} from "./usePingPong";
import type { PPInput } from "./usePingPong";

const PADDLE_W = 10;
const PADDLE_H = 80;
const BALL_R   = 10;

// ─── Landscape draw ───────────────────────────────────────────────────────────
function drawScene(
  ctx: CanvasRenderingContext2D,
  s: ReturnType<typeof usePingPong>["stateRef"]["current"],
) {
  ctx.fillStyle = "#0a0a1a";
  ctx.fillRect(0, 0, CW, CH);

  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(CW / 2, 0); ctx.lineTo(CW / 2, CH); ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.font = "bold 22px 'Sora', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(s.leftScore),  CW / 4,       34);
  ctx.fillText(String(s.rightScore), CW * 3 / 4,   34);
  ctx.font = "11px 'Sora', sans-serif";
  ctx.fillStyle = "rgba(33,150,243,0.6)";  ctx.fillText("YOU", CW / 4,     54);
  ctx.fillStyle = "rgba(255,107,53,0.6)";  ctx.fillText("CPU", CW * 3 / 4, 54);

  // Left paddle (player)
  const pG = ctx.createLinearGradient(0, s.leftPadY, PADDLE_W, s.leftPadY + PADDLE_H);
  pG.addColorStop(0, "#2196F3"); pG.addColorStop(1, "#0D47A1");
  ctx.fillStyle = pG; ctx.shadowBlur = 10; ctx.shadowColor = "#2196F3";
  ctx.beginPath(); ctx.roundRect(0, s.leftPadY, PADDLE_W, PADDLE_H, 3); ctx.fill();

  // Right paddle (AI)
  const aG = ctx.createLinearGradient(CW - PADDLE_W, s.rightPadY, CW, s.rightPadY + PADDLE_H);
  aG.addColorStop(0, "#FF6B35"); aG.addColorStop(1, "#BF360C");
  ctx.fillStyle = aG; ctx.shadowColor = "#FF6B35";
  ctx.beginPath(); ctx.roundRect(CW - PADDLE_W, s.rightPadY, PADDLE_W, PADDLE_H, 3); ctx.fill();

  // Ball
  ctx.shadowBlur = 14; ctx.shadowColor = "#FFD700";
  const bG = ctx.createRadialGradient(s.ballX - 3, s.ballY - 3, 1, s.ballX, s.ballY, BALL_R);
  bG.addColorStop(0, "#fff"); bG.addColorStop(0.6, "#FFD700"); bG.addColorStop(1, "#FF9933");
  ctx.fillStyle = bG;
  ctx.beginPath(); ctx.arc(s.ballX, s.ballY, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}

// ─── Portrait draw ────────────────────────────────────────────────────────────
function drawPortraitScene(
  ctx: CanvasRenderingContext2D,
  s: ReturnType<typeof usePingPongPortrait>["stateRef"]["current"],
  fingerX: number | null,
) {
  ctx.fillStyle = "#0a0a1a";
  ctx.fillRect(0, 0, PW, PH);

  // Horizontal centre dashed line
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, PH / 2); ctx.lineTo(PW, PH / 2); ctx.stroke();
  ctx.setLineDash([]);

  // Scores — player score lower half, AI score upper half
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.font = "bold 22px 'Sora', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(s.playerScore), PW / 2, PH * 3 / 4 + 10);
  ctx.fillText(String(s.aiScore),     PW / 2, PH / 4 + 10);
  ctx.font = "11px 'Sora', sans-serif";
  ctx.fillStyle = "rgba(33,150,243,0.6)";  ctx.fillText("YOU", PW / 2, PH * 3 / 4 + 28);
  ctx.fillStyle = "rgba(255,107,53,0.6)";  ctx.fillText("CPU", PW / 2, PH / 4 + 28);

  // Top paddle (AI – orange)
  ctx.shadowBlur = 10; ctx.shadowColor = "#FF6B35";
  const tG = ctx.createLinearGradient(s.topPadX, PORTRAIT_TOP_Y, s.topPadX + HPAD_W, PORTRAIT_TOP_Y);
  tG.addColorStop(0, "#FF6B35"); tG.addColorStop(1, "#BF360C");
  ctx.fillStyle = tG;
  ctx.beginPath(); ctx.roundRect(s.topPadX, PORTRAIT_TOP_Y, HPAD_W, HPAD_H, 4); ctx.fill();

  // Drag zone tint at bottom
  ctx.shadowBlur = 0;
  const zG = ctx.createLinearGradient(0, PH - 110, 0, PH);
  zG.addColorStop(0, "rgba(33,150,243,0)");
  zG.addColorStop(1, "rgba(33,150,243,0.09)");
  ctx.fillStyle = zG;
  ctx.fillRect(0, PH - 110, PW, 110);

  // Finger ripple — drawn BEHIND the paddle so paddle stays visible
  if (fingerX !== null) {
    const fy = PORTRAIT_BOT_Y + HPAD_H / 2;
    ctx.fillStyle = "rgba(33,150,243,0.22)";
    ctx.beginPath(); ctx.arc(fingerX, fy, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(33,150,243,0.09)";
    ctx.beginPath(); ctx.arc(fingerX, fy, 54, 0, Math.PI * 2); ctx.fill();
  }

  // Bottom paddle (player – blue) — strong glow so it's always visible
  ctx.shadowBlur = 20; ctx.shadowColor = "#2196F3";
  const bPG = ctx.createLinearGradient(s.bottomPadX, PORTRAIT_BOT_Y, s.bottomPadX + HPAD_W, PORTRAIT_BOT_Y);
  bPG.addColorStop(0, "#42A5F5"); bPG.addColorStop(1, "#1565C0");
  ctx.fillStyle = bPG;
  ctx.beginPath(); ctx.roundRect(s.bottomPadX, PORTRAIT_BOT_Y, HPAD_W, HPAD_H, 4); ctx.fill();

  // Ball
  ctx.shadowBlur = 14; ctx.shadowColor = "#FFD700";
  const ballG = ctx.createRadialGradient(s.ballX - 3, s.ballY - 3, 1, s.ballX, s.ballY, HBALL_R);
  ballG.addColorStop(0, "#fff"); ballG.addColorStop(0.6, "#FFD700"); ballG.addColorStop(1, "#FF9933");
  ctx.fillStyle = ballG;
  ctx.beginPath(); ctx.arc(s.ballX, s.ballY, HBALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function PingPongGame() {
  const router = useRouter();

  // always call both hooks (React rule — no conditional hooks)
  const landscape = usePingPong();
  const portrait  = usePingPongPortrait();

  // Device detection (ref for use inside RAF loop, state for conditional render)
  const isTouchRef  = useRef(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    const v = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    isTouchRef.current = v;
    setIsTouchDevice(v);
  }, []);

  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const rafRef     = useRef<number | null>(null);

  // Landscape keyboard input
  const inputRef   = useRef<PPInput>({ up: false, down: false });
  // Portrait drag input
  const fingerXRef = useRef<number | null>(null);

  // Shared UI state
  const [uiPhase,   setUiPhase]   = useState<string>("menu");
  const [uiScoreYou, setUiScoreYou] = useState(0);
  const [uiScoreCpu, setUiScoreCpu] = useState(0);
  const [uiWinner,  setUiWinner]  = useState<"player" | "ai" | null>(null);

  // ── Landscape keyboard ──────────────────────────────────────────────────────
  useEffect(() => {
    if (isTouchDevice) return;
    const dn = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp"   || e.key === "w" || e.key === "W") inputRef.current.up   = true;
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") inputRef.current.down = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp"   || e.key === "w" || e.key === "W") inputRef.current.up   = false;
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") inputRef.current.down = false;
    };
    window.addEventListener("keydown", dn);
    window.addEventListener("keyup",   up);
    return () => { window.removeEventListener("keydown", dn); window.removeEventListener("keyup", up); };
  }, [isTouchDevice]);

  // ── Portrait drag (non-passive, prevents scroll) ────────────────────────────
  useEffect(() => {
    if (!isTouchDevice) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getX = (clientX: number) => {
      const rect   = canvas.getBoundingClientRect();
      const scaleX = PW / rect.width;
      return (clientX - rect.left) * scaleX;
    };

    const onStart  = (e: TouchEvent) => { e.preventDefault(); fingerXRef.current = getX(e.touches[0].clientX); };
    const onMove   = (e: TouchEvent) => { e.preventDefault(); fingerXRef.current = getX(e.touches[0].clientX); };
    const onEnd    = () => { fingerXRef.current = null; };

    canvas.addEventListener("touchstart",  onStart, { passive: false });
    canvas.addEventListener("touchmove",   onMove,  { passive: false });
    canvas.addEventListener("touchend",    onEnd);
    canvas.addEventListener("touchcancel", onEnd);
    return () => {
      canvas.removeEventListener("touchstart",  onStart);
      canvas.removeEventListener("touchmove",   onMove);
      canvas.removeEventListener("touchend",    onEnd);
      canvas.removeEventListener("touchcancel", onEnd);
    };
  }, [isTouchDevice]);

  // ── RAF loop ─────────────────────────────────────────────────────────────────
  const loop = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas?.getContext("2d");
    if (!ctx) return;

    if (isTouchRef.current) {
      portrait.tick(fingerXRef.current);
      const s = portrait.stateRef.current;
      drawPortraitScene(ctx, s, fingerXRef.current);
      setUiScoreYou(s.playerScore);
      setUiScoreCpu(s.aiScore);
      if (s.phase === "over") { setUiPhase("over"); setUiWinner(s.winner); return; }
    } else {
      landscape.tick(inputRef.current);
      const s = landscape.stateRef.current;
      drawScene(ctx, s);
      setUiScoreYou(s.leftScore);
      setUiScoreCpu(s.rightScore);
      if (s.phase === "over") { setUiPhase("over"); setUiWinner(s.winner); return; }
    }
    rafRef.current = requestAnimationFrame(loop);
  }, [portrait, landscape]);

  const handleStart = useCallback(() => {
    if (isTouchRef.current) portrait.startGame();
    else                    landscape.startGame();
    setUiPhase("playing");
    setUiScoreYou(0); setUiScoreCpu(0); setUiWinner(null);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(loop);
  }, [portrait, landscape, loop]);

  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  // Canvas dimensions depend on device mode
  const canvasW = isTouchDevice ? PW : CW;
  const canvasH = isTouchDevice ? PH : CH;

  return (
    <GameWrapper gameSlug="ping-pong" title="Ping Pong" score={uiScoreYou} lives={0} maxLives={0}>
      <div className="relative flex flex-col items-center w-full h-full">

        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          style={{
            maxWidth:    "100%",
            maxHeight:   isTouchDevice
              ? "calc(100dvh - var(--hud-height, 56px) - 60px)"
              : "calc(100dvh - var(--hud-height, 56px) - 8px)",
            aspectRatio: `${canvasW}/${canvasH}`,
            display:     uiPhase === "menu" ? "none" : "block",
            borderRadius: 12,
            boxShadow:   "0 0 0 2px rgba(255,153,51,0.3), 0 8px 40px rgba(0,0,0,0.7)",
            touchAction: "none",
          }}
        />

        {/* Portrait drag hint shown below canvas while playing */}
        {isTouchDevice && uiPhase === "playing" && (
          <p className="text-white/30 text-xs mt-2 font-heading select-none pointer-events-none">
            Drag anywhere to move the <span style={{ color: "#42A5F5" }}>blue paddle</span>
          </p>
        )}

        {/* ── Menu ── */}
        <AnimatePresence>
          {uiPhase === "menu" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            >
              <motion.div animate={{ x: isTouchDevice ? 0 : [-6, 6, -6], y: isTouchDevice ? [-6,6,-6] : 0 }}
                transition={{ repeat: Infinity, duration: 1.0 }} className="text-6xl">🏓</motion.div>
              <h1 className="font-heading text-3xl font-semibold text-white">Ping Pong</h1>
              <p className="text-white/50 text-sm max-w-xs">
                You control the <span style={{ color: "#42A5F5" }}>blue paddle</span>.<br />
                First to {landscape.MAX_SCORE} points wins!
              </p>
              <div className="glass-card p-4 w-full max-w-xs text-sm text-white/60 text-left space-y-1">
                {isTouchDevice ? (
                  <>
                    <p>📱 <strong className="text-white/80">Drag</strong> anywhere on screen to move</p>
                    <p>🟦 Blue paddle is at the <strong className="text-white/80">bottom</strong></p>
                  </>
                ) : (
                  <>
                    <p>⌨️ <strong className="text-white/80">W / S</strong> or <strong className="text-white/80">↑ / ↓</strong> — move paddle</p>
                    <p>🟦 Blue paddle is on the <strong className="text-white/80">left</strong></p>
                  </>
                )}
              </div>
              <button onClick={handleStart} className="game-btn game-btn-primary w-full max-w-xs py-3 text-base">
                🏓 Start Match
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game Over ── */}
        <AnimatePresence>
          {uiPhase === "over" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4"
              style={{ background: "rgba(0,0,0,0.8)" }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            >
              <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring" }}
                className="text-7xl">
                {uiWinner === "player" ? "🏆" : "😞"}
              </motion.div>
              <h2 className="font-heading text-3xl font-semibold text-white">
                {uiWinner === "player" ? "You Win!" : "CPU Wins!"}
              </h2>
              <p className="font-heading text-xl">
                <span style={{ color: "#42A5F5" }}>{uiScoreYou}</span>
                <span className="text-white/30 mx-3">—</span>
                <span style={{ color: "#FF6B35" }}>{uiScoreCpu}</span>
              </p>
              <div className="flex gap-3 mt-2">
                <button onClick={handleStart} className="game-btn game-btn-primary px-6 py-3">🔄 Rematch</button>
                <button onClick={() => router.back()} className="game-btn game-btn-outline px-6 py-3">🏠 Hub</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
