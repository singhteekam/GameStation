"use client";

import React from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useLocalScore } from "@/hooks/useLocalScore";
import { audioManager } from "@/lib/audioManager";
import type { GameConfig } from "@/types";

interface GameCardProps {
  game: GameConfig;
  index: number;
}

const difficultyColor = {
  easy:   "#138808",
  medium: "#FF9933",
  hard:   "#FF0044",
};

const difficultyLabel = {
  easy:   "Easy",
  medium: "Medium",
  hard:   "Hard",
};

export default function GameCard({ game, index }: GameCardProps) {
  const router = useRouter();
  const { localScore } = useLocalScore(game.slug);

  const handlePlay = () => {
    audioManager?.play("buttonClick");
    router.push(`/games/${game.slug}`);
  };

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 24 },
        show:   { opacity: 1, y: 0  },
      }}
      whileHover={{
        y: -8,
        scale: 1.03,
        boxShadow: "0 20px 60px rgba(0,0,0,0.4)",
        transition: { type: "spring", stiffness: 400, damping: 20 },
      }}
      whileTap={{ scale: 0.97 }}
      className="relative glass-card glass-card-hover flex flex-col overflow-hidden cursor-pointer group"
      onClick={handlePlay}
      style={{
        borderTop: `2px solid ${game.themeColor}33`,
      }}
    >
      {/* Top accent glow */}
      <div
        className="absolute top-0 left-0 right-0 h-24 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse 80% 60% at 50% 0%, ${game.themeColor}18, transparent)`,
        }}
      />

      {/* Badges */}
      <div className="absolute top-3 right-3 flex gap-1.5 z-10">
        {game.isNew && (
          <span
            className="text-xs px-2 py-0.5 rounded-full font-heading font-semibold"
            style={{ background: "rgba(255,153,51,0.2)", color: "#FF9933", border: "1px solid rgba(255,153,51,0.3)" }}
          >
            NEW
          </span>
        )}
        {game.isFeatured && (
          <span
            className="text-xs px-2 py-0.5 rounded-full font-heading font-semibold"
            style={{ background: "rgba(19,136,8,0.2)", color: "#138808", border: "1px solid rgba(19,136,8,0.3)" }}
          >
            ⭐ Featured
          </span>
        )}
      </div>

      {/* Emoji */}
      <div className="pt-6 pb-3 flex justify-center">
        <span
          className="text-5xl sm:text-6xl transition-transform duration-300 group-hover:scale-110"
          style={{ filter: `drop-shadow(0 0 12px ${game.themeColor}66)` }}
        >
          {game.emoji}
        </span>
      </div>

      {/* Info */}
      <div className="px-4 pb-4 flex-1 flex flex-col">
        <h3 className="font-heading text-base font-semibold text-white mb-2 leading-tight">
          {game.title}
        </h3>

        {/* Category + Difficulty */}
        <div className="flex items-center gap-1.5 mb-3">
          <span
            className="text-xs px-2 py-0.5 rounded-full capitalize"
            style={{
              background: `${game.themeColor}22`,
              color: game.themeColor,
              border: `1px solid ${game.themeColor}44`,
              fontFamily: "'Sora', sans-serif",
              fontWeight: 600,
            }}
          >
            {game.category}
          </span>
          <span
            className="text-xs px-2 py-0.5 rounded-full font-heading font-semibold"
            style={{
              background: `${difficultyColor[game.difficulty]}18`,
              color: difficultyColor[game.difficulty],
            }}
          >
            {difficultyLabel[game.difficulty]}
          </span>
        </div>

        {/* Best score */}
        {localScore.bestScore > 0 ? (
          <div className="mt-auto flex items-center gap-1 text-xs text-white/40">
            <span>🏆</span>
            <span>Best: <strong className="text-white/70">{localScore.bestScore.toLocaleString()}</strong></span>
          </div>
        ) : (
          <div className="mt-auto text-xs text-white/30">Not played yet</div>
        )}
      </div>

      {/* Play overlay on hover */}
      <div
        className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 rounded-[16px]"
        style={{ background: "rgba(0,0,0,0.45)" }}
      >
        <motion.div
          initial={{ scale: 0.7 }}
          whileHover={{ scale: 1 }}
          className="game-btn game-btn-primary px-6 py-3 text-sm pointer-events-none"
        >
          ▶ Play
        </motion.div>
      </div>
    </motion.div>
  );
}
