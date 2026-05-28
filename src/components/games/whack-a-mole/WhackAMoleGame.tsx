"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─── Types & constants ─────────────────────────────────────────────────────────

type MoleState = "hidden" | "showing" | "hit";

interface Hole {
  id: number;
  state: MoleState;
}

const TOTAL_HOLES    = 9;
const GAME_DURATION  = 60;       // seconds
const MAX_MISSES     = 5;
const SPAWN_INTERVAL = 800;      // ms between spawn attempts
const COMBO_TRIGGER  = 3;        // hits in a row to trigger combo toast

// Duration a mole stays visible before it hides automatically
function moleDuration(score: number): number {
  return Math.max(400, 1200 - score * 30);
}

// ─── Hole component ────────────────────────────────────────────────────────────

function HoleCell({
  hole,
  onWhack,
}: {
  hole: Hole;
  onWhack: (id: number) => void;
}) {
  const isShowing = hole.state === "showing";
  const isHit     = hole.state === "hit";
  const active    = isShowing || isHit;

  return (
    <div
      className="relative flex items-end justify-center overflow-hidden"
      style={{
        aspectRatio: "1",
        borderRadius: "50%",
        background: active ? "rgba(40,20,10,0.9)" : "rgba(20,10,5,0.85)",
        border: active
          ? "2px solid rgba(255,153,51,0.4)"
          : "2px solid rgba(255,255,255,0.06)",
        boxShadow: active
          ? "inset 0 -6px 16px rgba(0,0,0,0.6), 0 0 20px rgba(255,153,51,0.15)"
          : "inset 0 -6px 16px rgba(0,0,0,0.6)",
        cursor: isShowing ? "pointer" : "default",
        minWidth: 80,
        minHeight: 80,
        transition: "border 0.12s ease, box-shadow 0.12s ease",
        WebkitTapHighlightColor: "transparent",
        userSelect: "none",
      }}
      onClick={() => isShowing && onWhack(hole.id)}
    >
      {/* Dirt rim at bottom */}
      <div
        className="absolute bottom-0 left-0 right-0"
        style={{
          height: "28%",
          background: "linear-gradient(to top, #3d2008, #5a3010)",
          borderRadius: "0 0 50% 50% / 0 0 100% 100%",
          zIndex: 2,
        }}
      />

      {/* Mole */}
      <AnimatePresence>
        {active && (
          <motion.div
            key={`mole-${hole.id}`}
            className="absolute flex flex-col items-center justify-center z-10"
            style={{ bottom: "20%", width: "70%", height: "70%" }}
            initial={{ y: "100%", scale: 0.8 }}
            animate={
              isHit
                ? { y: "100%", scale: 0.6, rotate: 20 }
                : { y: "0%", scale: 1, rotate: 0 }
            }
            exit={{ y: "100%", scale: 0.7 }}
            transition={
              isHit
                ? { duration: 0.15, ease: "easeIn" }
                : { duration: 0.2, ease: "easeOut" }
            }
          >
            {/* Mole face */}
            <div
              className="flex flex-col items-center justify-center rounded-full w-full h-full relative"
              style={{
                background: isHit
                  ? "radial-gradient(circle at 40% 35%, #c0a060, #7a5020)"
                  : "radial-gradient(circle at 40% 35%, #d4a060, #8b5e25)",
                boxShadow: isHit
                  ? "none"
                  : "0 2px 8px rgba(0,0,0,0.4), 0 0 12px rgba(255,153,51,0.2)",
              }}
            >
              {/* Eyes */}
              {!isHit && (
                <>
                  <div className="absolute flex gap-2" style={{ top: "28%" }}>
                    <div className="w-2.5 h-2.5 rounded-full bg-gray-900" />
                    <div className="w-2.5 h-2.5 rounded-full bg-gray-900" />
                  </div>
                  {/* Nose */}
                  <div
                    className="absolute"
                    style={{
                      top: "46%",
                      width: "30%",
                      height: "18%",
                      background: "#e87878",
                      borderRadius: "50%",
                    }}
                  />
                  {/* Whiskers */}
                  <div className="absolute flex w-full justify-between px-1" style={{ top: "52%" }}>
                    <div style={{ width: "35%", height: 1.5, background: "rgba(0,0,0,0.35)", borderRadius: 2 }} />
                    <div style={{ width: "35%", height: 1.5, background: "rgba(0,0,0,0.35)", borderRadius: 2 }} />
                  </div>
                </>
              )}
              {/* Hit stars */}
              {isHit && (
                <span className="text-xl">💫</span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function WhackAMoleGame() {
  const router = useRouter();

  const [gamePhase, setGamePhase]   = useState<"idle" | "playing" | "over">("idle");
  const [holes, setHoles]           = useState<Hole[]>(
    Array.from({ length: TOTAL_HOLES }, (_, i) => ({ id: i, state: "hidden" }))
  );
  const [score, setScore]           = useState(0);
  const [missesLeft, setMissesLeft] = useState(MAX_MISSES);
  const [timeLeft, setTimeLeft]     = useState(GAME_DURATION);
  const [bestScore, setBestScore]   = useState(0);
  const [combo, setCombo]           = useState(0);
  const [showComboToast, setShowComboToast] = useState(false);
  const [comboToastKey, setComboToastKey]   = useState(0);

  // Refs
  const scoreRef        = useRef(0);
  const missesRef       = useRef(MAX_MISSES);
  const gamePhaseRef    = useRef<"idle" | "playing" | "over">("idle");
  const comboRef        = useRef(0);
  const spawnTimerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const moleTimers      = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  // Load best on mount
  useEffect(() => {
    scoreService.getStats("whack-a-mole").then((s) => setBestScore(s.bestScore));
  }, []);

  // Sync refs
  useEffect(() => { scoreRef.current = score; }, [score]);
  useEffect(() => { missesRef.current = missesLeft; }, [missesLeft]);
  useEffect(() => { gamePhaseRef.current = gamePhase; }, [gamePhase]);
  useEffect(() => { comboRef.current = combo; }, [combo]);

  const clearAllTimers = useCallback(() => {
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    if (countdownRef.current)  clearInterval(countdownRef.current);
    moleTimers.current.forEach(clearTimeout);
    moleTimers.current.clear();
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  // ── End game ──────────────────────────────────────────────────────────────────
  const endGame = useCallback((finalScore: number) => {
    clearAllTimers();
    setGamePhase("over");
    setHoles(Array.from({ length: TOTAL_HOLES }, (_, i) => ({ id: i, state: "hidden" })));
    scoreService.saveScore("whack-a-mole", finalScore);
    setBestScore((prev) => Math.max(prev, finalScore));
  }, [clearAllTimers]);

  // ── Hide mole helper ──────────────────────────────────────────────────────────
  const hideMole = useCallback((holeId: number, wasMissed: boolean) => {
    if (gamePhaseRef.current !== "playing") return;

    setHoles((prev) =>
      prev.map((h) => (h.id === holeId && h.state === "showing" ? { ...h, state: "hidden" } : h))
    );

    if (wasMissed) {
      setMissesLeft((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          endGame(scoreRef.current);
        }
        return Math.max(0, next);
      });
      // Miss resets combo
      setCombo(0);
      comboRef.current = 0;
    }
  }, [endGame]);

  // ── Spawn mole ────────────────────────────────────────────────────────────────
  const spawnMole = useCallback(() => {
    if (gamePhaseRef.current !== "playing") return;

    setHoles((prev) => {
      const hidden = prev.filter((h) => h.state === "hidden").map((h) => h.id);
      if (hidden.length === 0) return prev;

      const holeId = hidden[Math.floor(Math.random() * hidden.length)];
      const duration = moleDuration(scoreRef.current);

      // Schedule auto-hide (miss)
      const timer = setTimeout(() => {
        hideMole(holeId, true);
        moleTimers.current.delete(holeId);
      }, duration);

      moleTimers.current.set(holeId, timer);

      return prev.map((h) => (h.id === holeId ? { ...h, state: "showing" } : h));
    });
  }, [hideMole]);

  // ── Start game ────────────────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    clearAllTimers();

    setScore(0);
    setMissesLeft(MAX_MISSES);
    setTimeLeft(GAME_DURATION);
    setCombo(0);
    setHoles(Array.from({ length: TOTAL_HOLES }, (_, i) => ({ id: i, state: "hidden" })));
    scoreRef.current   = 0;
    missesRef.current  = MAX_MISSES;
    comboRef.current   = 0;

    setGamePhase("playing");
    gamePhaseRef.current = "playing";

    // Countdown timer
    countdownRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          endGame(scoreRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // Mole spawner
    spawnTimerRef.current = setInterval(spawnMole, SPAWN_INTERVAL);
  }, [clearAllTimers, endGame, spawnMole]);

  // ── Whack handler ─────────────────────────────────────────────────────────────
  const handleWhack = useCallback((holeId: number) => {
    if (gamePhaseRef.current !== "playing") return;

    // Cancel the auto-hide timer for this hole
    const timer = moleTimers.current.get(holeId);
    if (timer) {
      clearTimeout(timer);
      moleTimers.current.delete(holeId);
    }

    // Show hit animation, then hide
    setHoles((prev) =>
      prev.map((h) => (h.id === holeId ? { ...h, state: "hit" } : h))
    );

    setTimeout(() => {
      setHoles((prev) =>
        prev.map((h) => (h.id === holeId && h.state === "hit" ? { ...h, state: "hidden" } : h))
      );
    }, 150);

    // Update score
    setScore((prev) => {
      const next = prev + 1;
      scoreRef.current = next;
      return next;
    });

    // Combo tracking
    setCombo((prev) => {
      const next = prev + 1;
      comboRef.current = next;
      if (next > 0 && next % COMBO_TRIGGER === 0) {
        setComboToastKey((k) => k + 1);
        setShowComboToast(true);
        setTimeout(() => setShowComboToast(false), 1200);
      }
      return next;
    });
  }, []);

  // Timer color
  const timerColor = timeLeft <= 10 ? "#FF1744" : timeLeft <= 20 ? "#FFD600" : "#4CAF50";

  return (
    <GameWrapper
      gameSlug="whack-a-mole"
      title="Whack-a-Mole"
      score={score}
      lives={missesLeft}
      maxLives={MAX_MISSES}
      mobileHintText="Tap the moles!"
    >
      <div className="relative flex flex-col items-center justify-center w-full min-h-full py-4 px-4 gap-4">

        {/* ── Idle screen ── */}
        <AnimatePresence>
          {gamePhase === "idle" && (
            <motion.div
              className="flex flex-col items-center text-center gap-5 max-w-xs"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
            >
              <motion.div
                animate={{ y: [0, -10, 0], rotate: [0, -5, 5, 0] }}
                transition={{ repeat: Infinity, duration: 2.5 }}
                className="text-7xl"
              >
                🔨
              </motion.div>

              <div>
                <h1 className="font-heading text-3xl font-semibold text-white mb-2">Whack-a-Mole</h1>
                <p className="text-white/50 text-sm leading-relaxed">
                  Tap the moles before they hide! You have {GAME_DURATION} seconds and {MAX_MISSES} misses. Hit 3 in a row for a combo!
                </p>
              </div>

              {bestScore > 0 && (
                <p className="text-white/40 text-sm font-heading">
                  🏆 Best: <span style={{ color: "#FF9933" }}>{bestScore}</span>
                </p>
              )}

              <button onClick={startGame} className="game-btn game-btn-primary px-12 py-3 text-base">
                ▶ Start Game
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Playing screen ── */}
        <AnimatePresence>
          {gamePhase === "playing" && (
            <motion.div
              className="flex flex-col items-center w-full max-w-sm gap-4"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {/* HUD row */}
              <div
                className="flex items-center justify-between w-full px-2 py-2 rounded-xl"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                {/* Score */}
                <div className="flex flex-col items-center min-w-[60px]">
                  <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Score</span>
                  <motion.span
                    key={score}
                    className="font-heading text-2xl font-bold"
                    style={{ color: "#FF9933" }}
                    initial={{ scale: 1.4 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.15 }}
                  >
                    {score}
                  </motion.span>
                </div>

                {/* Timer */}
                <div className="flex flex-col items-center">
                  <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Time</span>
                  <motion.span
                    key={timeLeft}
                    className="font-heading text-3xl font-bold"
                    style={{ color: timerColor }}
                    animate={timeLeft <= 10 ? { scale: [1, 1.15, 1] } : {}}
                    transition={{ duration: 0.3 }}
                  >
                    {timeLeft}
                  </motion.span>
                </div>

                {/* Misses (hearts) */}
                <div className="flex flex-col items-center min-w-[60px]">
                  <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Lives</span>
                  <div className="flex gap-0.5 mt-0.5">
                    {Array.from({ length: MAX_MISSES }).map((_, i) => (
                      <motion.span
                        key={i}
                        className="text-base leading-none"
                        style={{ opacity: i < missesLeft ? 1 : 0.18 }}
                        animate={i === missesLeft ? { scale: [1.4, 1] } : {}}
                        transition={{ duration: 0.2 }}
                      >
                        ❤️
                      </motion.span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Combo toast */}
              <div className="relative h-8 w-full flex items-center justify-center">
                <AnimatePresence>
                  {showComboToast && (
                    <motion.div
                      key={comboToastKey}
                      className="absolute font-heading font-bold text-lg"
                      style={{ color: "#FF9933", textShadow: "0 0 16px rgba(255,153,51,0.8)" }}
                      initial={{ opacity: 0, y: 8, scale: 0.8 }}
                      animate={{ opacity: 1, y: 0, scale: 1.1 }}
                      exit={{ opacity: 0, y: -16, scale: 0.9 }}
                      transition={{ duration: 0.25 }}
                    >
                      ⚡ +COMBO! ×{Math.floor(combo / COMBO_TRIGGER) + 1}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 3×3 mole grid */}
              <div
                className="grid gap-3 w-full"
                style={{ gridTemplateColumns: "repeat(3, 1fr)" }}
              >
                {holes.map((hole) => (
                  <HoleCell key={hole.id} hole={hole} onWhack={handleWhack} />
                ))}
              </div>

              {/* Best score reference */}
              {bestScore > 0 && (
                <p className="text-white/30 text-xs font-heading">
                  Best: {bestScore}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game over screen ── */}
        <AnimatePresence>
          {gamePhase === "over" && (
            <motion.div
              className="flex flex-col items-center text-center gap-5 max-w-xs w-full"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <motion.div
                animate={{ rotate: [0, -10, 10, -6, 6, 0] }}
                transition={{ duration: 0.6, delay: 0.2 }}
                className="text-7xl"
              >
                {score >= bestScore && score > 0 ? "🏆" : "🎯"}
              </motion.div>

              <div>
                <h2 className="font-heading text-2xl font-semibold text-white mb-1">
                  {timeLeft === 0 ? "Time's Up!" : "No Lives Left!"}
                </h2>
                {score >= bestScore && score > 0 && (
                  <p className="text-sm font-heading" style={{ color: "#FF9933" }}>New Best Score!</p>
                )}
              </div>

              <div
                className="w-full rounded-xl py-4 px-6"
                style={{
                  background: "rgba(255,153,51,0.08)",
                  border: "1px solid rgba(255,153,51,0.2)",
                }}
              >
                <div className="flex justify-around">
                  <div className="flex flex-col items-center">
                    <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Score</span>
                    <span className="font-heading text-3xl font-bold" style={{ color: "#FF9933" }}>{score}</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Best</span>
                    <span className="font-heading text-3xl font-bold text-white">{Math.max(score, bestScore)}</span>
                  </div>
                </div>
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
      </div>
    </GameWrapper>
  );
}
