import type { GameConfig } from "@/types";

export const games: GameConfig[] = [
  {
    slug: "bounce-ball",
    title: "Bounce Ball",
    description:
      "Classic brick-breaker with 6 stunning space-themed levels, glowing ball physics and satisfying particle explosions.",
    category: "action",
    emoji: "🎯",
    difficulty: "medium",
    isFeatured: true,
    controls: {
      desktop: "Mouse to move · Space / Click to launch · P to pause",
      mobile: "Touch to move · Tap to launch",
    },
    themeColor: "#FF9933",
  },
  {
    slug: "snake",
    title: "Snake",
    description:
      "Neon-lit snake on a dark grid. Eat glowing food, grow longer, and don't eat yourself!",
    category: "classic",
    emoji: "🐍",
    difficulty: "easy",
    controls: {
      desktop: "Arrow keys or WASD to move",
      mobile: "Swipe to change direction",
    },
    themeColor: "#39FF14",
  },
  {
    slug: "minesweeper",
    title: "Minesweeper",
    description:
      "Classic mine-clearing puzzle with a warm-color theme. Three difficulty levels from 9×9 to 16×30.",
    category: "classic",
    emoji: "💣",
    difficulty: "hard",
    controls: {
      desktop: "Left click to reveal · Right click to flag",
      mobile: "Tap to reveal · Long press to flag",
    },
    themeColor: "#4A00E0",
  },
  {
    slug: "wordle",
    title: "Wordle",
    description:
      "Guess the 5-letter word in 6 attempts. Daily word mode + unlimited random play!",
    category: "classic",
    emoji: "🔤",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "Type letters · Enter to submit · Backspace to delete",
      mobile: "Tap on-screen keyboard",
    },
    themeColor: "#FF9933",
  },
  {
    slug: "tambola",
    title: "Tambola",
    description:
      "India's favourite Housie! Auto-caller, beautiful tickets, and family-friendly fun for up to 4 players.",
    category: "indian",
    emoji: "🎴",
    difficulty: "easy",
    isNew: true,
    controls: {
      desktop: "Click numbers to mark · Auto-caller announces each draw",
      mobile: "Tap numbers to mark",
    },
    themeColor: "#138808",
  },
  {
    slug: "flappy-bird",
    title: "Flappy Bird",
    description:
      "Tap to flap through the pipes! One hit and it's over. How far can you go before you crash?",
    category: "action",
    emoji: "🐤",
    difficulty: "hard",
    isNew: true,
    controls: {
      desktop: "Space / Click to flap",
      mobile: "Tap to flap",
    },
    themeColor: "#FFD600",
  },
  {
    slug: "2048",
    title: "2048",
    description:
      "Slide tiles to merge matching numbers. Reach the 2048 tile to win!",
    category: "classic",
    emoji: "🔢",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "Arrow keys to slide tiles",
      mobile: "Swipe to slide tiles",
    },
    themeColor: "#f59563",
  },
  {
    slug: "ping-pong",
    title: "Ping Pong",
    description:
      "Classic table tennis against an AI opponent. First to 7 points wins the match!",
    category: "action",
    emoji: "🏓",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "W/S or ↑/↓ to move paddle",
      mobile: "Drag to move paddle",
    },
    themeColor: "#2196F3",
  },
  {
    slug: "tetris",
    title: "Tetris",
    description:
      "Stack falling blocks, clear lines and reach the highest level before the board fills up!",
    category: "classic",
    emoji: "🧱",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "← → move · ↑ rotate · ↓ soft drop · Space hard drop · C hold",
      mobile: "Swipe to move/drop · Tap to rotate",
    },
    themeColor: "#AA00FF",
  },
  {
    slug: "simon-says",
    title: "Simon Says",
    description:
      "Watch the flashing colour sequence and repeat it back. How many rounds can you remember?",
    category: "classic",
    emoji: "🎨",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "Click the coloured buttons in order",
      mobile: "Tap the coloured buttons in order",
    },
    themeColor: "#FF1744",
  },
  {
    slug: "whack-a-mole",
    title: "Whack-a-Mole",
    description:
      "Bonk the moles before they vanish! They get faster as your score rises. 60 seconds on the clock.",
    category: "action",
    emoji: "🦔",
    difficulty: "easy",
    isNew: true,
    controls: {
      desktop: "Click moles to whack them",
      mobile: "Tap moles to whack them",
    },
    themeColor: "#8B4513",
  },
];

export function getGame(slug: string): GameConfig | undefined {
  return games.find((g) => g.slug === slug);
}

export function getGamesByCategory(
  category: "all" | GameConfig["category"]
): GameConfig[] {
  if (category === "all") return games;
  return games.filter((g) => g.category === category);
}
