"use client";

import React from "react";

interface FullscreenButtonProps {
  isFullscreen: boolean;
  onToggle: () => void;
}

export default function FullscreenButton({
  isFullscreen,
  onToggle,
}: FullscreenButtonProps) {
  return (
    <button
      onClick={onToggle}
      title={isFullscreen ? "Exit Fullscreen (F)" : "Fullscreen (F)"}
      className="w-9 h-9 flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
      style={{ minWidth: 36, minHeight: 36 }}
    >
      {isFullscreen ? (
        // Compress icon
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M8 3v3a2 2 0 0 1-2 2H3"/>
          <path d="M21 8h-3a2 2 0 0 1-2-2V3"/>
          <path d="M3 16h3a2 2 0 0 1 2 2v3"/>
          <path d="M16 21v-3a2 2 0 0 1 2-2h3"/>
        </svg>
      ) : (
        // Expand icon
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 8V3h5"/>
          <path d="M21 8V3h-5"/>
          <path d="M3 16v5h5"/>
          <path d="M21 16v5h-5"/>
        </svg>
      )}
    </button>
  );
}
