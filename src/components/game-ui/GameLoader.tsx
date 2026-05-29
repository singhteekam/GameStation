"use client";

// Client wrapper for all `ssr: false` dynamic imports.
// Must be a Client Component — `ssr: false` is not allowed in Server Components.

import dynamic from "next/dynamic";
import React from "react";

function GameLoadingScreen() {
  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center gap-4"
      style={{ background: "#0A0A1A" }}
    >
      <div
        className="w-12 h-12 rounded-full border-2 border-transparent animate-spin"
        style={{
          borderTopColor: "#FF9933",
          borderRightColor: "rgba(255,153,51,0.3)",
        }}
      />
      <p className="font-heading text-white/50 text-sm">Loading game…</p>
    </div>
  );
}

const BounceBallGame = dynamic(
  () => import("@/components/games/bounce-ball/BounceBallGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const SnakeGame = dynamic(
  () => import("@/components/games/snake/SnakeGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const MinesweeperGame = dynamic(
  () => import("@/components/games/minesweeper/MinesweeperGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const TambolaGame = dynamic(
  () => import("@/components/games/tambola/TambolaGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const FlappyBirdGame = dynamic(
  () => import("@/components/games/flappy-bird/FlappyBirdGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const Game2048 = dynamic(
  () => import("@/components/games/game-2048/Game2048"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const PingPongGame = dynamic(
  () => import("@/components/games/ping-pong/PingPongGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const TetrisGame = dynamic(
  () => import("@/components/games/tetris/TetrisGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const SimonSaysGame = dynamic(
  () => import("@/components/games/simon-says/SimonSaysGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const WhackAMoleGame = dynamic(
  () => import("@/components/games/whack-a-mole/WhackAMoleGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const TicTacToeGame = dynamic(
  () => import("@/components/games/tic-tac-toe/TicTacToeGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const PacManGame = dynamic(
  () => import("@/components/games/pac-man/PacManGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const DoodleJumpGame = dynamic(
  () => import("@/components/games/doodle-jump/DoodleJumpGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const FruitSlicerGame = dynamic(
  () => import("@/components/games/fruit-slicer/FruitSlicerGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const CandyCrushGame = dynamic(
  () => import("@/components/games/candy-crush/CandyCrushGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const SlitherGame = dynamic(
  () => import("@/components/games/slither/SlitherGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);
const BounceTalesGame = dynamic(
  () => import("@/components/games/bounce-tales/BounceTalesGame"),
  { ssr: false, loading: () => <GameLoadingScreen /> }
);

const GAME_COMPONENTS: Record<string, React.ComponentType> = {
  "bounce-ball":  BounceBallGame,
  "snake":        SnakeGame,
  "minesweeper":  MinesweeperGame,
  "tambola":      TambolaGame,
  "flappy-bird":  FlappyBirdGame,
  "2048":         Game2048,
  "ping-pong":    PingPongGame,
  "tetris":       TetrisGame,
  "simon-says":   SimonSaysGame,
  "whack-a-mole": WhackAMoleGame,
  "tic-tac-toe":  TicTacToeGame,
  "pac-man":      PacManGame,
  "doodle-jump":  DoodleJumpGame,
  "fruit-slicer":  FruitSlicerGame,
  "candy-crush":   CandyCrushGame,
  "slither":        SlitherGame,
  "bounce-tales":   BounceTalesGame,
};

interface GameLoaderProps {
  slug: string;
}

export default function GameLoader({ slug }: GameLoaderProps) {
  const Component = GAME_COMPONENTS[slug];
  if (!Component) {
    return (
      <div className="flex flex-col items-center justify-center min-h-dvh gap-4">
        <div className="text-5xl">🎮</div>
        <p className="font-heading text-white/50">Game not found</p>
      </div>
    );
  }
  return <Component />;
}
