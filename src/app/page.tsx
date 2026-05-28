"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import HeroSection    from "@/components/hub/HeroSection";
import CategoryFilter from "@/components/hub/CategoryFilter";
import GameGrid       from "@/components/hub/GameGrid";
import FeaturedGame   from "@/components/hub/FeaturedGame";
import MobileNav      from "@/components/hub/MobileNav";
import SettingsPanel  from "@/components/hub/SettingsPanel";

export default function HubPage() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-dvh" style={{ background: "var(--midnight)" }}>
      {/* ── Hero ─────────────────────────────────────────────────── */}
      <HeroSection />

      {/* ── Header nav (desktop) ────────────────────────────────── */}
      <header
        className="sticky top-0 z-40 hidden sm:flex items-center justify-between px-6 py-3"
        style={{
          background: "rgba(10,10,26,0.92)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
        }}
      >
        <span className="font-heading text-lg font-semibold gradient-text-india">
          GameStation TS
        </span>
        <button
          onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-2 text-sm text-white/60 hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/10 transition-colors"
        >
          ⚙️ Settings
        </button>
      </header>

      {/* ── Main content ────────────────────────────────────────── */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pb-24 pt-6 space-y-8">

        {/* Featured game */}
        <section>
          <motion.h2
            className="font-heading text-sm font-semibold text-white/50 uppercase tracking-widest mb-3"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
          >
            ⭐ Featured
          </motion.h2>
          <FeaturedGame />
        </section>

        {/* Game catalogue */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <motion.h2
              className="font-heading text-sm font-semibold text-white/50 uppercase tracking-widest"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 }}
            >
              🎮 All Games
            </motion.h2>
          </div>

          {/* Category pills */}
          <div className="mb-5">
            <CategoryFilter />
          </div>

          {/* Game cards grid */}
          <GameGrid />
        </section>

        {/* Footer */}
        <footer className="text-center pt-6 border-t border-white/5">
          <p className="font-heading gradient-text-india text-lg font-semibold">GameStation TS</p>
          <p className="text-white/30 text-xs mt-1">Made with ❤️ in India · Free to Play · No Ads</p>
        </footer>
      </main>

      {/* ── Mobile bottom nav ───────────────────────────────────── */}
      <MobileNav />

      {/* ── Settings panel ──────────────────────────────────────── */}
      <SettingsPanel visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
