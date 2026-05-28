"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import CountUp from "react-countup";

interface GameOverModalProps {
  visible: boolean;
  score: number;
  bestScore: number;
  onRetry: () => void;
  onHome: () => void;
}

export default function GameOverModal({
  visible,
  score,
  bestScore,
  onRetry,
  onHome,
}: GameOverModalProps) {
  const isNewBest = score >= bestScore && score > 0;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="absolute inset-0 z-40 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ backdropFilter: "blur(8px)", background: "rgba(0,0,0,0.6)" }}
        >
          <motion.div
            className="glass-card p-8 text-center max-w-xs w-full mx-4"
            initial={{ scale: 0.8, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.8, y: 20 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
          >
            <div className="text-5xl mb-3">💔</div>
            <h2 className="font-heading text-2xl font-semibold text-white mb-1">
              Game Over
            </h2>
            {isNewBest && (
              <span className="text-xs px-2 py-0.5 rounded-full font-semibold mb-2 inline-block"
                style={{ background: "rgba(255,153,51,0.2)", color: "#FF9933" }}>
                🏆 New Best Score!
              </span>
            )}

            <div className="mt-4 mb-6">
              <p className="text-white/50 text-sm mb-1">Your Score</p>
              <p className="font-heading text-4xl font-semibold gradient-text-saffron">
                <CountUp end={score} duration={1} />
              </p>
              {bestScore > 0 && (
                <p className="text-white/40 text-xs mt-1">Best: {bestScore}</p>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={onHome}
                className="game-btn game-btn-outline flex-1 text-sm"
              >
                🏠 Home
              </button>
              <button
                onClick={onRetry}
                className="game-btn game-btn-primary flex-1 text-sm"
              >
                🔄 Try Again
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
