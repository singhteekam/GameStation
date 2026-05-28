"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─── Types & constants ─────────────────────────────────────────────────────────

type Phase = "idle" | "showing" | "input" | "over";

const COLORS = [
  { id: "red",    base: "#7f0c1b", lit: "#FF1744", shadow: "rgba(255,23,68,0.8)",   label: "🔴" },
  { id: "blue",   base: "#0a3d6b", lit: "#2196F3", shadow: "rgba(33,150,243,0.8)",  label: "🔵" },
  { id: "yellow", base: "#665200", lit: "#FFD600", shadow: "rgba(255,214,0,0.8)",   label: "🟡" },
  { id: "green",  base: "#1a4d1a", lit: "#4CAF50", shadow: "rgba(76,175,80,0.8)",   label: "🟢" },
] as const;

// ─── Sub-components ────────────────────────────────────────────────────────────

function ColorButton({
  colorIndex,
  isLit,
  isDisabled,
  onClick,
}: {
  colorIndex: number;
  isLit: boolean;
  isDisabled: boolean;
  onClick: () => void;
}) {
  const color = COLORS[colorIndex];

  return (
    <motion.button
      onClick={onClick}
      disabled={isDisabled}
      aria-label={`${color.id} button`}
      className="rounded-2xl select-none"
      style={{
        minHeight: 140,
        minWidth: 140,
        width: "100%",
        aspectRatio: "1",
        background: isLit ? color.lit : color.base,
        boxShadow: isLit
          ? `0 0 32px ${color.shadow}, 0 0 64px ${color.shadow}, inset 0 0 20px rgba(255,255,255,0.15)`
          : "0 2px 8px rgba(0,0,0,0.5), inset 0 0 12px rgba(0,0,0,0.3)",
        border: isLit
          ? `2px solid rgba(255,255,255,0.4)`
          : "2px solid rgba(255,255,255,0.06)",
        cursor: isDisabled ? "default" : "pointer",
        transition: "background 0.08s ease, box-shadow 0.08s ease, border 0.08s ease",
        WebkitTapHighlightColor: "transparent",
      }}
      animate={isLit ? { scale: 1.08 } : { scale: 1 }}
      transition={{ duration: 0.08 }}
      whileTap={isDisabled ? {} : { scale: 0.95 }}
    >
      <span
        className="text-3xl pointer-events-none select-none"
        style={{ filter: isLit ? "drop-shadow(0 0 8px rgba(255,255,255,0.6))" : "brightness(0.5)" }}
      >
        {color.label}
      </span>
    </motion.button>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function SimonSaysGame() {
  const router = useRouter();

  const [phase, setPhase]           = useState<Phase>("idle");
  const [sequence, setSequence]     = useState<number[]>([]);
  const [inputIndex, setInputIndex] = useState(0);
  const [lit, setLit]               = useState(-1);
  const [round, setRound]           = useState(0);
  const [score, setScore]           = useState(0);
  const [bestScore, setBestScore]   = useState(0);
  const [statusText, setStatusText] = useState("Press Start to play!");
  const [wrongFlash, setWrongFlash] = useState(false);

  // Refs for stable references inside callbacks
  const phaseRef    = useRef<Phase>("idle");
  const timeoutRefs = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Load best score on mount
  useEffect(() => {
    scoreService.getStats("simon-says").then((s) => setBestScore(s.bestScore));
  }, []);

  // Keep phaseRef in sync
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      timeoutRefs.current.forEach(clearTimeout);
    };
  }, []);

  const clearAllTimeouts = () => {
    timeoutRefs.current.forEach(clearTimeout);
    timeoutRefs.current = [];
  };

  const addTimeout = (fn: () => void, delay: number) => {
    const id = setTimeout(fn, delay);
    timeoutRefs.current.push(id);
    return id;
  };

  // ── Flash sequence ──────────────────────────────────────────────────────────
  const playSequence = useCallback((seq: number[]) => {
    setPhase("showing");
    phaseRef.current = "showing";
    setStatusText("Watch carefully...");
    setLit(-1);

    // Each step: 500ms on, 200ms off
    const FLASH_ON  = 500;
    const FLASH_OFF = 200;

    seq.forEach((colorIdx, i) => {
      const onTime  = i * (FLASH_ON + FLASH_OFF);
      const offTime = onTime + FLASH_ON;

      addTimeout(() => setLit(colorIdx), onTime);
      addTimeout(() => setLit(-1), offTime);
    });

    // After all flashes, switch to input mode
    const totalTime = seq.length * (FLASH_ON + FLASH_OFF) + 300;
    addTimeout(() => {
      setPhase("input");
      setInputIndex(0);
      setStatusText("Your turn!");
    }, totalTime);
  }, []);

  // ── Start / Next round ──────────────────────────────────────────────────────
  const startGame = () => {
    clearAllTimeouts();
    setScore(0);
    setRound(1);
    setWrongFlash(false);
    const firstStep = Math.floor(Math.random() * 4);
    const newSeq = [firstStep];
    setSequence(newSeq);
    playSequence(newSeq);
  };

  const nextRound = useCallback((currentSeq: number[]) => {
    const newStep = Math.floor(Math.random() * 4);
    const newSeq  = [...currentSeq, newStep];
    setSequence(newSeq);
    setRound(newSeq.length);
    playSequence(newSeq);
  }, [playSequence]);

  // ── Player input ────────────────────────────────────────────────────────────
  const handleButtonPress = useCallback((colorIdx: number) => {
    if (phaseRef.current !== "input") return;

    setPhase("showing"); // lock out further taps while processing
    phaseRef.current = "showing";

    setSequence((currentSeq) => {
      setInputIndex((currentInput) => {
        const expected = currentSeq[currentInput];

        if (colorIdx !== expected) {
          // Wrong — game over
          setLit(colorIdx);
          setWrongFlash(true);
          setStatusText("Wrong! Game over!");
          setScore((currentScore) => {
            const finalScore = currentScore;
            scoreService.saveScore("simon-says", finalScore);
            setBestScore((prev) => Math.max(prev, finalScore));
            return finalScore;
          });
          addTimeout(() => {
            setLit(-1);
            setPhase("over");
            phaseRef.current = "over";
          }, 600);
          return currentInput;
        }

        // Brief lit feedback
        setLit(colorIdx);
        addTimeout(() => setLit(-1), 200);

        const nextInput = currentInput + 1;

        if (nextInput === currentSeq.length) {
          // Full sequence complete!
          setScore((prev) => {
            const newScore = prev + 1;
            return newScore;
          });
          setStatusText("Correct! Keep going...");
          addTimeout(() => {
            nextRound(currentSeq);
          }, 700);
          return 0;
        }

        // More steps left
        addTimeout(() => {
          setPhase("input");
          phaseRef.current = "input";
        }, 250);

        return nextInput;
      });
      return currentSeq;
    });
  }, [nextRound]);

  const isDisabled = phase !== "input";

  return (
    <GameWrapper
      gameSlug="simon-says"
      title="Simon Says"
      score={score}
      lives={0}
      maxLives={0}
    >
      <div className="relative flex flex-col items-center justify-center w-full min-h-full py-6 px-4 gap-6">

        {/* ── Idle / Start screen ── */}
        <AnimatePresence>
          {phase === "idle" && (
            <motion.div
              className="flex flex-col items-center text-center gap-5 max-w-xs"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
            >
              <motion.div
                animate={{ rotate: [0, -8, 8, -4, 4, 0] }}
                transition={{ repeat: Infinity, duration: 3.5, repeatDelay: 1 }}
                className="text-7xl"
                style={{ filter: "drop-shadow(0 0 20px rgba(255,153,51,0.5))" }}
              >
                🎮
              </motion.div>

              <div>
                <h1 className="font-heading text-3xl font-semibold text-white mb-2">Simon Says</h1>
                <p className="text-white/50 text-sm leading-relaxed">
                  Watch the color sequence, then repeat it in the same order. Each round adds one more step!
                </p>
              </div>

              {/* Color preview */}
              <div className="flex gap-3">
                {COLORS.map((c) => (
                  <div
                    key={c.id}
                    className="w-10 h-10 rounded-xl"
                    style={{ background: c.lit, boxShadow: `0 0 12px ${c.shadow}` }}
                  />
                ))}
              </div>

              {bestScore > 0 && (
                <p className="text-white/40 text-sm font-heading">
                  🏆 Best: <span style={{ color: "#FF9933" }}>{bestScore} rounds</span>
                </p>
              )}

              <button onClick={startGame} className="game-btn game-btn-primary px-12 py-3 text-base">
                ▶ Start Game
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Active game ── */}
        <AnimatePresence>
          {phase !== "idle" && (
            <motion.div
              className="flex flex-col items-center gap-6 w-full max-w-sm"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {/* Round & score info */}
              <div className="flex items-center justify-between w-full px-2">
                <div className="flex flex-col items-center">
                  <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Round</span>
                  <span className="font-heading text-2xl font-bold text-white">{round}</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Score</span>
                  <span className="font-heading text-2xl font-bold" style={{ color: "#FF9933" }}>{score}</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Best</span>
                  <span className="font-heading text-2xl font-bold text-white/60">{bestScore}</span>
                </div>
              </div>

              {/* 2×2 color grid */}
              <motion.div
                className="grid gap-3 w-full"
                style={{ gridTemplateColumns: "1fr 1fr" }}
                animate={wrongFlash ? { x: [-6, 6, -5, 5, -3, 3, 0] } : {}}
                transition={{ duration: 0.35 }}
              >
                {COLORS.map((_, idx) => (
                  <ColorButton
                    key={idx}
                    colorIndex={idx}
                    isLit={lit === idx}
                    isDisabled={isDisabled}
                    onClick={() => handleButtonPress(idx)}
                  />
                ))}
              </motion.div>

              {/* Status text */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={statusText}
                  className="text-center"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <p
                    className="font-heading text-base font-semibold"
                    style={{
                      color: phase === "over"
                        ? "#FF1744"
                        : phase === "input"
                          ? "#4CAF50"
                          : "#FF9933",
                    }}
                  >
                    {statusText}
                  </p>
                  {phase === "input" && (
                    <p className="text-white/30 text-xs mt-1">
                      Step {inputIndex + 1} of {sequence.length}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Game over actions */}
              <AnimatePresence>
                {phase === "over" && (
                  <motion.div
                    className="flex flex-col items-center gap-4 w-full"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ delay: 0.3, duration: 0.3 }}
                  >
                    <div
                      className="w-full text-center py-4 px-6 rounded-xl"
                      style={{
                        background: "rgba(255,23,68,0.1)",
                        border: "1px solid rgba(255,23,68,0.3)",
                      }}
                    >
                      <p className="font-heading font-semibold text-white text-lg">
                        You reached Round {round}
                      </p>
                      {score >= bestScore && score > 0 && (
                        <p className="text-sm mt-1" style={{ color: "#FF9933" }}>
                          🏆 New best score!
                        </p>
                      )}
                    </div>

                    <div className="flex gap-3 w-full">
                      <button onClick={startGame} className="game-btn game-btn-primary flex-1 py-3">
                        🔄 Play Again
                      </button>
                      <button onClick={() => router.back()} className="game-btn game-btn-outline flex-1 py-3">
                        🏠 Hub
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
