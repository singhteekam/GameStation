"use client";

import React from "react";
import CountUp from "react-countup";

interface ScoreHUDProps {
  score: number;
  lives: number;
  level?: number | string;
  maxLives?: number;
}

/** Top-center overlay showing score, lives (heart icons), and current level. */
export default function ScoreHUD({
  score,
  lives,
  level,
  maxLives = 3,
}: ScoreHUDProps) {
  return (
    <div
      className="flex items-center justify-between w-full px-3 py-2 pointer-events-none select-none"
      style={{ height: "var(--hud-height, 56px)" }}
    >
      {/* Lives */}
      <div className="flex items-center gap-1">
        {Array.from({ length: maxLives }).map((_, i) => (
          <span
            key={i}
            className="text-xl leading-none transition-all duration-200"
            style={{ opacity: i < lives ? 1 : 0.2, filter: i < lives ? "none" : "grayscale(1)" }}
          >
            ❤️
          </span>
        ))}
      </div>

      {/* Score */}
      <div className="flex flex-col items-center">
        <span className="text-xs text-white/50 font-heading uppercase tracking-widest">
          Score
        </span>
        <span
          className="font-heading font-semibold text-white leading-none"
          style={{ fontSize: "1.25rem" }}
        >
          <CountUp end={score} duration={0.3} preserveValue />
        </span>
      </div>

      {/* Level */}
      {level !== undefined && (
        <div className="flex flex-col items-end">
          <span className="text-xs text-white/50 font-heading uppercase tracking-widest">
            Level
          </span>
          <span className="font-heading font-semibold text-white leading-none text-base">
            {level}
          </span>
        </div>
      )}
    </div>
  );
}
