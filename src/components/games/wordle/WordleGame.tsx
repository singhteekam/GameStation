"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { useWordle } from "./useWordle";
import { getDailyWord, getRandomWord } from "./wordList";
import { useLocalScore } from "@/hooks/useLocalScore";
import type { TileState } from "@/types";

// ─── Tile colour map ──────────────────────────────────────────────────────────
const TILE_COLORS: Record<TileState, { bg: string; border: string; text: string }> = {
  empty:   { bg: "rgba(255,255,255,0.04)", border: "rgba(255,255,255,0.2)",  text: "#fff" },
  filled:  { bg: "rgba(255,255,255,0.08)", border: "rgba(255,255,255,0.5)",  text: "#fff" },
  correct: { bg: "#138808",                 border: "#138808",                text: "#fff" },
  present: { bg: "#FF9933",                 border: "#FF9933",                text: "#fff" },
  absent:  { bg: "rgba(255,255,255,0.08)", border: "rgba(255,255,255,0.08)", text: "rgba(255,255,255,0.45)" },
};

const KEY_COLORS: Record<string, string> = {
  correct: "#138808",
  present: "#FF9933",
  absent:  "rgba(255,255,255,0.08)",
};

const KEYBOARD_ROWS = [
  ["Q","W","E","R","T","Y","U","I","O","P"],
  ["A","S","D","F","G","H","J","K","L"],
  ["ENTER","Z","X","C","V","B","N","M","⌫"],
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function Tile({
  letter, state, delay, isRevealing,
}: {
  letter: string; state: TileState; delay: number; isRevealing: boolean;
}) {
  const colors = TILE_COLORS[state];
  return (
    <motion.div
      className="flex items-center justify-center rounded-lg font-heading font-semibold text-xl select-none"
      style={{
        width: 52, height: 52,
        background: colors.bg,
        border: `2px solid ${colors.border}`,
        color: colors.text,
        transformStyle: "preserve-3d",
      }}
      animate={isRevealing && state !== "empty" && state !== "filled"
        ? { rotateX: [0, -90, 0], background: [TILE_COLORS.filled.bg, colors.bg] }
        : {}}
      transition={{ delay: delay * 0.35, duration: 0.5 }}
    >
      {letter}
    </motion.div>
  );
}

function KeyboardKey({
  label, state, onClick,
}: {
  label: string; state?: string; onClick: () => void;
}) {
  const bg = state ? KEY_COLORS[state] ?? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.12)";
  const wide = label === "ENTER" || label === "⌫";
  return (
    <motion.button
      onClick={onClick}
      whileTap={{ scale: 0.92 }}
      className="rounded-lg font-heading font-semibold text-white flex items-center justify-center"
      style={{
        height: 46,
        minWidth: wide ? 56 : 32,
        width: wide ? 56 : 32,
        background: bg,
        border: "1px solid rgba(255,255,255,0.1)",
        fontSize: wide ? "0.7rem" : "0.9rem",
        cursor: "pointer",
        transition: "background 0.3s",
      }}
    >
      {label}
    </motion.button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

type GameMode = "menu" | "daily" | "random";

export default function WordleGame() {
  const router = useRouter();
  const { saveScore } = useLocalScore("wordle");

  const [mode, setMode]       = useState<GameMode>("menu");
  const [answer, setAnswer]   = useState("");

  const {
    rows, currentRow, status, keyboard, message, revealRow,
    addLetter, deleteLetter, submitGuess, resetGame,
  } = useWordle(answer);

  // Physical keyboard
  useEffect(() => {
    if (mode === "menu") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key;
      if (key === "Enter")     submitGuess();
      else if (key === "Backspace") deleteLetter();
      else if (/^[a-zA-Z]$/.test(key)) addLetter(key.toUpperCase());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, addLetter, deleteLetter, submitGuess]);

  // Win celebration
  useEffect(() => {
    if (status === "won") {
      saveScore(100 + (6 - currentRow) * 20);
      confetti({ particleCount: 120, spread: 70, colors: ["#FF9933","#fff","#138808"], origin: { y: 0.5 } });
    }
  }, [status, currentRow, saveScore]);

  const startGame = (m: "daily" | "random") => {
    const word = m === "daily" ? getDailyWord() : getRandomWord();
    setAnswer(word);
    resetGame(word);
    setMode(m);
  };

  const handleKey = useCallback((label: string) => {
    if (label === "ENTER") submitGuess();
    else if (label === "⌫") deleteLetter();
    else addLetter(label);
  }, [submitGuess, deleteLetter, addLetter]);

  return (
    <GameWrapper gameSlug="wordle" title="Wordle" score={0} lives={6 - currentRow} maxLives={6}>
      <div className="relative flex flex-col items-center justify-center w-full min-h-full py-4 px-2">

        {/* ── Menu ── */}
        <AnimatePresence>
          {mode === "menu" && (
            <motion.div
              className="flex flex-col items-center text-center px-6 max-w-xs gap-4"
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            >
              <motion.div animate={{ rotate: [0, -5, 5, 0] }} transition={{ repeat: Infinity, duration: 3 }} className="text-7xl">🔤</motion.div>
              <h1 className="font-heading text-3xl font-semibold text-white">Wordle</h1>
              <p className="text-white/50 text-sm">Guess the 5-letter word in 6 tries. Green = correct spot. Orange = wrong spot.</p>

              <div className="flex gap-3 w-full">
                <button onClick={() => startGame("daily")} className="game-btn game-btn-primary flex-1 text-sm py-3">
                  📅 Daily Word
                </button>
                <button onClick={() => startGame("random")} className="game-btn game-btn-outline flex-1 text-sm py-3">
                  🎲 Random
                </button>
              </div>
              <p className="text-white/30 text-xs">Type letters · Enter to submit · Backspace to delete</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game ── */}
        {mode !== "menu" && (
          <div className="flex flex-col items-center gap-4 w-full max-w-sm">

            {/* Mode badge */}
            <div className="flex items-center gap-2">
              <span className="text-xs px-3 py-1 rounded-full font-heading font-semibold"
                style={{ background: "rgba(255,153,51,0.15)", color: "#FF9933", border: "1px solid rgba(255,153,51,0.3)" }}>
                {mode === "daily" ? "📅 Daily Word" : "🎲 Random"}
              </span>
              <button onClick={() => startGame("random")} className="text-xs text-white/40 hover:text-white transition-colors">New word</button>
            </div>

            {/* Toast message */}
            <AnimatePresence>
              {message && (
                <motion.div
                  className="absolute top-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-sm font-heading font-semibold text-white"
                  style={{ background: "rgba(0,0,0,0.85)", border: "1px solid rgba(255,255,255,0.15)" }}
                  initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                >
                  {message}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tile grid */}
            <div className="flex flex-col gap-1.5">
              {rows.map((row, ri) => (
                <motion.div
                  key={ri}
                  className="flex gap-1.5"
                  animate={row.shaking ? { x: [-8, 8, -6, 6, -4, 4, 0] } : {}}
                  transition={{ duration: 0.35 }}
                >
                  {row.tiles.map((tile, ci) => (
                    <Tile
                      key={ci}
                      letter={tile.letter}
                      state={tile.state}
                      delay={ci}
                      isRevealing={revealRow === ri}
                    />
                  ))}
                </motion.div>
              ))}
            </div>

            {/* Result banners */}
            {status === "won" && (
              <motion.div
                className="text-center py-3 px-6 rounded-xl"
                style={{ background: "rgba(19,136,8,0.2)", border: "1px solid rgba(19,136,8,0.4)" }}
                initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
              >
                <p className="font-heading font-semibold text-white">🎉 Brilliant!</p>
                <p className="text-white/60 text-sm">Solved in {currentRow} {currentRow === 1 ? "try" : "tries"}</p>
              </motion.div>
            )}
            {status === "lost" && (
              <motion.div
                className="text-center py-3 px-6 rounded-xl"
                style={{ background: "rgba(255,23,68,0.15)", border: "1px solid rgba(255,23,68,0.3)" }}
                initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
              >
                <p className="font-heading font-semibold text-white">😞 The word was <strong style={{ color: "#FF9933" }}>{answer}</strong></p>
              </motion.div>
            )}

            {(status === "won" || status === "lost") && (
              <div className="flex gap-3">
                <button onClick={() => startGame("random")} className="game-btn game-btn-primary text-sm px-5 py-2.5">🔄 Play Again</button>
                <button onClick={() => router.back()} className="game-btn game-btn-outline text-sm px-5 py-2.5">🏠 Hub</button>
              </div>
            )}

            {/* On-screen keyboard */}
            <div className="flex flex-col items-center gap-1.5 mt-2 w-full">
              {KEYBOARD_ROWS.map((row, ri) => (
                <div key={ri} className="flex gap-1">
                  {row.map((key) => (
                    <KeyboardKey
                      key={key}
                      label={key}
                      state={keyboard[key]}
                      onClick={() => handleKey(key)}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </GameWrapper>
  );
}
