"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";

// ─── Types ─────────────────────────────────────────────────────────────────────

type Cell = "X" | "O" | null;
type Difficulty = "easy" | "medium" | "hard";
type GameMode = "ai" | "player";
type Phase = "menu" | "setup" | "playing" | "roundOver" | "gameOver";

interface PlayerColors {
  p1: string;
  p2: string;
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
  [0, 4, 8], [2, 4, 6],             // diags
];

const DIFF_MULTIPLIER: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

const COLOR_OPTIONS = [
  { hex: "#FF9933", label: "Orange" },
  { hex: "#39FF14", label: "Green"  },
  { hex: "#00F5FF", label: "Cyan"   },
  { hex: "#FF1744", label: "Red"    },
];

const AI_COLOR = "#00F5FF";
const DEFAULT_P1_COLOR = "#FF9933";
const DEFAULT_P2_COLOR = "#00F5FF";

// ─── AI logic ──────────────────────────────────────────────────────────────────

function checkWinner(board: Cell[]): Cell {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}

function getWinLine(board: Cell[]): number[] | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return line;
    }
  }
  return null;
}

function isBoardFull(board: Cell[]): boolean {
  return board.every((c) => c !== null);
}

function minimax(
  board: Cell[],
  isMax: boolean,
  alpha: number,
  beta: number,
  depth: number
): number {
  const winner = checkWinner(board);
  if (winner === "O") return 10 - depth;
  if (winner === "X") return depth - 10;
  if (isBoardFull(board)) return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = "O";
        best = Math.max(best, minimax(board, false, alpha, beta, depth + 1));
        board[i] = null;
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = "X";
        best = Math.min(best, minimax(board, true, alpha, beta, depth + 1));
        board[i] = null;
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
    }
    return best;
  }
}

function getAIMove(board: Cell[], difficulty: Difficulty): number {
  const empty = board.map((c, i) => (c === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;

  if (difficulty === "easy") {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  if (difficulty === "medium") {
    // 50% chance of random move
    if (Math.random() < 0.5) {
      return empty[Math.floor(Math.random() * empty.length)];
    }
    // Otherwise check if AI can win or block
    // Check AI win
    for (const idx of empty) {
      const test = [...board] as Cell[];
      test[idx] = "O";
      if (checkWinner(test) === "O") return idx;
    }
    // Block player win
    for (const idx of empty) {
      const test = [...board] as Cell[];
      test[idx] = "X";
      if (checkWinner(test) === "X") return idx;
    }
    return empty[Math.floor(Math.random() * empty.length)];
  }

  // Hard: minimax
  let bestScore = -Infinity;
  let bestMove = empty[0];
  for (const idx of empty) {
    const test = [...board] as Cell[];
    test[idx] = "O";
    const score = minimax(test, false, -Infinity, Infinity, 0);
    if (score > bestScore) {
      bestScore = score;
      bestMove = idx;
    }
  }
  return bestMove;
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function BoardCell({
  index,
  value,
  onClick,
  isWinCell,
  p1Color,
  p2Color,
  disabled,
}: {
  index: number;
  value: Cell;
  onClick: (i: number) => void;
  isWinCell: boolean;
  p1Color: string;
  p2Color: string;
  disabled: boolean;
}) {
  const symbolColor = value === "X" ? p1Color : value === "O" ? p2Color : "transparent";

  return (
    <motion.button
      onClick={() => !disabled && value === null && onClick(index)}
      disabled={disabled || value !== null}
      aria-label={`Cell ${index + 1}${value ? `, ${value}` : ""}`}
      className="relative flex items-center justify-center select-none"
      style={{
        minWidth: 88,
        minHeight: 88,
        width: "100%",
        aspectRatio: "1",
        borderRadius: 12,
        background: isWinCell
          ? "rgba(255,153,51,0.18)"
          : "rgba(26,26,46,0.85)",
        border: isWinCell
          ? "1.5px solid rgba(255,153,51,0.5)"
          : "1.5px solid rgba(255,255,255,0.07)",
        boxShadow: isWinCell
          ? `0 0 18px rgba(255,153,51,0.35), inset 0 0 12px rgba(255,153,51,0.1)`
          : "none",
        cursor: disabled || value !== null ? "default" : "pointer",
        WebkitTapHighlightColor: "transparent",
        transition: "background 0.15s ease, box-shadow 0.15s ease, border 0.15s ease",
      }}
      whileHover={!disabled && value === null ? { background: "rgba(255,255,255,0.06)" } : {}}
      whileTap={!disabled && value === null ? { scale: 0.93 } : {}}
    >
      <AnimatePresence>
        {value !== null && (
          <motion.span
            key={`${index}-${value}`}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 20 }}
            style={{
              fontSize: 36,
              fontWeight: 900,
              fontFamily: "var(--font-heading, 'DM Sans', sans-serif)",
              color: symbolColor,
              lineHeight: 1,
              textShadow: `0 0 16px ${symbolColor}88`,
              userSelect: "none",
            }}
          >
            {value === "X" ? "✕" : "○"}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function TicTacToeGame() {
  const router = useRouter();

  // ── Phase & mode ──
  const [phase, setPhase]       = useState<Phase>("menu");
  const [gameMode, setGameMode] = useState<GameMode>("ai");

  // ── AI-mode state ──
  const [difficulty, setDifficulty]   = useState<Difficulty>("medium");
  const [board, setBoard]             = useState<Cell[]>(Array(9).fill(null));
  const [isXTurn, setIsXTurn]         = useState(true);
  const [winLine, setWinLine]         = useState<number[] | null>(null);
  const [roundResult, setRoundResult] = useState<"win" | "lose" | "draw" | null>(null);
  const [score, setScore]             = useState(0);
  const [lives, setLives]             = useState(3);
  const [streak, setStreak]           = useState(0);
  const [bestScore, setBestScore]     = useState(0);
  const [aiThinking, setAiThinking]   = useState(false);

  // ── 2P state ──
  const [p1Name, setP1Name]   = useState("Player 1");
  const [p2Name, setP2Name]   = useState("Player 2");
  const [colors, setColors]   = useState<PlayerColors>({ p1: DEFAULT_P1_COLOR, p2: DEFAULT_P2_COLOR });
  const [p1Wins, setP1Wins]   = useState(0);
  const [p2Wins, setP2Wins]   = useState(0);
  const [twoPlayerScore, setTwoPlayerScore] = useState(0);

  // Refs
  const aiTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boardRef     = useRef<Cell[]>(Array(9).fill(null));
  const isXTurnRef   = useRef(true);
  const livesRef     = useRef(3);
  const streakRef    = useRef(0);
  const scoreRef     = useRef(0);

  // Load best score
  useEffect(() => {
    scoreService.getStats("tic-tac-toe").then((s) => setBestScore(s.bestScore));
  }, []);

  // Keep refs in sync
  useEffect(() => { boardRef.current = board; }, [board]);
  useEffect(() => { isXTurnRef.current = isXTurn; }, [isXTurn]);
  useEffect(() => { livesRef.current = lives; }, [lives]);
  useEffect(() => { streakRef.current = streak; }, [streak]);
  useEffect(() => { scoreRef.current = score; }, [score]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
      if (roundTimerRef.current) clearTimeout(roundTimerRef.current);
    };
  }, []);

  // ── Board helpers ────────────────────────────────────────────────────────────

  const resetBoard = useCallback(() => {
    const fresh = Array(9).fill(null) as Cell[];
    setBoard(fresh);
    boardRef.current = fresh;
    setIsXTurn(true);
    isXTurnRef.current = true;
    setWinLine(null);
    setRoundResult(null);
    setAiThinking(false);
  }, []);

  // ── End round (AI mode) ──────────────────────────────────────────────────────

  const endRoundAI = useCallback((result: "win" | "lose" | "draw", currentStreak: number, currentLives: number, currentScore: number) => {
    let newScore = currentScore;
    let newStreak = currentStreak;
    let newLives = currentLives;

    if (result === "win") {
      newStreak = currentStreak + 1;
      const gained = 100 * newStreak * DIFF_MULTIPLIER[difficulty];
      newScore = currentScore + gained;
      setStreak(newStreak);
      streakRef.current = newStreak;
      setScore(newScore);
      scoreRef.current = newScore;
    } else if (result === "lose") {
      newLives = currentLives - 1;
      newStreak = 0;
      setLives(newLives);
      livesRef.current = newLives;
      setStreak(0);
      streakRef.current = 0;
    }
    // draw: no change to lives, streak, score

    setRoundResult(result);
    setPhase("roundOver");

    if (result === "lose" && newLives <= 0) {
      // Game over — save score after short delay so roundOver flash shows
      roundTimerRef.current = setTimeout(() => {
        scoreService.saveScore("tic-tac-toe", newScore);
        setBestScore((prev) => Math.max(prev, newScore));
        setPhase("gameOver");
      }, 1500);
    } else {
      // Auto-start next round
      roundTimerRef.current = setTimeout(() => {
        resetBoard();
        setPhase("playing");
      }, 1500);
    }
  }, [difficulty, resetBoard]);

  // ── End round (2P mode) ──────────────────────────────────────────────────────

  const endRound2P = useCallback((result: "p1" | "p2" | "draw", currentP1Wins: number, currentP2Wins: number) => {
    let np1 = currentP1Wins;
    let np2 = currentP2Wins;

    if (result === "p1") { np1 = currentP1Wins + 1; setP1Wins(np1); }
    else if (result === "p2") { np2 = currentP2Wins + 1; setP2Wins(np2); }

    const displayScore = np1 * 100 + np2 * 10;
    setTwoPlayerScore(displayScore);

    // Check if either player hit 5 wins
    if (np1 >= 5 || np2 >= 5) {
      setRoundResult(result === "p1" ? "win" : result === "p2" ? "lose" : "draw");
      setPhase("roundOver");
      // Stay on roundOver (no gameOver for 2P; show champion overlay)
      return;
    }

    setRoundResult(result === "draw" ? "draw" : result === "p1" ? "win" : "lose");
    setPhase("roundOver");
    roundTimerRef.current = setTimeout(() => {
      resetBoard();
      setPhase("playing");
    }, 1500);
  }, [resetBoard]);

  // ── Cell click ───────────────────────────────────────────────────────────────

  const handleCellClick = useCallback((index: number) => {
    if (phase !== "playing") return;
    if (boardRef.current[index] !== null) return;

    if (gameMode === "ai") {
      if (!isXTurnRef.current) return; // AI's turn

      const newBoard = [...boardRef.current] as Cell[];
      newBoard[index] = "X";
      setBoard(newBoard);
      boardRef.current = newBoard;

      const wl = getWinLine(newBoard);
      if (wl) {
        setWinLine(wl);
        endRoundAI("win", streakRef.current, livesRef.current, scoreRef.current);
        return;
      }
      if (isBoardFull(newBoard)) {
        endRoundAI("draw", streakRef.current, livesRef.current, scoreRef.current);
        return;
      }

      // AI turn
      setIsXTurn(false);
      isXTurnRef.current = false;
      setAiThinking(true);

      aiTimerRef.current = setTimeout(() => {
        const aiIdx = getAIMove(boardRef.current, difficulty);
        if (aiIdx === -1) return;

        const aiBoard = [...boardRef.current] as Cell[];
        aiBoard[aiIdx] = "O";
        setBoard(aiBoard);
        boardRef.current = aiBoard;
        setAiThinking(false);

        const aiWL = getWinLine(aiBoard);
        if (aiWL) {
          setWinLine(aiWL);
          endRoundAI("lose", streakRef.current, livesRef.current, scoreRef.current);
          return;
        }
        if (isBoardFull(aiBoard)) {
          endRoundAI("draw", streakRef.current, livesRef.current, scoreRef.current);
          return;
        }

        setIsXTurn(true);
        isXTurnRef.current = true;
      }, 300);

    } else {
      // 2P mode
      const mark: Cell = isXTurnRef.current ? "X" : "O";
      const newBoard = [...boardRef.current] as Cell[];
      newBoard[index] = mark;
      setBoard(newBoard);
      boardRef.current = newBoard;

      const wl = getWinLine(newBoard);
      if (wl) {
        setWinLine(wl);
        endRound2P(mark === "X" ? "p1" : "p2", p1Wins, p2Wins);
        return;
      }
      if (isBoardFull(newBoard)) {
        endRound2P("draw", p1Wins, p2Wins);
        return;
      }

      const nextTurn = !isXTurnRef.current;
      setIsXTurn(nextTurn);
      isXTurnRef.current = nextTurn;
    }
  }, [phase, gameMode, difficulty, endRoundAI, endRound2P, p1Wins, p2Wins]);

  // ── Reset to menu ────────────────────────────────────────────────────────────

  const resetToMenu = useCallback(() => {
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    if (roundTimerRef.current) clearTimeout(roundTimerRef.current);
    resetBoard();
    setScore(0); scoreRef.current = 0;
    setLives(3); livesRef.current = 3;
    setStreak(0); streakRef.current = 0;
    setP1Wins(0);
    setP2Wins(0);
    setTwoPlayerScore(0);
    setRoundResult(null);
    setPhase("menu");
  }, [resetBoard]);

  const startPlaying = useCallback(() => {
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    if (roundTimerRef.current) clearTimeout(roundTimerRef.current);
    resetBoard();
    setScore(0); scoreRef.current = 0;
    setLives(3); livesRef.current = 3;
    setStreak(0); streakRef.current = 0;
    setP1Wins(0);
    setP2Wins(0);
    setTwoPlayerScore(0);
    setPhase("playing");
  }, [resetBoard]);

  // ── Derived display values ───────────────────────────────────────────────────

  const p1Color = gameMode === "ai" ? DEFAULT_P1_COLOR : colors.p1;
  const p2Color = gameMode === "ai" ? AI_COLOR : colors.p2;
  const displayScore = gameMode === "ai" ? score : twoPlayerScore;
  const displayLives = gameMode === "ai" ? lives : 3; // GameWrapper needs a number

  const turnLabel = gameMode === "ai"
    ? (isXTurn ? "Your turn" : "AI thinking…")
    : (isXTurn ? `${p1Name}'s turn (✕)` : `${p2Name}'s turn (○)`);

  // Champion for 2P game-over equivalent
  const champion2P = p1Wins >= 5 ? p1Name : p2Wins >= 5 ? p2Name : null;

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <GameWrapper
      gameSlug="tic-tac-toe"
      title="Tic-Tac-Toe"
      score={displayScore}
      lives={gameMode === "ai" ? lives : 3}
      maxLives={3}
      onRestart={resetToMenu}
      mobileHintText="Tap a cell to play"
    >
      <div className="relative flex flex-col items-center justify-center w-full min-h-full py-6 px-4 gap-4">

        {/* ══ MENU ══════════════════════════════════════════════════════════════ */}
        <AnimatePresence mode="wait">
          {phase === "menu" && (
            <motion.div
              key="menu"
              className="flex flex-col items-center text-center gap-6 max-w-sm w-full"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
            >
              <motion.div
                animate={{ rotate: [0, -6, 6, -3, 3, 0] }}
                transition={{ repeat: Infinity, duration: 4, repeatDelay: 1.5 }}
                style={{ fontSize: 72, filter: "drop-shadow(0 0 20px rgba(255,153,51,0.5))" }}
              >
                #
              </motion.div>

              <div>
                <h1 className="font-heading text-3xl font-semibold text-white mb-2">
                  Tic-Tac-Toe
                </h1>
                <p className="text-white/50 text-sm leading-relaxed">
                  Classic 3×3 — first to 3 in a row wins.
                </p>
              </div>

              {bestScore > 0 && (
                <p className="text-white/40 text-sm font-heading">
                  Best: <span style={{ color: "#FF9933" }}>{bestScore.toLocaleString()} pts</span>
                </p>
              )}

              <div className="flex flex-col gap-3 w-full">
                <button
                  onClick={() => { setGameMode("ai"); setPhase("setup"); }}
                  className="game-btn game-btn-primary py-3 text-base"
                >
                  vs AI
                </button>
                <button
                  onClick={() => { setGameMode("player"); setPhase("setup"); }}
                  className="game-btn game-btn-outline py-3 text-base"
                >
                  vs Player (2P)
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ══ SETUP ═════════════════════════════════════════════════════════════ */}
        <AnimatePresence mode="wait">
          {phase === "setup" && gameMode === "ai" && (
            <motion.div
              key="setup-ai"
              className="flex flex-col items-center gap-6 max-w-sm w-full"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.3 }}
            >
              <div className="text-center">
                <h2 className="font-heading text-2xl font-semibold text-white mb-1">Choose Difficulty</h2>
                <p className="text-white/40 text-sm">Harder = more points per win</p>
              </div>

              <div className="flex flex-col gap-3 w-full">
                {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setDifficulty(d)}
                    className={difficulty === d ? "game-btn game-btn-primary py-3" : "game-btn game-btn-outline py-3"}
                    style={difficulty === d ? {} : { opacity: 0.7 }}
                  >
                    <span className="font-heading capitalize font-semibold">{d}</span>
                    <span className="text-xs ml-2 opacity-70">
                      {d === "easy" && "— Random moves (×1)"}
                      {d === "medium" && "— Blocks + random (×2)"}
                      {d === "hard" && "— Unbeatable AI (×3)"}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex gap-3 w-full">
                <button onClick={() => setPhase("menu")} className="game-btn game-btn-outline flex-1 py-3">
                  Back
                </button>
                <button onClick={startPlaying} className="game-btn game-btn-primary flex-1 py-3">
                  Start
                </button>
              </div>
            </motion.div>
          )}

          {phase === "setup" && gameMode === "player" && (
            <motion.div
              key="setup-2p"
              className="flex flex-col items-center gap-5 max-w-sm w-full"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.3 }}
            >
              <div className="text-center">
                <h2 className="font-heading text-2xl font-semibold text-white mb-1">Player Setup</h2>
                <p className="text-white/40 text-sm">First to 5 wins takes the match!</p>
              </div>

              {/* Player 1 */}
              <div
                className="w-full rounded-xl p-4 flex flex-col gap-3"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
              >
                <div className="flex items-center gap-2">
                  <span style={{ color: colors.p1, fontWeight: 900, fontSize: 20 }}>✕</span>
                  <span className="font-heading text-sm text-white/60 uppercase tracking-widest">Player 1</span>
                </div>
                <input
                  type="text"
                  value={p1Name}
                  onChange={(e) => setP1Name(e.target.value)}
                  onBlur={(e) => { if (!e.target.value.trim()) setP1Name("Player 1"); }}
                  maxLength={16}
                  placeholder="Player 1"
                  className="font-heading text-sm text-white bg-transparent outline-none border-b py-1"
                  style={{ borderColor: "rgba(255,255,255,0.15)" }}
                />
                <div className="flex gap-2 mt-1">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setColors((prev) => ({ ...prev, p1: c.hex }))}
                      title={c.label}
                      style={{
                        width: 32, height: 32, borderRadius: 8,
                        background: c.hex,
                        border: colors.p1 === c.hex ? "2px solid #fff" : "2px solid transparent",
                        boxShadow: colors.p1 === c.hex ? `0 0 10px ${c.hex}99` : "none",
                        cursor: "pointer",
                        transition: "border 0.15s ease",
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Player 2 */}
              <div
                className="w-full rounded-xl p-4 flex flex-col gap-3"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
              >
                <div className="flex items-center gap-2">
                  <span style={{ color: colors.p2, fontWeight: 900, fontSize: 20 }}>○</span>
                  <span className="font-heading text-sm text-white/60 uppercase tracking-widest">Player 2</span>
                </div>
                <input
                  type="text"
                  value={p2Name}
                  onChange={(e) => setP2Name(e.target.value)}
                  onBlur={(e) => { if (!e.target.value.trim()) setP2Name("Player 2"); }}
                  maxLength={16}
                  placeholder="Player 2"
                  className="font-heading text-sm text-white bg-transparent outline-none border-b py-1"
                  style={{ borderColor: "rgba(255,255,255,0.15)" }}
                />
                <div className="flex gap-2 mt-1">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setColors((prev) => ({ ...prev, p2: c.hex }))}
                      title={c.label}
                      style={{
                        width: 32, height: 32, borderRadius: 8,
                        background: c.hex,
                        border: colors.p2 === c.hex ? "2px solid #fff" : "2px solid transparent",
                        boxShadow: colors.p2 === c.hex ? `0 0 10px ${c.hex}99` : "none",
                        cursor: "pointer",
                        transition: "border 0.15s ease",
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex gap-3 w-full">
                <button onClick={() => setPhase("menu")} className="game-btn game-btn-outline flex-1 py-3">
                  Back
                </button>
                <button onClick={startPlaying} className="game-btn game-btn-primary flex-1 py-3">
                  Start
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ══ PLAYING / ROUND-OVER ══════════════════════════════════════════════ */}
        <AnimatePresence mode="wait">
          {(phase === "playing" || phase === "roundOver") && (
            <motion.div
              key="board-area"
              className="flex flex-col items-center gap-4 w-full max-w-sm"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.25 }}
            >
              {/* ── Sub-header: turn / score ── */}
              <div className="w-full flex items-center justify-between px-1">
                {gameMode === "player" ? (
                  <div className="flex items-center gap-3 w-full justify-between">
                    <div className="flex flex-col items-center">
                      <span className="font-heading text-xs text-white/40 uppercase tracking-widest">{p1Name}</span>
                      <span className="font-heading text-xl font-bold" style={{ color: p1Color }}>{p1Wins}</span>
                    </div>
                    <span className="font-heading text-white/20 text-sm">vs</span>
                    <div className="flex flex-col items-center">
                      <span className="font-heading text-xs text-white/40 uppercase tracking-widest">{p2Name}</span>
                      <span className="font-heading text-xl font-bold" style={{ color: p2Color }}>{p2Wins}</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between w-full">
                    <div className="flex flex-col items-center">
                      <span className="font-heading text-xs text-white/40 uppercase tracking-widest">Score</span>
                      <span className="font-heading text-xl font-bold" style={{ color: "#FF9933" }}>{score.toLocaleString()}</span>
                    </div>
                    <div className="flex flex-col items-center">
                      <span className="font-heading text-xs text-white/40 uppercase tracking-widest">Streak</span>
                      <span className="font-heading text-xl font-bold text-white">{streak}</span>
                    </div>
                    <div className="flex flex-col items-center">
                      <span className="font-heading text-xs text-white/40 uppercase tracking-widest">Diff</span>
                      <span className="font-heading text-sm font-bold text-white/70 capitalize">{difficulty}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* ── Turn indicator / AI thinking ── */}
              <div className="h-7 flex items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={turnLabel}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="flex items-center gap-2"
                  >
                    {aiThinking && (
                      <motion.span
                        animate={{ opacity: [1, 0.3, 1] }}
                        transition={{ repeat: Infinity, duration: 0.7 }}
                        style={{ fontSize: 12, color: AI_COLOR }}
                      >
                        ●
                      </motion.span>
                    )}
                    <span
                      className="font-heading text-sm font-semibold"
                      style={{
                        color: phase === "roundOver"
                          ? (roundResult === "win" ? "#39FF14" : roundResult === "lose" ? "#FF1744" : "#FFD600")
                          : isXTurn ? p1Color : p2Color,
                      }}
                    >
                      {phase === "roundOver"
                        ? roundResult === "win"
                          ? (gameMode === "ai" ? "You win!" : `${p1Name} wins!`)
                          : roundResult === "lose"
                            ? (gameMode === "ai" ? "AI wins!" : `${p2Name} wins!`)
                            : "Draw!"
                        : turnLabel}
                    </span>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* ── 3×3 Board ── */}
              <div
                className="grid gap-2 w-full relative"
                style={{ gridTemplateColumns: "repeat(3, 1fr)" }}
              >
                {board.map((cell, i) => (
                  <BoardCell
                    key={i}
                    index={i}
                    value={cell}
                    onClick={handleCellClick}
                    isWinCell={winLine ? winLine.includes(i) : false}
                    p1Color={p1Color}
                    p2Color={p2Color}
                    disabled={phase === "roundOver" || (gameMode === "ai" && !isXTurn)}
                  />
                ))}

                {/* Round-over overlay — semi-transparent so board still shows */}
                <AnimatePresence>
                  {phase === "roundOver" && (
                    <motion.div
                      className="absolute inset-0 flex items-center justify-center pointer-events-none rounded-xl"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      style={{ background: "rgba(10,10,26,0.55)", borderRadius: 12 }}
                    >
                      <motion.div
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.8, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 380, damping: 22 }}
                        className="text-center"
                      >
                        <div style={{ fontSize: 48 }}>
                          {roundResult === "win" ? "🎉" : roundResult === "lose" ? "😓" : "🤝"}
                        </div>
                        {gameMode === "ai" && roundResult === "win" && streak > 0 && (
                          <div
                            className="font-heading text-sm font-bold mt-1"
                            style={{ color: "#FF9933" }}
                          >
                            +{100 * streak * DIFF_MULTIPLIER[difficulty]} pts
                          </div>
                        )}
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* ── Best score reference (AI) ── */}
              {gameMode === "ai" && bestScore > 0 && (
                <p className="text-white/25 text-xs font-heading">
                  Best: {bestScore.toLocaleString()}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ══ GAME OVER (AI mode) ═══════════════════════════════════════════════ */}
        <AnimatePresence mode="wait">
          {phase === "gameOver" && gameMode === "ai" && (
            <motion.div
              key="gameover"
              className="flex flex-col items-center text-center gap-5 max-w-sm w-full"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <motion.div
                animate={{ rotate: [0, -8, 8, -4, 4, 0] }}
                transition={{ duration: 0.7, delay: 0.15 }}
                style={{ fontSize: 72 }}
              >
                {score >= bestScore && score > 0 ? "🏆" : "💀"}
              </motion.div>

              <div>
                <h2 className="font-heading text-2xl font-semibold text-white mb-1">
                  Game Over
                </h2>
                {score >= bestScore && score > 0 && (
                  <p className="font-heading text-sm" style={{ color: "#FF9933" }}>
                    New Best Score!
                  </p>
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
                    <span className="font-heading text-3xl font-bold" style={{ color: "#FF9933" }}>
                      {score.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Best</span>
                    <span className="font-heading text-3xl font-bold text-white">
                      {Math.max(score, bestScore).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-white/40 text-xs font-heading uppercase tracking-widest">Diff</span>
                    <span className="font-heading text-lg font-bold text-white/70 capitalize">
                      {difficulty}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 w-full">
                <button onClick={startPlaying} className="game-btn game-btn-primary flex-1 py-3">
                  Play Again
                </button>
                <button onClick={resetToMenu} className="game-btn game-btn-outline flex-1 py-3">
                  Menu
                </button>
              </div>
              <button onClick={() => router.back()} className="game-btn game-btn-outline w-full py-2 text-sm opacity-60">
                Hub
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ══ CHAMPION (2P — first to 5) ════════════════════════════════════════ */}
        <AnimatePresence mode="wait">
          {phase === "roundOver" && gameMode === "player" && champion2P !== null && (
            <motion.div
              key="champion"
              className="fixed inset-0 flex flex-col items-center justify-center text-center gap-5 z-40 px-6"
              style={{ background: "rgba(10,10,26,0.92)" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1, rotate: [0, -10, 10, -5, 5, 0] }}
                transition={{ type: "spring", stiffness: 260, damping: 16 }}
                style={{ fontSize: 80 }}
              >
                🏆
              </motion.div>

              <div>
                <h2 className="font-heading text-3xl font-bold text-white mb-1">
                  {champion2P} wins!
                </h2>
                <p className="text-white/50 text-sm">
                  {p1Name} {p1Wins} — {p2Wins} {p2Name}
                </p>
              </div>

              <div className="flex gap-3 w-full max-w-xs">
                <button
                  onClick={() => {
                    setP1Wins(0);
                    setP2Wins(0);
                    setTwoPlayerScore(0);
                    resetBoard();
                    setPhase("playing");
                  }}
                  className="game-btn game-btn-primary flex-1 py-3"
                >
                  Rematch
                </button>
                <button onClick={resetToMenu} className="game-btn game-btn-outline flex-1 py-3">
                  Menu
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </GameWrapper>
  );
}
