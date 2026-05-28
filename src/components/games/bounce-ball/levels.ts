import type { Level } from "@/types";

export const CANVAS_W = 460;
export const CANVAS_H = 580;
export const BALL_R   = 10;
export const BRICK_H  = 22;
export const BRICK_GAP = 4;
export const BRICK_COLS = 9;

// ballSpeed = peak speed at end of level. Ball starts at 70% and ramps up
// as bricks are cleared (see useBounceBall tick).
export const levels: Level[] = [
  {
    id: 1,
    name: "Dawn",
    ballSpeed: 3.2,
    paddleWidth: 90,
    rows: 4,
    hpPerRow: [1, 1, 1, 1],
    bgGradient: ["#0A0A1A", "#1a0a00"],
    ballColor: "#FF9933",
    rowColors: ["#FF5733", "#FF7043", "#FF9933", "#FFB347"],
  },
  {
    id: 2,
    name: "Ember",
    ballSpeed: 3.7,
    paddleWidth: 85,
    rows: 5,
    hpPerRow: [1, 1, 1, 2, 2],
    bgGradient: ["#0A0A1A", "#0f0026"],
    ballColor: "#CC00FF",
    rowColors: ["#9B59B6", "#8E44AD", "#CC00FF", "#FF00CC", "#FF3399"],
  },
  {
    id: 3,
    name: "Storm",
    ballSpeed: 4.1,
    paddleWidth: 80,
    rows: 6,
    hpPerRow: [1, 1, 2, 2, 2, 3],
    bgGradient: ["#0A0A1A", "#001a1a"],
    ballColor: "#00F5FF",
    rowColors: ["#00BCD4", "#0097A7", "#00838F", "#006064", "#00BFA5", "#00F5FF"],
  },
  {
    id: 4,
    name: "Aurora",
    ballSpeed: 4.5,
    paddleWidth: 75,
    rows: 6,
    hpPerRow: [1, 2, 2, 2, 3, 3],
    bgGradient: ["#0A0A1A", "#1a001a"],
    ballColor: "#FF00FF",
    rowColors: ["#E040FB", "#CE93D8", "#BA68C8", "#AB47BC", "#9C27B0", "#7B1FA2"],
  },
  {
    id: 5,
    name: "Inferno",
    ballSpeed: 4.9,
    paddleWidth: 70,
    rows: 7,
    hpPerRow: [1, 1, 2, 2, 3, 3, 4],
    bgGradient: ["#0A0A1A", "#1a0000"],
    ballColor: "#FF1744",
    rowColors: ["#FF1744", "#FF5252", "#FF6D00", "#FF9100", "#FFD740", "#FF6D00", "#FF1744"],
  },
  {
    id: 6,
    name: "Cosmos",
    ballSpeed: 5.4,
    paddleWidth: 65,
    rows: 8,
    hpPerRow: [1, 2, 2, 3, 3, 4, 4, 5],
    bgGradient: ["#0A0A1A", "#000a1a"],
    ballColor: "#FFD700",
    rowColors: ["#FF1744", "#FF6D00", "#FFD740", "#69F0AE", "#00E5FF", "#AA00FF", "#FF4081", "#FFD700"],
  },
];
