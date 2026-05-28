"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";
import { scoreService } from "@/lib/scoreService";
import {
  useTetris,
  getCells,
  ghostPiece,
  TETROMINOES,
  CANVAS_W,
  CANVAS_H,
  BOARD_W,
  SIDEBAR_W,
  COLS,
  ROWS,
  CELL,
  type PieceType,
  type Grid,
  type Piece,
} from "./useTetris";

// ─── Drawing constants ────────────────────────────────────────────────────────
const SIDEBAR_X = BOARD_W; // 280

// ─── Draw helpers ─────────────────────────────────────────────────────────────

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  alpha = 1,
  glow = false,
) {
  ctx.save();
  ctx.globalAlpha = alpha;

  if (glow) {
    ctx.shadowBlur = 8;
    ctx.shadowColor = color;
  }

  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);

  // Inner highlight (top-left triangle shine)
  ctx.globalAlpha = alpha * 0.25;
  ctx.fillStyle = "rgba(255,255,255,1)";
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 1);
  ctx.lineTo(x + CELL - 2, y + 1);
  ctx.lineTo(x + 1, y + CELL - 2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, grid: Grid) {
  // Board background
  ctx.fillStyle = "#0a0a1a";
  ctx.fillRect(0, 0, BOARD_W, CANVAS_H);

  // Grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let c = 0; c <= COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * CELL, 0);
    ctx.lineTo(c * CELL, CANVAS_H);
    ctx.stroke();
  }
  for (let r = 0; r <= ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * CELL);
    ctx.lineTo(BOARD_W, r * CELL);
    ctx.stroke();
  }

  // Locked cells
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid[r][c];
      if (cell) {
        drawCell(ctx, c * CELL, r * CELL, cell);
      }
    }
  }
}

function drawPieceCells(
  ctx: CanvasRenderingContext2D,
  cells: [number, number][],
  color: string,
  alpha: number,
  glow: boolean,
) {
  for (const [c, r] of cells) {
    if (r < 0) continue; // skip cells above the board
    drawCell(ctx, c * CELL, r * CELL, color, alpha, glow);
  }
}

function drawMiniPiece(
  ctx: CanvasRenderingContext2D,
  type: PieceType,
  centerX: number,
  centerY: number,
  miniCell: number,
) {
  const { color, rotations } = TETROMINOES[type];
  const cells = rotations[0];

  // Find bounding box
  const cols = cells.map(([c]) => c);
  const rowsArr = cells.map(([, r]) => r);
  const minC = Math.min(...cols);
  const maxC = Math.max(...cols);
  const minR = Math.min(...rowsArr);
  const maxR = Math.max(...rowsArr);
  const pieceW = (maxC - minC + 1) * miniCell;
  const pieceH = (maxR - minR + 1) * miniCell;
  const startX = centerX - pieceW / 2;
  const startY = centerY - pieceH / 2;

  ctx.save();
  for (const [c, r] of cells) {
    const px = startX + (c - minC) * miniCell;
    const py = startY + (r - minR) * miniCell;
    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, miniCell - 2, miniCell - 2);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath();
    ctx.moveTo(px + 1, py + 1);
    ctx.lineTo(px + miniCell - 2, py + 1);
    ctx.lineTo(px + 1, py + miniCell - 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSidebar(
  ctx: CanvasRenderingContext2D,
  score: number,
  level: number,
  lines: number,
  next: PieceType,
  held: PieceType | null,
  canHold: boolean,
) {
  // Sidebar background
  ctx.fillStyle = "#0d0d1f";
  ctx.fillRect(SIDEBAR_X, 0, SIDEBAR_W, CANVAS_H);

  // Divider line
  ctx.strokeStyle = "rgba(255,153,51,0.2)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(SIDEBAR_X, 0);
  ctx.lineTo(SIDEBAR_X, CANVAS_H);
  ctx.stroke();

  const cx = SIDEBAR_X + SIDEBAR_W / 2;

  ctx.textAlign = "center";
  ctx.font = "bold 10px 'Sora', 'DM Sans', sans-serif";

  // ── SCORE ─────────────────────────────────────────────────────────────────
  ctx.fillStyle = "rgba(255,153,51,0.7)";
  ctx.fillText("SCORE", cx, 22);
  ctx.font = "bold 13px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(score.toLocaleString(), cx, 38);

  // ── LEVEL ─────────────────────────────────────────────────────────────────
  ctx.font = "bold 10px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(255,153,51,0.7)";
  ctx.fillText("LEVEL", cx, 60);
  ctx.font = "bold 16px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "#FF9933";
  ctx.fillText(String(level), cx, 78);

  // ── LINES ─────────────────────────────────────────────────────────────────
  ctx.font = "bold 10px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(255,153,51,0.7)";
  ctx.fillText("LINES", cx, 100);
  ctx.font = "bold 13px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(String(lines), cx, 116);

  // ── NEXT ──────────────────────────────────────────────────────────────────
  ctx.font = "bold 10px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(255,153,51,0.7)";
  ctx.fillText("NEXT", cx, 148);

  // Mini preview box
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.strokeRect(SIDEBAR_X + 8, 155, SIDEBAR_W - 16, 52);
  drawMiniPiece(ctx, next, cx, 181, 11);

  // ── HOLD ──────────────────────────────────────────────────────────────────
  ctx.font = "bold 10px 'Sora', 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(255,153,51,0.7)";
  ctx.fillText("HOLD", cx, 228);

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.strokeRect(SIDEBAR_X + 8, 235, SIDEBAR_W - 16, 52);

  if (held) {
    ctx.save();
    if (!canHold) ctx.globalAlpha = 0.35;
    drawMiniPiece(ctx, held, cx, 261, 11);
    ctx.restore();
  } else {
    ctx.font = "10px 'Sora', sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillText("empty", cx, 265);
  }

  // ── Controls hint (bottom of sidebar) ────────────────────────────────────
  const hints = [
    "← → move",
    "↑  rotate",
    "↓  soft drop",
    "SPC hard drop",
    "C   hold",
    "Z  rot CCW",
  ];
  ctx.font = "8px 'DM Sans', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  hints.forEach((h, i) => {
    ctx.fillText(h, cx, CANVAS_H - 60 + i * 11);
  });
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  grid: Grid,
  current: Piece | null,
  next: PieceType,
  held: PieceType | null,
  canHold: boolean,
  score: number,
  level: number,
  lines: number,
) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  drawGrid(ctx, grid);

  if (current) {
    const color = TETROMINOES[current.type].color;

    // Ghost piece
    const ghost = ghostPiece(grid, current);
    const ghostCells = getCells(ghost);
    drawPieceCells(ctx, ghostCells, color, 0.18, false);

    // Current piece (with glow)
    const cells = getCells(current);
    ctx.save();
    ctx.shadowBlur = 8;
    ctx.shadowColor = color;
    drawPieceCells(ctx, cells, color, 1, true);
    ctx.restore();
  }

  drawSidebar(ctx, score, level, lines, next, held, canHold);
}

// ─── Swipe detection helpers ──────────────────────────────────────────────────
const SWIPE_THRESHOLD = 20; // px minimum swipe distance

// ─── Main component ───────────────────────────────────────────────────────────
export default function TetrisGame() {
  const router = useRouter();

  const {
    gridRef, currentRef, nextRef, heldRef, canHoldRef,
    scoreRef, levelRef, linesRef, phaseRef,
    inputRef, tick, startGame,
  } = useTetris();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef<number | null>(null);

  // UI state (minimal — only what's needed for overlays/HUD)
  const [uiPhase,  setUiPhase]  = useState<string>("menu");
  const [uiScore,  setUiScore]  = useState(0);
  const [uiLevel,  setUiLevel]  = useState(1);
  const [uiLines,  setUiLines]  = useState(0);

  const scoreSavedRef = useRef(false);

  // ── Keyboard input ──────────────────────────────────────────────────────────
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Prevent page scroll on game keys
      if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," "].includes(e.key)) {
        e.preventDefault();
      }
      const inp = inputRef.current;
      switch (e.key) {
        case "ArrowLeft":  inp.left     = true; break;
        case "ArrowRight": inp.right    = true; break;
        case "ArrowUp":    inp.rotCW    = true; break;
        case "z": case "Z": inp.rotCCW = true; break;
        case "ArrowDown":  inp.softDrop = true; break;
        case " ":          inp.hardDrop = true; break;
        case "c": case "C": inp.hold   = true; break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const inp = inputRef.current;
      switch (e.key) {
        case "ArrowLeft":  inp.left     = false; break;
        case "ArrowRight": inp.right    = false; break;
        case "ArrowDown":  inp.softDrop = false; break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup",   onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup",   onKeyUp);
    };
  }, [inputRef]);

  // ── Touch / swipe input ─────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let swipeFired = false;
    // Track last X for continuous left/right swipe
    let lastSwipeCol = 0;

    const getCanvasCoords = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      return (clientX - rect.left) * scaleX;
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      const t = e.touches[0];
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      touchStartTime = Date.now();
      swipeFired = false;
      lastSwipeCol = Math.floor(getCanvasCoords(t.clientX) / CELL);
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const t = e.touches[0];
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;

      // Continuous horizontal move: track column changes
      const currentCol = Math.floor(getCanvasCoords(t.clientX) / CELL);
      if (currentCol !== lastSwipeCol) {
        inputRef.current.left  = currentCol < lastSwipeCol;
        inputRef.current.right = currentCol > lastSwipeCol;
        lastSwipeCol = currentCol;
        // Auto-clear after 1 frame (tick will reset DAS)
        setTimeout(() => {
          inputRef.current.left  = false;
          inputRef.current.right = false;
        }, 50);
      }

      // Detect downward swipe for hard drop (only fire once per gesture)
      if (!swipeFired && dy > SWIPE_THRESHOLD * 2 && Math.abs(dx) < SWIPE_THRESHOLD) {
        inputRef.current.hardDrop = true;
        swipeFired = true;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      const dt = Date.now() - touchStartTime;

      inputRef.current.left  = false;
      inputRef.current.right = false;
      inputRef.current.softDrop = false;

      if (!swipeFired) {
        if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD && dt < 300) {
          // Tap: rotate CW
          inputRef.current.rotCW = true;
        } else if (dy < -SWIPE_THRESHOLD && Math.abs(dx) < Math.abs(dy)) {
          // Swipe up: rotate CW
          inputRef.current.rotCW = true;
        }
      }
    };

    canvas.addEventListener("touchstart",  onTouchStart,  { passive: false });
    canvas.addEventListener("touchmove",   onTouchMove,   { passive: false });
    canvas.addEventListener("touchend",    onTouchEnd,    { passive: false });
    canvas.addEventListener("touchcancel", onTouchEnd,    { passive: false });

    return () => {
      canvas.removeEventListener("touchstart",  onTouchStart);
      canvas.removeEventListener("touchmove",   onTouchMove);
      canvas.removeEventListener("touchend",    onTouchEnd);
      canvas.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [inputRef]);

  // ── RAF loop ─────────────────────────────────────────────────────────────────
  const loop = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas?.getContext("2d");
    if (!ctx) return;

    tick();

    const phase = phaseRef.current;
    const score = scoreRef.current;
    const level = levelRef.current;
    const lines = linesRef.current;

    drawScene(
      ctx,
      gridRef.current,
      currentRef.current,
      nextRef.current,
      heldRef.current,
      canHoldRef.current,
      score,
      level,
      lines,
    );

    // Sync UI state (cheap — React batches these)
    setUiScore(score);
    setUiLevel(level);
    setUiLines(lines);

    if (phase === "over") {
      setUiPhase("over");
      if (!scoreSavedRef.current) {
        scoreSavedRef.current = true;
        scoreService.saveScore("tetris", score, {
          extra: { level, lines },
        });
      }
      return; // stop loop
    }

    rafRef.current = requestAnimationFrame(loop);
  }, [
    tick, phaseRef, scoreRef, levelRef, linesRef,
    gridRef, currentRef, nextRef, heldRef, canHoldRef,
  ]);

  const handleStart = useCallback(() => {
    scoreSavedRef.current = false;
    startGame();
    setUiPhase("playing");
    setUiScore(0);
    setUiLevel(1);
    setUiLines(0);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(loop);
  }, [startGame, loop]);

  // Cleanup on unmount
  useEffect(() => {
    return () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); };
  }, []);

  return (
    <GameWrapper
      gameSlug="tetris"
      title="Tetris"
      score={uiScore}
      lives={0}
      maxLives={0}
      level={uiLevel}
    >
      <div className="relative flex flex-col items-center w-full h-full">

        {/* ── Canvas ── */}
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          style={{
            maxWidth:    "100%",
            maxHeight:   "calc(100dvh - var(--hud-height, 56px) - 8px)",
            aspectRatio: `${CANVAS_W}/${CANVAS_H}`,
            display:     uiPhase === "menu" ? "none" : "block",
            borderRadius: 12,
            boxShadow:   "0 0 0 2px rgba(255,153,51,0.3), 0 8px 40px rgba(0,0,0,0.7)",
            touchAction: "none",
          }}
        />

        {/* ── Menu overlay ── */}
        <AnimatePresence>
          {uiPhase === "menu" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                animate={{ y: [-4, 4, -4] }}
                transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                style={{ fontSize: 64, lineHeight: 1 }}
              >
                🟦
              </motion.div>

              <h1 className="font-heading text-4xl font-semibold text-white tracking-tight">
                Tetris
              </h1>
              <p className="text-white/50 text-sm max-w-xs leading-relaxed">
                Clear lines, rack up combos, and push for the highest score!
              </p>

              <div className="glass-card p-4 w-full max-w-xs text-sm text-white/60 text-left space-y-1.5">
                <p><span className="text-white/80 font-semibold">← →</span> Move</p>
                <p><span className="text-white/80 font-semibold">↑ / Z</span> Rotate CW / CCW</p>
                <p><span className="text-white/80 font-semibold">↓</span> Soft drop</p>
                <p><span className="text-white/80 font-semibold">Space</span> Hard drop</p>
                <p><span className="text-white/80 font-semibold">C</span> Hold piece</p>
                <p className="text-white/40 text-xs pt-1 border-t border-white/10">
                  Mobile: tap = rotate · swipe left/right = move · swipe down = hard drop
                </p>
              </div>

              <button
                onClick={handleStart}
                className="game-btn game-btn-primary w-full max-w-xs py-3 text-base"
              >
                Start Game
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game Over overlay ── */}
        <AnimatePresence>
          {uiPhase === "over" && (
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center gap-5"
              style={{ background: "rgba(0,0,0,0.82)", backdropFilter: "blur(4px)" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                initial={{ scale: 0.5, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                style={{ fontSize: 72, lineHeight: 1 }}
              >
                💀
              </motion.div>

              <h2 className="font-heading text-3xl font-semibold text-white">
                Game Over
              </h2>

              <div className="glass-card p-5 text-center w-48 space-y-2">
                <p className="text-white/50 text-xs font-heading uppercase tracking-widest">
                  Score
                </p>
                <p
                  className="font-heading text-3xl font-bold"
                  style={{ color: "#FF9933" }}
                >
                  {uiScore.toLocaleString()}
                </p>
                <div className="flex justify-around pt-1 border-t border-white/10">
                  <div className="text-center">
                    <p className="text-white/40 text-xs">Level</p>
                    <p className="text-white font-heading text-lg">{uiLevel}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-white/40 text-xs">Lines</p>
                    <p className="text-white font-heading text-lg">{uiLines}</p>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 mt-1">
                <button
                  onClick={handleStart}
                  className="game-btn game-btn-primary px-6 py-3"
                >
                  Play Again
                </button>
                <button
                  onClick={() => router.back()}
                  className="game-btn game-btn-outline px-6 py-3"
                >
                  Hub
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </GameWrapper>
  );
}
