"use client";

import React, { useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useFullscreen } from "@/hooks/useFullscreen";
import { useGameStore } from "@/store/gameStore";
import { audioManager } from "@/lib/audioManager";
import FullscreenButton from "./FullscreenButton";
import PauseMenu from "./PauseMenu";
import Leaderboard from "@/components/ui/Leaderboard";

interface GameWrapperProps {
  children: React.ReactNode;
  gameSlug: string;
  title: string;
  score?: number;
  lives?: number;
  level?: number | string;
  maxLives?: number;
  isPaused?: boolean;
  onPauseToggle?: () => void;
  onRestart?: () => void;
  showHints?: boolean;
  mobileHintText?: string;
}

/**
 * Shell around every game — provides back button, fullscreen toggle,
 * pause menu, score HUD, audio mute, and mobile touch hint.
 */
export default function GameWrapper({
  children,
  gameSlug,
  title,
  score = 0,
  lives = 3,
  level,
  maxLives = 3,
  isPaused = false,
  onPauseToggle,
  onRestart,
  showHints = true,
  mobileHintText = "Tap to control",
}: GameWrapperProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(containerRef);
  const { isMuted, toggleMute } = useGameStore();

  const [showTouchHint, setShowTouchHint] = useState(showHints);
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  // Sync audio manager with store
  useEffect(() => {
    audioManager?.setMuted(isMuted);
  }, [isMuted]);

  // Hide touch hint after 3 s
  useEffect(() => {
    if (!showHints) return;
    const t = setTimeout(() => setShowTouchHint(false), 3000);
    return () => clearTimeout(t);
  }, [showHints]);

  const handleBack = () => {
    audioManager?.play("buttonClick");
    router.back();
  };

  const handlePause = () => {
    audioManager?.play("buttonClick");
    onPauseToggle?.();
  };

  const handleMute = () => {
    toggleMute();
  };

  const handleRestart = () => {
    onRestart?.();
  };

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col"
      style={{
        background: "var(--midnight)",
        minHeight: "100dvh",
        width: "100%",
      }}
    >
      {/* ── Top HUD bar ──────────────────────────────────────────────── */}
      <div
        className="flex items-center justify-between px-3 py-2 z-20 relative"
        style={{
          height: "var(--hud-height, 56px)",
          background: "rgba(10,10,26,0.85)",
          backdropFilter: "blur(8px)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
        }}
      >
        {/* Left: back */}
        <button
          onClick={handleBack}
          className="flex items-center gap-1.5 text-white/70 hover:text-white transition-colors px-2 py-1.5 rounded-lg hover:bg-white/10"
          style={{ minHeight: 44 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 5l-7 7 7 7"/>
          </svg>
          <span className="font-heading text-sm hidden sm:inline">Back</span>
        </button>

        {/* Center: title + score/lives on desktop */}
        <div className="flex flex-col items-center">
          <span className="font-heading text-sm font-semibold text-white leading-none">
            {title}
          </span>
          <div className="flex items-center gap-3 mt-0.5">
            {/* Lives */}
            <div className="flex items-center gap-0.5">
              {Array.from({ length: maxLives }).map((_, i) => (
                <span key={i} className="text-xs leading-none"
                  style={{ opacity: i < lives ? 1 : 0.2 }}>
                  ❤️
                </span>
              ))}
            </div>
            {/* Score */}
            <span className="font-heading text-xs font-semibold text-white/80">
              {score.toLocaleString()}
            </span>
            {/* Level */}
            {level !== undefined && (
              <span className="text-xs text-white/50 font-heading">
                Lv.{level}
              </span>
            )}
          </div>
        </div>

        {/* Right: mute + pause + fullscreen */}
        <div className="flex items-center gap-1">
          <button
            onClick={handleMute}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            {isMuted ? "🔇" : "🔊"}
          </button>

          <button
            onClick={() => setShowLeaderboard(true)}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            title="Leaderboard"
          >
            🏆
          </button>

          {onPauseToggle && (
            <button
              onClick={handlePause}
              className="w-9 h-9 flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              {isPaused ? "▶" : "⏸"}
            </button>
          )}

          <FullscreenButton
            isFullscreen={isFullscreen}
            onToggle={() => toggleFullscreen(containerRef.current ?? undefined)}
          />
        </div>
      </div>

      {/* ── Game canvas area ─────────────────────────────────────────── */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {children}

        {/* Touch hint */}
        <AnimatePresence>
          {showTouchHint && (
            <motion.div
              className="touch-hint absolute bottom-8 left-1/2 -translate-x-1/2 pointer-events-none z-30"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <div
                className="px-4 py-2 rounded-full text-sm text-white/70"
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                👆 {mobileHintText}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Leaderboard modal ───────────────────────────────────────── */}
      <Leaderboard
        gameSlug={gameSlug}
        visible={showLeaderboard}
        onClose={() => setShowLeaderboard(false)}
      />

      {/* ── Pause overlay ────────────────────────────────────────────── */}
      {onPauseToggle && (
        <PauseMenu
          visible={isPaused}
          onResume={handlePause}
          onRestart={handleRestart}
          onHome={handleBack}
          isMuted={isMuted}
          onToggleMute={handleMute}
        />
      )}
    </div>
  );
}
