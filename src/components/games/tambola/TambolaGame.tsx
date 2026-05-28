"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { useTambola } from "./useTambola";
import type { TambolaTicket, TambolaWin, TambolaWinType } from "@/types";

// ─── Ticket display ───────────────────────────────────────────────────────────

function Ticket({
  ticket, ticketIdx, calledNumbers, onMark, wins,
}: {
  ticket: TambolaTicket; ticketIdx: number;
  calledNumbers: number[]; onMark: (ti: number, n: number) => void;
  wins: TambolaWin[];
}) {
  const calledSet = new Set(calledNumbers);

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        border: "1px solid rgba(255,153,51,0.35)",
        boxShadow: "0 0 20px rgba(255,153,51,0.08)",
        background: "rgba(17,24,39,0.95)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 py-1.5"
        style={{ background: "linear-gradient(135deg, rgba(255,153,51,0.3), rgba(19,136,8,0.2))" }}
      >
        <span className="font-heading font-semibold text-white text-xs">Ticket {ticketIdx + 1}</span>
        <div className="flex gap-1">
          {wins.filter((w) => w.achieved).map((w) => (
            <span key={w.type} className="text-[10px] px-1.5 py-0.5 rounded-full font-heading font-semibold"
              style={{ background: "rgba(19,136,8,0.3)", color: "#69F0AE", border: "1px solid rgba(19,136,8,0.4)" }}>
              ✓ {w.label}
            </span>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="p-2 grid gap-1" style={{ gridTemplateRows: "repeat(3, 1fr)" }}>
        {ticket.rows.map((row, ri) => (
          <div key={ri} className="grid gap-1" style={{ gridTemplateColumns: "repeat(9, 1fr)" }}>
            {row.map((cell, ci) => {
              if (cell === null) {
                return (
                  <div key={ci} className="rounded aspect-square"
                    style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }} />
                );
              }
              const isCalled  = calledSet.has(cell);
              const isMarked  = ticket.markedNumbers.has(cell);
              const canMark   = isCalled && !isMarked;
              const missed    = isCalled && !isMarked; // not yet marked by player

              return (
                <motion.button
                  key={ci}
                  onClick={() => canMark && onMark(ticketIdx, cell)}
                  whileTap={canMark ? { scale: 0.9 } : undefined}
                  className="rounded aspect-square flex items-center justify-center font-heading font-semibold"
                  style={{
                    background: isMarked
                      ? "linear-gradient(135deg, #FF9933, #FF6B00)"
                      : missed
                      ? "rgba(255,153,51,0.12)"
                      : "rgba(255,255,255,0.07)",
                    border: isMarked
                      ? "1px solid #FF9933"
                      : isCalled
                      ? "1px solid rgba(255,153,51,0.5)"
                      : "1px solid rgba(255,255,255,0.12)",
                    color: isMarked ? "#fff" : isCalled ? "#FF9933" : "rgba(255,255,255,0.7)",
                    fontSize: "clamp(8px, 2vw, 13px)",
                    cursor: canMark ? "pointer" : "default",
                    boxShadow: isMarked ? "0 0 8px rgba(255,153,51,0.4)" : "none",
                    transition: "all 0.2s",
                  }}
                >
                  {isMarked ? "✓" : cell}
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Called numbers board ─────────────────────────────────────────────────────

function CalledBoard({ called, latest }: { called: number[]; latest: number | null }) {
  const calledSet = new Set(called);
  return (
    <div className="rounded-xl p-3"
      style={{ background: "rgba(10,10,26,0.8)", border: "1px solid rgba(255,255,255,0.08)" }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-white/50 font-heading uppercase tracking-wider">Called Numbers</span>
        <span className="text-xs text-white/50">{called.length} / 90</span>
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(10, 1fr)" }}>
        {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => {
          const isCalled  = calledSet.has(n);
          const isLatest  = n === latest;
          return (
            <motion.div
              key={n}
              animate={isLatest ? { scale: [1, 1.3, 1] } : {}}
              transition={{ duration: 0.4 }}
              className="flex items-center justify-center rounded font-heading font-semibold"
              style={{
                width: "100%", aspectRatio: "1",
                background: isLatest
                  ? "linear-gradient(135deg, #FF9933, #FF6B00)"
                  : isCalled
                  ? "rgba(255,153,51,0.25)"
                  : "rgba(255,255,255,0.04)",
                color: isLatest ? "#fff" : isCalled ? "#FF9933" : "rgba(255,255,255,0.25)",
                fontSize: "clamp(7px, 1.5vw, 11px)",
                border: isLatest ? "1px solid #FF9933" : "1px solid rgba(255,255,255,0.06)",
                boxShadow: isLatest ? "0 0 12px rgba(255,153,51,0.6)" : "none",
              }}
            >
              {n}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Win type labels ──────────────────────────────────────────────────────────

const WIN_LABELS: Record<TambolaWinType, { label: string; emoji: string; color: string }> = {
  earlyFive:  { label: "Early Five!",  emoji: "🖐️", color: "#FF9933" },
  topLine:    { label: "Top Line!",    emoji: "🏆", color: "#FFD700" },
  middleLine: { label: "Middle Line!", emoji: "🎯", color: "#00F5FF" },
  bottomLine: { label: "Bottom Line!", emoji: "🎴", color: "#CC00FF" },
  fullHouse:  { label: "Full House!",  emoji: "🎉", color: "#138808" },
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function TambolaGame() {
  const router = useRouter();
  const [ticketCount, setCount] = useState<1 | 2 | 4>(1);
  const [phase, setPhase]       = useState<"menu" | "playing" | "over">("menu");

  const {
    tickets, calledNumbers, latestNumber, wins, newWins,
    running, gameOver, startGame, markNumber, stopGame, togglePause,
  } = useTambola(ticketCount);

  const handleStart = () => {
    startGame();
    setPhase("playing");
  };

  // Celebrate full house
  React.useEffect(() => {
    if (newWins.includes("fullHouse")) {
      confetti({ particleCount: 200, spread: 100, colors: ["#FF9933","#fff","#138808"] });
    }
  }, [newWins]);

  React.useEffect(() => {
    if (gameOver) setPhase("over");
  }, [gameOver]);

  return (
    <GameWrapper gameSlug="tambola" title="Tambola" score={calledNumbers.length} lives={1} maxLives={1}>
      <div className="relative flex flex-col items-center w-full h-full overflow-y-auto py-4 px-2 gap-4">

        {/* ── Win toast ── */}
        <AnimatePresence>
          {newWins.length > 0 && (
            <motion.div
              className="fixed top-20 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2"
              initial={{ opacity: 0, y: -20, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
            >
              {newWins.map((wt) => (
                <div key={wt} className="px-5 py-3 rounded-2xl text-center font-heading font-semibold text-lg shadow-2xl"
                  style={{
                    background: `linear-gradient(135deg, ${WIN_LABELS[wt].color}44, rgba(10,10,26,0.95))`,
                    border: `2px solid ${WIN_LABELS[wt].color}`,
                    color: "#fff",
                  }}>
                  {WIN_LABELS[wt].emoji} {WIN_LABELS[wt].label}
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Menu ── */}
        <AnimatePresence>
          {phase === "menu" && (
            <motion.div
              className="flex flex-col items-center text-center max-w-sm gap-4 px-4"
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            >
              <div className="text-7xl">🎴</div>
              <h1 className="font-heading text-3xl font-semibold text-white">Tambola</h1>
              <p className="text-white/50 text-sm">India's favourite Housie! Numbers are called automatically every 2 seconds. Mark them on your ticket to win!</p>

              <div>
                <p className="text-xs text-white/50 font-heading uppercase tracking-wider mb-2">How many tickets?</p>
                <div className="flex gap-2">
                  {([1, 2, 4] as const).map((n) => (
                    <button key={n} onClick={() => setCount(n)}
                      className="w-14 h-14 rounded-xl font-heading font-semibold text-xl transition-all"
                      style={{
                        background: ticketCount === n
                          ? "linear-gradient(135deg, #FF9933, #FF6B00)"
                          : "rgba(255,255,255,0.07)",
                        border: ticketCount === n ? "1px solid #FF9933" : "1px solid rgba(255,255,255,0.12)",
                        color: ticketCount === n ? "#fff" : "rgba(255,255,255,0.6)",
                      }}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="glass-card p-4 text-left w-full text-sm text-white/60 space-y-1">
                <p>🏆 <strong className="text-white/80">Full House</strong> — all 15 numbers marked</p>
                <p>🔝 <strong className="text-white/80">Top/Middle/Bottom Line</strong> — complete a row</p>
                <p>🖐️ <strong className="text-white/80">Early Five</strong> — first 5 numbers</p>
              </div>

              <button onClick={handleStart} className="game-btn game-btn-primary w-full py-3 text-base">
                🎴 Start Game
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Playing ── */}
        {phase === "playing" && tickets.length > 0 && (
          <div className="flex flex-col gap-4 w-full max-w-lg">
            {/* Latest number display */}
            <div className="flex items-center justify-center gap-4">
              <AnimatePresence mode="wait">
                {latestNumber && (
                  <motion.div
                    key={latestNumber}
                    className="flex flex-col items-center justify-center rounded-full font-heading font-semibold"
                    style={{
                      width: 72, height: 72,
                      background: "linear-gradient(135deg, #FF9933, #FF6B00)",
                      boxShadow: "0 0 30px rgba(255,153,51,0.5)",
                      fontSize: "1.8rem", color: "#fff",
                    }}
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 300, damping: 18 }}
                  >
                    {latestNumber}
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="flex flex-col gap-1">
                <button onClick={togglePause}
                  className="game-btn game-btn-outline px-4 py-2 text-sm">
                  {running ? "⏸ Pause" : "▶ Resume"}
                </button>
                <button onClick={() => { stopGame(); setPhase("menu"); }}
                  className="text-xs text-white/40 hover:text-white transition-colors px-2">
                  ✕ Stop
                </button>
              </div>
            </div>

            {/* Tickets */}
            <div className={`grid gap-3 ${ticketCount > 1 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
              {tickets.map((ticket, ti) => (
                <Ticket
                  key={ti}
                  ticket={ticket}
                  ticketIdx={ti}
                  calledNumbers={calledNumbers}
                  onMark={markNumber}
                  wins={wins[ti] ?? []}
                />
              ))}
            </div>

            {/* Called numbers board */}
            <CalledBoard called={calledNumbers} latest={latestNumber} />
          </div>
        )}

        {/* ── Game Over ── */}
        {phase === "over" && (
          <motion.div
            className="flex flex-col items-center text-center gap-4 max-w-sm"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
          >
            <div className="text-6xl">🎴</div>
            <h2 className="font-heading text-2xl font-semibold text-white">All numbers called!</h2>
            <p className="text-white/50 text-sm">All 90 numbers have been called.</p>
            <div className="flex gap-3">
              <button onClick={() => setPhase("menu")} className="game-btn game-btn-primary px-6 py-3">Play Again</button>
              <button onClick={() => router.back()} className="game-btn game-btn-outline px-6 py-3">🏠 Hub</button>
            </div>
          </motion.div>
        )}
      </div>
    </GameWrapper>
  );
}
