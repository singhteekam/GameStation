"use client";

import React, { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import CountUp from "react-countup";

interface LevelCompleteModalProps {
  visible: boolean;
  levelName: string;
  score: number;
  bonus: number;
  onContinue: () => void;
  isFinalLevel?: boolean;
}

export default function LevelCompleteModal({
  visible,
  levelName,
  score,
  bonus,
  onContinue,
  isFinalLevel = false,
}: LevelCompleteModalProps) {
  useEffect(() => {
    if (!visible) return;
    confetti({
      particleCount: isFinalLevel ? 200 : 100,
      spread: 80,
      colors: ["#FF9933", "#FFFFFF", "#138808"],
      origin: { y: 0.55 },
    });
  }, [visible, isFinalLevel]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="absolute inset-0 z-40 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ backdropFilter: "blur(10px)", background: "rgba(0,0,0,0.55)" }}
        >
          <motion.div
            className="glass-card p-8 text-center max-w-xs w-full mx-4"
            initial={{ scale: 0.7, y: 30 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.7, y: 30 }}
            transition={{ type: "spring", stiffness: 350, damping: 22 }}
          >
            <div className="text-5xl mb-2">{isFinalLevel ? "🏆" : "⭐"}</div>
            <h2 className="font-heading text-2xl font-semibold text-white mb-1">
              {isFinalLevel ? "Victory!" : "Level Complete!"}
            </h2>
            <p className="text-white/60 text-sm mb-4">{levelName}</p>

            <div className="rounded-xl p-4 mb-5 space-y-2"
              style={{ background: "rgba(255,153,51,0.08)", border: "1px solid rgba(255,153,51,0.2)" }}>
              <div className="flex justify-between text-sm">
                <span className="text-white/60">Score</span>
                <span className="font-heading font-semibold text-white">
                  <CountUp end={score} duration={0.8} preserveValue />
                </span>
              </div>
              {bonus > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-white/60">Level Bonus</span>
                  <span className="font-heading font-semibold" style={{ color: "#FF9933" }}>
                    +<CountUp end={bonus} duration={0.6} />
                  </span>
                </div>
              )}
            </div>

            <button onClick={onContinue} className="game-btn game-btn-primary w-full">
              {isFinalLevel ? "🎉 Finish" : "Continue →"}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
