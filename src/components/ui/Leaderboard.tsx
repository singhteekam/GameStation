"use client";

import React, { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGameStore } from "@/store/gameStore";
import { scoreService } from "@/lib/scoreService";

interface Entry {
  username: string;
  score: number;
  timestamp: number;
}

interface LeaderboardProps {
  gameSlug: string;
  visible: boolean;
  onClose: () => void;
}

const MEDAL = ["🥇", "🥈", "🥉"];

export default function Leaderboard({ gameSlug, visible, onClose }: LeaderboardProps) {
  const { displayName, setDisplayName } = useGameStore();
  const [entries, setEntries]   = useState<Entry[]>([]);
  const [loading, setLoading]   = useState(false);
  const [nameInput, setNameInput] = useState(displayName);
  const [localBest, setLocalBest] = useState(0);

  const fetchScores = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/scores?game=${gameSlug}&limit=10`);
      if (res.ok) setEntries(await res.json());
    } catch { /* fallback to local only */ }
    setLoading(false);
  }, [gameSlug]);

  useEffect(() => {
    if (!visible) return;
    fetchScores();
    scoreService.getStats(gameSlug).then((s) => setLocalBest(s.bestScore));
    setNameInput(displayName);
  }, [visible, gameSlug, fetchScores, displayName]);

  const saveName = () => {
    const trimmed = nameInput.trim().slice(0, 20);
    if (trimmed) setDisplayName(trimmed);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            className="w-full max-w-sm rounded-2xl overflow-hidden"
            initial={{ scale: 0.92, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, y: 20 }}
            style={{ background: "#12122a", border: "1px solid rgba(255,255,255,0.1)" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4"
              style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
              <div className="flex items-center gap-2">
                <span className="text-xl">🏆</span>
                <span className="font-heading text-white font-semibold text-base">Leaderboard</span>
              </div>
              <button onClick={onClose}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors text-lg">
                ✕
              </button>
            </div>

            {/* Scores list */}
            <div className="px-5 py-3" style={{ minHeight: 200 }}>
              {loading ? (
                <div className="flex justify-center py-8">
                  <div className="w-6 h-6 rounded-full border-2 border-transparent animate-spin"
                    style={{ borderTopColor: "#FF9933" }} />
                </div>
              ) : entries.length === 0 ? (
                <p className="text-center text-white/40 text-sm py-8">No scores yet. Be the first!</p>
              ) : (
                <ol className="space-y-2">
                  {entries.map((e, i) => (
                    <li key={i} className="flex items-center gap-3">
                      <span className="text-base w-6 text-center flex-shrink-0">
                        {i < 3 ? MEDAL[i] : <span className="text-white/40 text-sm font-heading">#{i + 1}</span>}
                      </span>
                      <span className="flex-1 text-sm text-white/90 truncate font-heading">
                        {e.username}
                      </span>
                      <span className="font-heading text-sm font-bold"
                        style={{ color: i === 0 ? "#FFD700" : i === 1 ? "#C0C0C0" : i === 2 ? "#CD7F32" : "#fff" }}>
                        {e.score.toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Your best */}
            {localBest > 0 && (
              <div className="mx-5 mb-3 px-3 py-2 rounded-lg text-sm flex justify-between"
                style={{ background: "rgba(255,153,51,0.08)", border: "1px solid rgba(255,153,51,0.2)" }}>
                <span className="text-white/60">Your best</span>
                <span className="font-heading font-bold text-orange-400">{localBest.toLocaleString()}</span>
              </div>
            )}

            {/* Display name */}
            <div className="px-5 pb-4 pt-1" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
              <p className="text-xs text-white/40 mb-2 mt-3">Display name on leaderboard</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={20}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveName()}
                  placeholder="Anonymous"
                  className="flex-1 rounded-lg px-3 py-2 text-sm text-white outline-none"
                  style={{
                    background: "rgba(255,255,255,0.07)",
                    border: "1px solid rgba(255,255,255,0.12)",
                  }}
                />
                <button onClick={saveName}
                  className="px-4 py-2 rounded-lg text-sm font-heading font-semibold transition-colors"
                  style={{ background: "#FF9933", color: "#000" }}>
                  Save
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
