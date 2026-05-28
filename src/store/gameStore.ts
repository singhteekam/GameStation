import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GameCategory, GameStore } from "@/types";

export const useGameStore = create<GameStore>()(
  persist(
    (set) => ({
      // ── Active game ──────────────────────────────────────────────────────
      activeGame: null,
      setActiveGame: (slug) => set({ activeGame: slug }),

      // ── Audio ────────────────────────────────────────────────────────────
      isMuted: false,
      toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),

      // ── Theme (always dark) ──────────────────────────────────────────────
      isDarkMode: true,

      // ── Festive mode ─────────────────────────────────────────────────────
      isFestiveMode: false,
      toggleFestiveMode: () => set((s) => ({ isFestiveMode: !s.isFestiveMode })),

      // ── User preferences ─────────────────────────────────────────────────
      displayName: "",
      setDisplayName: (name) => set({ displayName: name }),

      // ── Category filter on hub ───────────────────────────────────────────
      activeCategory: "all",
      setCategory: (cat: "all" | GameCategory) => set({ activeCategory: cat }),

      // ── Touch mode (for mobile game controls) ────────────────────────────
      touchMode: false,
      setTouchMode: (enabled) => set({ touchMode: enabled }),
    }),
    {
      name: "gamestation-prefs",
      // Only persist user preferences, not ephemeral state
      partialize: (s) => ({
        isMuted: s.isMuted,
        isFestiveMode: s.isFestiveMode,
        displayName: s.displayName,
        touchMode: s.touchMode,
      }),
    }
  )
);
