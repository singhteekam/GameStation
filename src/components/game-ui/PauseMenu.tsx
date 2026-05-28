"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";

interface PauseMenuProps {
  visible: boolean;
  onResume: () => void;
  onRestart: () => void;
  onHome: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}

export default function PauseMenu({
  visible,
  onResume,
  onRestart,
  onHome,
  isMuted,
  onToggleMute,
}: PauseMenuProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="absolute inset-0 z-40 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ backdropFilter: "blur(12px)", background: "rgba(0,0,0,0.7)" }}
        >
          <motion.div
            className="glass-card p-8 text-center max-w-xs w-full mx-4"
            initial={{ scale: 0.85 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0.85 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
          >
            <div className="text-4xl mb-2">⏸️</div>
            <h2 className="font-heading text-xl font-semibold text-white mb-6">
              Paused
            </h2>

            <div className="flex flex-col gap-3">
              <button onClick={onResume} className="game-btn game-btn-primary w-full">
                ▶ Resume
              </button>
              <button onClick={onToggleMute} className="game-btn game-btn-outline w-full">
                {isMuted ? "🔇 Unmute" : "🔊 Mute"}
              </button>
              <button onClick={onRestart} className="game-btn game-btn-outline w-full">
                🔄 Restart
              </button>
              <button
                onClick={onHome}
                className="game-btn w-full text-sm"
                style={{ background: "rgba(255,255,255,0.05)", color: "#9CA3AF", border: "1px solid rgba(255,255,255,0.1)" }}
              >
                🏠 Back to Hub
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
