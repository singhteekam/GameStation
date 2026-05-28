"use client";

import React, { useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { use2048, getTileStyle } from "./use2048";

// ─── Swipe detection ──────────────────────────────────────────────────────────
type Dir = "left" | "right" | "up" | "down";

function useSwipe(onSwipe: (dir: Dir) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
  }, []);

  const onTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!start.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.current.x;
    const dy = t.clientY - start.current.y;
    start.current = null;
    if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
    if (Math.abs(dx) >= Math.abs(dy)) onSwipe(dx > 0 ? "right" : "left");
    else                               onSwipe(dy > 0 ? "down"  : "up");
  }, [onSwipe]);

  return { onTouchStart, onTouchEnd };
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function Game2048() {
  const router = useRouter();
  const { grid, score, best, won, over, move, restart } = use2048();
  const { onTouchStart, onTouchEnd } = useSwipe(move);

  return (
    <GameWrapper gameSlug="2048" title="2048" score={score} lives={0} maxLives={0}>
      <div
        className="relative flex flex-col items-center justify-center w-full h-full py-4 px-4 select-none"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{ touchAction: "none" }}
      >

        {/* Score row */}
        <div className="flex items-center gap-3 mb-4 w-full max-w-xs justify-between">
          <div className="font-heading text-3xl font-bold text-white tracking-tight">2048</div>
          <div className="flex gap-2">
            {[{ label: "SCORE", val: score }, { label: "BEST", val: best }].map((s) => (
              <div key={s.label} className="flex flex-col items-center justify-center rounded-xl px-4 py-2 min-w-[70px]"
                style={{ background: "#8f7a66" }}>
                <span className="text-[10px] font-heading font-semibold text-white/70 tracking-widest">{s.label}</span>
                <span className="font-heading font-bold text-white text-lg leading-tight">{s.val.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Board */}
        <div
          className="relative rounded-xl p-2"
          style={{
            background: "#bbada0",
            width: "min(96vw, 360px)",
            aspectRatio: "1",
          }}
        >
          {/* Empty cell grid */}
          <div className="grid gap-2 h-full" style={{ gridTemplateColumns: "repeat(4, 1fr)", gridTemplateRows: "repeat(4, 1fr)" }}>
            {Array.from({ length: 16 }).map((_, i) => (
              <div key={i} className="rounded-md" style={{ background: "#cdc1b4" }} />
            ))}
          </div>

          {/* Tiles layer (absolute, on top) */}
          <div className="absolute inset-2 grid gap-2"
            style={{ gridTemplateColumns: "repeat(4, 1fr)", gridTemplateRows: "repeat(4, 1fr)" }}>
            {grid.flatMap((row, r) =>
              row.map((val, c) => {
                const style = getTileStyle(val);
                return (
                  <motion.div
                    key={`${r}-${c}`}
                    layout
                    className="rounded-md flex items-center justify-center font-heading font-bold"
                    style={{
                      background: style.bg,
                      color:      style.text,
                      fontSize:   style.fontSize,
                    }}
                    initial={val > 0 ? { scale: 0.6 } : false}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  >
                    {val > 0 ? val : ""}
                  </motion.div>
                );
              })
            )}
          </div>
        </div>

        {/* Instructions */}
        <p className="text-white/30 text-xs mt-3 font-heading">
          Arrow keys / Swipe · Merge tiles to reach 2048!
        </p>

        {/* Win/Lose overlays */}
        <AnimatePresence>
          {(won || over) && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-4"
              style={{ background: "rgba(0,0,0,0.72)" }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            >
              <motion.div
                initial={{ scale: 0.5 }} animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 18 }}
              >
                <div className="text-6xl text-center">{won ? "🏆" : "😞"}</div>
                <h2 className="font-heading text-3xl font-bold text-white text-center mt-2">
                  {won ? "You Win!" : "Game Over!"}
                </h2>
                <p className="text-white/60 text-center text-sm mt-1">Score: {score.toLocaleString()}</p>
              </motion.div>
              <div className="flex gap-3 mt-2">
                <button onClick={restart} className="game-btn game-btn-primary px-6 py-3">🔄 New Game</button>
                <button onClick={() => router.back()} className="game-btn game-btn-outline px-6 py-3">🏠 Hub</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
