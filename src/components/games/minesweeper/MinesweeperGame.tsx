"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import GameOverModal from "@/components/game-ui/GameOverModal";
import LevelCompleteModal from "@/components/game-ui/LevelCompleteModal";
import { useMinesweeper, CONFIGS, NUMBER_COLORS } from "./useMinesweeper";
import { useLocalScore } from "@/hooks/useLocalScore";
import type { MinesweeperDifficulty } from "@/types";
import confetti from "canvas-confetti";

const DIFF_LABELS: Record<MinesweeperDifficulty, { label: string; emoji: string; color: string }> = {
  easy:   { label: "Easy",   emoji: "😊", color: "#138808" },
  medium: { label: "Medium", emoji: "😮", color: "#FF9933" },
  hard:   { label: "Hard",   emoji: "😰", color: "#FF1744" },
};

export default function MinesweeperGame() {
  const router = useRouter();
  const { board, difficulty, status, minesLeft, timeElapsed, config, startGame, reveal, flag, resetNewFlags } =
    useMinesweeper();
  const { localScore, saveScore } = useLocalScore("minesweeper");

  const [selectedDiff, setSelected] = useState<MinesweeperDifficulty>("easy");
  const [phase, setPhase] = useState<"menu" | "playing" | "won" | "lost">("menu");
  const [showWin, setShowWin] = useState(false);
  const [showLose, setShowLose] = useState(false);

  // Long press for flagging on mobile
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const score = status === "won" ? Math.max(0, 1000 - timeElapsed * 5 + (CONFIGS[difficulty].mines * 10)) : 0;

  useEffect(() => {
    if (status === "won") {
      setPhase("won");
      setShowWin(true);
      saveScore(score);
      confetti({ particleCount: 120, spread: 70, colors: ["#FF9933", "#FFFFFF", "#138808"] });
    }
    if (status === "lost") {
      setPhase("lost");
      setShowLose(true);
    }
  }, [status, score, saveScore]);

  // Clear isNew flags after animation
  useEffect(() => {
    const t = setTimeout(resetNewFlags, 400);
    return () => clearTimeout(t);
  }, [board, resetNewFlags]);

  const handleStart = () => {
    startGame(selectedDiff);
    setPhase("playing");
    setShowWin(false);
    setShowLose(false);
  };

  const handleCellPointerDown = useCallback((r: number, c: number) => {
    longPressed.current = false;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      flag(r, c);
    }, 500);
  }, [flag]);

  const handleCellPointerUp = useCallback((r: number, c: number) => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    if (!longPressed.current) reveal(r, c);
    longPressed.current = false;
  }, [reveal]);

  const handleContextMenu = (e: React.MouseEvent, r: number, c: number) => {
    e.preventDefault();
    flag(r, c);
  };

  const cellSize = difficulty === "hard" ? 22 : difficulty === "medium" ? 26 : 34;
  const face = status === "won" ? "😎" : status === "lost" ? "😵" : "🙂";

  return (
    <GameWrapper
      gameSlug="minesweeper"
      title="Minesweeper"
      score={score}
      lives={1}
      maxLives={1}
      mobileHintText="Tap to reveal · Long press to flag"
    >
      <div className="relative flex flex-col items-center justify-center w-full h-full py-4 px-2">

        {/* ── Menu ── */}
        <AnimatePresence>
          {phase === "menu" && (
            <motion.div
              className="flex flex-col items-center text-center px-6 max-w-sm"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <div className="text-7xl mb-4">💣</div>
              <h1 className="font-heading text-3xl font-semibold text-white mb-4">Minesweeper</h1>

              <div className="grid grid-cols-3 gap-2 w-full mb-6">
                {(Object.keys(DIFF_LABELS) as MinesweeperDifficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setSelected(d)}
                    className="py-3 rounded-xl font-heading font-semibold text-sm transition-all"
                    style={{
                      background: selectedDiff === d
                        ? `linear-gradient(135deg, ${DIFF_LABELS[d].color}44, ${DIFF_LABELS[d].color}22)`
                        : "rgba(255,255,255,0.05)",
                      border: selectedDiff === d
                        ? `1px solid ${DIFF_LABELS[d].color}88`
                        : "1px solid rgba(255,255,255,0.1)",
                      color: selectedDiff === d ? DIFF_LABELS[d].color : "rgba(255,255,255,0.5)",
                    }}
                  >
                    <div className="text-2xl mb-1">{DIFF_LABELS[d].emoji}</div>
                    <div>{DIFF_LABELS[d].label}</div>
                    <div className="text-[10px] text-white/40 mt-0.5">
                      {CONFIGS[d].cols}×{CONFIGS[d].rows} · {CONFIGS[d].mines}💣
                    </div>
                  </button>
                ))}
              </div>

              <button onClick={handleStart} className="game-btn game-btn-primary px-10 py-3 w-full">
                Start Game
              </button>
              <p className="text-white/30 text-xs mt-3">Left click · Right click to flag · Long press on mobile</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game board ── */}
        {phase === "playing" || phase === "won" || phase === "lost" ? (
          <div className="flex flex-col items-center gap-3">
            {/* HUD bar */}
            <div
              className="flex items-center justify-between w-full px-4 py-2 rounded-xl"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}
            >
              <span className="font-heading font-semibold text-white text-sm">💣 {minesLeft}</span>
              <button
                onClick={handleStart}
                className="text-2xl hover:scale-110 transition-transform"
                title="Reset"
              >
                {face}
              </button>
              <span className="font-heading font-semibold text-white text-sm">⏱️ {timeElapsed}s</span>
            </div>

            {/* Board */}
            <div
              className="overflow-auto"
              style={{ maxWidth: "calc(100vw - 16px)", maxHeight: "calc(100dvh - 200px)" }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${config.cols}, ${cellSize}px)`,
                  gap: 2,
                  padding: 6,
                  background: "rgba(10,10,26,0.9)",
                  border: "2px solid rgba(74,0,224,0.5)",
                  borderRadius: 10,
                  boxShadow: "0 0 24px rgba(74,0,224,0.2)",
                }}
              >
                {board.map((row, ri) =>
                  row.map((cell, ci) => {
                    // Unrevealed cells: warm raised look with clear border
                    let bg     = "rgba(255,153,51,0.18)";
                    let border = "1px solid rgba(255,153,51,0.45)";

                    if (cell.isRevealed) {
                      if (cell.isMine && status === "lost") {
                        bg     = "rgba(255,23,68,0.35)";
                        border = "1px solid rgba(255,23,68,0.6)";
                      } else {
                        bg     = "rgba(255,255,255,0.05)";
                        border = "1px solid rgba(255,255,255,0.08)";
                      }
                    }

                    return (
                      <motion.div
                        key={`${ri}-${ci}`}
                        className={cell.isNew ? "cell-reveal" : ""}
                        onPointerDown={() => !cell.isRevealed && handleCellPointerDown(ri, ci)}
                        onPointerUp={() => !cell.isRevealed && handleCellPointerUp(ri, ci)}
                        onContextMenu={(e) => handleContextMenu(e, ri, ci)}
                        style={{
                          width: cellSize,
                          height: cellSize,
                          background: bg,
                          border,
                          borderRadius: 4,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: cell.isRevealed ? "default" : "pointer",
                          fontSize: cellSize * 0.5,
                          fontFamily: "'Sora', sans-serif",
                          fontWeight: 700,
                          userSelect: "none",
                          color: cell.adjacentMines > 0 ? NUMBER_COLORS[cell.adjacentMines] : "transparent",
                          transition: "background 0.1s",
                        }}
                        whileTap={!cell.isRevealed ? { scale: 0.9 } : undefined}
                      >
                        {cell.isFlagged && !cell.isRevealed
                          ? "🚩"
                          : cell.isRevealed && cell.isMine
                          ? "💣"
                          : cell.isRevealed && cell.adjacentMines > 0
                          ? cell.adjacentMines
                          : ""}
                      </motion.div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        ) : null}

        {/* ── Win modal ── */}
        <LevelCompleteModal
          visible={showWin}
          levelName={`${DIFF_LABELS[difficulty].label} · ${timeElapsed}s`}
          score={score}
          bonus={0}
          onContinue={() => setPhase("menu")}
          isFinalLevel={false}
        />

        {/* ── Lose modal ── */}
        <GameOverModal
          visible={showLose}
          score={0}
          bestScore={localScore.bestScore}
          onRetry={handleStart}
          onHome={() => router.back()}
        />
      </div>
    </GameWrapper>
  );
}
