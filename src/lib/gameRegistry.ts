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
  {
    slug: "tic-tac-toe",
    title: "Tic-Tac-Toe",
    description:
      "Classic X vs O — challenge an unbeatable AI on Hard, or go head-to-head with a friend in 2-player mode!",
    category: "classic",
    emoji: "❌",
    difficulty: "easy",
    isNew: true,
    controls: {
      desktop: "Click cells to place your mark",
      mobile: "Tap cells to place your mark",
    },
    themeColor: "#FF9933",
  },
  {
    slug: "pac-man",
    title: "Pac-Man",
    description:
      "Eat all the dots, dodge the ghosts, and chomp power pellets to turn the tables. Three difficulty levels!",
    category: "classic",
    emoji: "👻",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "Arrow keys or WASD to move · P to pause",
      mobile: "Swipe to change direction",
    },
    themeColor: "#FFD700",
  },
  {
    slug: "doodle-jump",
    title: "Doodle Jump",
    description:
      "Jump on platforms, leap over enemies and reach for the stars! How high can you go?",
    category: "action",
    emoji: "🦘",
    difficulty: "easy",
    isNew: true,
    controls: {
      desktop: "← → Arrow keys or A/D to move",
      mobile: "Tap left/right sides of the screen",
    },
    themeColor: "#39FF14",
  },
  {
    slug: "fruit-slicer",
    title: "Fruit Slicer",
    description:
      "Swipe to slice the flying fruits and rack up combos — but don't hit the bombs!",
    category: "action",
    emoji: "🍉",
    difficulty: "easy",
    isNew: true,
    controls: {
      desktop: "Click and drag to slice",
      mobile: "Swipe to slice",
    },
    themeColor: "#FF4081",
  },
  {
    slug: "candy-crush",
    title: "Candy Crush",
    description:
      "Swap and match colourful candies across 30 levels! Crush jelly, break ice, drop cherries and clear chocolate in this full Candy Crush clone.",
    category: "classic",
    emoji: "🍬",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "Click to select · Click adjacent candy to swap",
      mobile: "Tap to select · Tap or swipe to swap",
    },
    themeColor: "#FF3355",
  },
  {
    slug: "slither",
    title: "Slither",
    description:
      "Eat glowing orbs, grow longer and outlast 13 AI rivals across 5 escalating arenas — from Cosmic Nursery to The Abyss. Collect power-ups, boost to kill and watch stunning 3D snake graphics!",
    category: "action",
    emoji: "🐍",
    difficulty: "medium",
    isNew: true,
    controls: {
      desktop: "Mouse to steer · Space / Hold to boost",
      mobile: "Drag to steer · Tap BOOST button",
    },
    themeColor: "#FF9933",
  },
  {
    slug: "bounce-tales",
    title: "Bounce Tales",
    description:
      "The legendary Nokia classic reborn! Bounce your ball through 20 epic levels across 5 worlds — Green Hills, Crystal Caves, Volcano, Sky Kingdom and Dark Abyss. Collect gems, stomp enemies, use power-ups and reach the glowing portal!",
    category: "classic",
    emoji: "🔴",
    difficulty: "hard",
    isNew: true,
    controls: {
      desktop: "← → / A D to move · Space / ↑ / W to jump · P to pause",
      mobile: "◀ ▶ buttons to move · ⬆ to jump",
    },
    themeColor: "#FF4400",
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
