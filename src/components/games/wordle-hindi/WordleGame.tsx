"use client";

import React from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import GameWrapper from "@/components/game-ui/GameWrapper";

export default function WordleGame() {
  const router = useRouter();
  return (
    <GameWrapper gameSlug="wordle-hindi" title="Wordle Hindi" score={0} lives={6} maxLives={6}>
      <div className="flex flex-col items-center justify-center text-center px-6 gap-4">
        <div className="text-7xl">🔤</div>
        <h2 className="font-heading text-2xl font-semibold text-white">Wordle Hindi</h2>
        <p className="font-hindi text-white/40">वर्डल हिंदी</p>
        <motion.div
          className="px-5 py-3 rounded-xl text-sm text-white/60"
          style={{ background: "rgba(255,153,51,0.1)", border: "1px solid rgba(255,153,51,0.2)" }}
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        >
          🚧 Coming Soon — in the next session!
        </motion.div>
        <button onClick={() => router.back()} className="game-btn game-btn-outline mt-2">
          ← Back to Hub
        </button>
      </div>
    </GameWrapper>
  );
}
