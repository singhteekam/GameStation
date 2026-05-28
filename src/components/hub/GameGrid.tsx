"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGameStore } from "@/store/gameStore";
import { getGamesByCategory } from "@/lib/gameRegistry";
import GameCard from "./GameCard";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

export default function GameGrid() {
  const { activeCategory } = useGameStore();
  const games = getGamesByCategory(activeCategory);

  return (
    <div id="game-grid">
      {games.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-6xl mb-4">🎮</div>
          <p className="font-heading text-white/50 text-lg">No games in this category yet.</p>
          <p className="text-white/30 text-sm mt-1">Check back soon!</p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeCategory}
            variants={container}
            initial="hidden"
            animate="show"
            className="grid gap-4 sm:gap-5"
            style={{
              gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
            }}
          >
            {games.map((game, i) => (
              <GameCard key={game.slug} game={game} index={i} />
            ))}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
