"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGameStore } from "@/store/gameStore";

interface SettingsPanelProps {
  visible: boolean;
  onClose: () => void;
}

export default function SettingsPanel({ visible, onClose }: SettingsPanelProps) {
  const {
    isMuted, toggleMute,
    isFestiveMode, toggleFestiveMode,
    touchMode, setTouchMode,
    displayName, setDisplayName,
  } = useGameStore();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
        >
          <motion.div
            className="glass-card w-full max-w-sm mx-4 mb-4 sm:mb-0 p-6"
            initial={{ y: 60 }}
            animate={{ y: 0 }}
            exit={{ y: 60 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-heading text-lg font-semibold text-white">⚙️ Settings</h2>
              <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors">✕</button>
            </div>

            <div className="space-y-4">
              {/* Display name */}
              <div>
                <label className="text-xs text-white/50 font-heading uppercase tracking-wider mb-1.5 block">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter your name…"
                  maxLength={20}
                  className="w-full px-3 py-2.5 rounded-xl text-sm text-white placeholder-white/30 outline-none focus:ring-1"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    fontFamily: "'DM Sans', sans-serif",
                  }}
                />
              </div>

              {/* Toggles */}
              {[
                { label: "Sound Effects",    icon: isMuted ? "🔇" : "🔊", value: !isMuted,       onToggle: toggleMute },
                { label: "Festive Mode 🪔",  icon: "✨",                   value: isFestiveMode,  onToggle: toggleFestiveMode },
                { label: "Touch Controls",   icon: "👆",                   value: touchMode,      onToggle: () => setTouchMode(!touchMode) },
              ].map(({ label, icon, value, onToggle }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-sm text-white/70 font-heading">
                    {icon} {label}
                  </span>
                  <button
                    onClick={onToggle}
                    className="relative w-11 h-6 rounded-full transition-colors"
                    style={{
                      background: value
                        ? "linear-gradient(135deg, #FF9933, #FF6B00)"
                        : "rgba(255,255,255,0.1)",
                    }}
                  >
                    <span
                      className="absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all duration-200"
                      style={{ left: value ? "calc(100% - 22px)" : "2px" }}
                    />
                  </button>
                </div>
              ))}

              {/* Touch mode description */}
              {touchMode && (
                <p className="text-xs text-white/40 px-1">
                  Touch controls show on-screen D-pad / buttons inside games. Great for mobile!
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
