"use client";

import React from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { getGame } from "@/lib/gameRegistry";
import { audioManager } from "@/lib/audioManager";

export default function FeaturedGame() {
  const router = useRouter();
  const game = getGame("bounce-ball");

  if (!game) return null;

  const handlePlay = () => {
    audioManager?.play("buttonClick");
    router.push(`/games/${game.slug}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="gradient-border relative overflow-hidden rounded-2xl cursor-pointer group"
      onClick={handlePlay}
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
      style={{
        background: "linear-gradient(135deg, #111827 0%, #1a0a2e 100%)",
        minHeight: 160,
      }}
    >
      {/* Glow blob */}
      <div
        className="absolute -top-10 -right-10 w-64 h-64 rounded-full pointer-events-none"
        style={{
          background: "radial-gradient(circle, rgba(255,153,51,0.15) 0%, transparent 70%)",
        }}
      />

      <div className="relative flex items-center gap-6 p-6">
        {/* Big emoji */}
        <motion.div
          className="shrink-0"
          animate={{ y: [0, -6, 0] }}
          transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
          style={{ filter: "drop-shadow(0 0 20px rgba(255,153,51,0.6))" }}
        >
          <span className="text-6xl sm:text-7xl">{game.emoji}</span>
        </motion.div>

        {/* Text */}
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span
              className="text-xs px-2 py-0.5 rounded-full font-heading font-semibold"
              style={{ background: "rgba(255,153,51,0.2)", color: "#FF9933", border: "1px solid rgba(255,153,51,0.3)" }}
            >
              ⭐ Game of the Week
            </span>
          </div>
          <h3 className="font-heading text-xl sm:text-2xl font-semibold text-white mb-2">
            {game.title}
          </h3>
          <p className="text-white/60 text-sm leading-relaxed max-w-md">
            {game.description}
          </p>
        </div>

        {/* Play button */}
        <div className="shrink-0 hidden sm:block">
          <div className="game-btn game-btn-primary px-6 py-3 group-hover:scale-105 transition-transform">
            ▶ Play Now
          </div>
        </div>
      </div>

      {/* Mobile play hint */}
      <div className="sm:hidden px-6 pb-4">
        <div className="game-btn game-btn-primary w-full py-3 text-sm">▶ Play Now</div>
      </div>
    </motion.div>
  );
}
