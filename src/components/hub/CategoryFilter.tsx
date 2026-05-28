"use client";

import React from "react";
import { motion } from "framer-motion";
import { useGameStore } from "@/store/gameStore";
import type { GameCategory } from "@/types";

type FilterOption = {
  value: "all" | GameCategory;
  label: string;
  emoji: string;
};

const FILTERS: FilterOption[] = [
  { value: "all",     label: "All Games", emoji: "🎮" },
  { value: "action",  label: "Action",    emoji: "⚡" },
  { value: "classic", label: "Classic",   emoji: "🕹️" },
  { value: "indian",  label: "Indian",    emoji: "🇮🇳" },
  { value: "trivia",  label: "Trivia",    emoji: "🧠" },
];

export default function CategoryFilter() {
  const { activeCategory, setCategory } = useGameStore();

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide" style={{ scrollbarWidth: "none" }}>
      {FILTERS.map((f) => {
        const active = activeCategory === f.value;
        return (
          <motion.button
            key={f.value}
            onClick={() => setCategory(f.value)}
            className="relative flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-heading font-semibold whitespace-nowrap transition-colors"
            style={{
              background: active
                ? "linear-gradient(135deg, #FF9933, #FF6B00)"
                : "rgba(255,255,255,0.06)",
              color: active ? "#fff" : "rgba(255,255,255,0.6)",
              border: active
                ? "1px solid rgba(255,153,51,0.5)"
                : "1px solid rgba(255,255,255,0.08)",
              minHeight: 40,
            }}
            whileTap={{ scale: 0.96 }}
          >
            <span>{f.emoji}</span>
            <span>{f.label}</span>
            {active && (
              <motion.div
                layoutId="active-pill"
                className="absolute inset-0 rounded-full"
                style={{ background: "rgba(255,153,51,0.15)", zIndex: -1 }}
              />
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
