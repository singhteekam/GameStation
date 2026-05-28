"use client";

import React, { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import type { LeaderboardEntry } from "@/types";

interface LeaderboardPanelProps {
  visible: boolean;
  gameSlug: string;
  currentScore?: number;
  onClose: () => void;
}

const rankColors = ["#FFD700", "#C0C0C0", "#CD7F32"];
const rankEmoji  = ["🥇", "🥈", "🥉"];

export default function LeaderboardPanel({
  visible,
  gameSlug,
  currentScore,
  onClose,
}: LeaderboardPanelProps) {
  const { entries, loading, fetchLeaderboard } = useLeaderboard();

  useEffect(() => {
    if (visible) fetchLeaderboard(gameSlug);
  }, [visible, gameSlug, fetchLeaderboard]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="absolute inset-0 z-50 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ backdropFilter: "blur(8px)", background: "rgba(0,0,0,0.7)" }}
          onClick={onClose}
        >
          <motion.div
            className="glass-card p-6 w-full max-w-sm mx-4"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-lg font-semibold text-white">
                🏆 Leaderboard
              </h3>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors"
              >
                ✕
              </button>
            </div>

            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-10 rounded-lg shimmer" />
                ))}
              </div>
            ) : entries.length === 0 ? (
              <div className="text-center py-8">
                <div className="text-4xl mb-2">🎮</div>
                <p className="text-white/50 text-sm">
                  No scores yet. Be the first!
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {entries.map((entry: LeaderboardEntry, i) => {
                  const isUser = currentScore !== undefined && entry.score === currentScore;
                  return (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.04 }}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg"
                      style={{
                        background: isUser
                          ? "rgba(255,153,51,0.15)"
                          : "rgba(255,255,255,0.04)",
                        border: isUser
                          ? "1px solid rgba(255,153,51,0.3)"
                          : "1px solid transparent",
                      }}
                    >
                      <span
                        className="text-base w-6 text-center"
                        style={{ color: rankColors[i] ?? "#9CA3AF" }}
                      >
                        {rankEmoji[i] ?? `${i + 1}`}
                      </span>
                      <span className="flex-1 text-sm text-white truncate">
                        {entry.username}
                      </span>
                      <span
                        className="font-heading font-semibold text-sm"
                        style={{ color: isUser ? "#FF9933" : "#F9FAFB" }}
                      >
                        {entry.score.toLocaleString()}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
