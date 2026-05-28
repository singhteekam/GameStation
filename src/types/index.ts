// ─── Core game types ─────────────────────────────────────────────────────────

export type GameCategory = "classic" | "indian" | "trivia" | "action";

export type GameDifficulty = "easy" | "medium" | "hard";

export type GameState =
  | "menu"
  | "playing"
  | "paused"
  | "levelComplete"
  | "gameOver"
  | "victory";

export interface GameConfig {
  slug: string;
  title: string;
  titleHindi?: string;
  description: string;
  category: GameCategory;
  emoji: string;
  difficulty: GameDifficulty;
  isNew?: boolean;
  isFeatured?: boolean;
  controls: {
    desktop: string;
    mobile: string;
  };
  themeColor: string;
}

// ─── Score / Leaderboard ─────────────────────────────────────────────────────

/**
 * A single completed-game record.
 * Shape is intentionally DB-friendly:
 *   - `id`  maps to a future primary key (UUID)
 *   - fields mirror what you'd POST to /api/scores when auth arrives
 */
export interface ScoreRecord {
  id: string;            // crypto.randomUUID() locally; DB PK when synced
  gameSlug: string;
  score: number;
  playedAt: string;      // ISO 8601
  durationSecs?: number; // optional session length
  extra?: Record<string, unknown>; // game-specific: difficulty, level, guesses, etc.
}

/** Aggregated per-game stats — mirrors a future /api/scores/:slug response shape. */
export interface GameStats {
  gameSlug: string;
  bestScore: number;
  gamesPlayed: number;
  lastPlayed: string;       // ISO 8601
  recentGames: ScoreRecord[]; // last 10, newest first
}

/** @deprecated use ScoreRecord — kept for hook backward-compatibility */
export interface LocalScore {
  bestScore: number;
  gamesPlayed: number;
  lastPlayed: string;
  history: ScoreEntry[];
}

/** @deprecated use ScoreRecord */
export interface ScoreEntry {
  score: number;
  date: string;
  level?: number;
}

export interface LeaderboardEntry {
  username: string;
  score: number;
  timestamp: number;
  rank?: number;
}

// ─── Particle system ─────────────────────────────────────────────────────────

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
  gravity?: number;
}

// ─── Bounce Ball game ─────────────────────────────────────────────────────────

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  launched: boolean;
}

export interface PaddleState {
  x: number;
  targetX: number;
  width: number;
}

export interface Brick {
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  color: string;
  alive: boolean;
  shakeOffset: number;
  shakeFrames: number;
}

export interface BallTrailPoint {
  x: number;
  y: number;
}

export interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

// ─── Snake game ───────────────────────────────────────────────────────────────

export type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";

export interface SnakeSegment {
  x: number;
  y: number;
}

export interface FoodItem {
  x: number;
  y: number;
  pulse: number;
}

// ─── Minesweeper ──────────────────────────────────────────────────────────────

export type MinesweeperDifficulty = "easy" | "medium" | "hard";

export interface MineCell {
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  adjacentMines: number;
  isNew?: boolean;
}

export interface MinesweeperConfig {
  rows: number;
  cols: number;
  mines: number;
}

// ─── Wordle ───────────────────────────────────────────────────────────────────

export type TileState = "empty" | "filled" | "correct" | "present" | "absent";
export type WordleMode = "daily" | "random";

export interface WordleTile {
  letter: string;
  state: TileState;
}

export interface WordleRow {
  tiles: WordleTile[];
  submitted: boolean;
}

export type KeyboardState = Record<string, TileState | "unused">;

// ─── Tambola ──────────────────────────────────────────────────────────────────

export interface TambolaTicket {
  rows: (number | null)[][];
  markedNumbers: Set<number>;
}

export type TambolaWinType =
  | "earlyFive"
  | "topLine"
  | "middleLine"
  | "bottomLine"
  | "fullHouse";

export interface TambolaWin {
  type: TambolaWinType;
  label: string;
  achieved: boolean;
}

// ─── Cricket Quiz ─────────────────────────────────────────────────────────────

export type QuizCategory =
  | "IPL"
  | "TestCricket"
  | "WorldCup"
  | "PlayerStats"
  | "Records";

export interface QuizQuestion {
  id: number;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  category: QuizCategory;
  difficulty: GameDifficulty;
}

export interface QuizState {
  currentIndex: number;
  score: number;
  streak: number;
  timeLeft: number;
  answered: boolean;
  selectedIndex: number | null;
  results: QuizResult[];
}

export interface QuizResult {
  questionId: number;
  selectedIndex: number | null;
  correct: boolean;
  timeUsed: number;
  pointsEarned: number;
}

// ─── Bounce Ball levels ───────────────────────────────────────────────────────

export interface Level {
  id: number;
  name: string;
  ballSpeed: number;
  paddleWidth: number;
  rows: number;
  hpPerRow: number[];
  bgGradient: [string, string];
  ballColor: string;
  rowColors: string[];
}

// ─── Zustand store ────────────────────────────────────────────────────────────

export interface GameStore {
  activeGame: string | null;
  setActiveGame: (slug: string | null) => void;
  isMuted: boolean;
  toggleMute: () => void;
  isDarkMode: boolean;
  isFestiveMode: boolean;
  toggleFestiveMode: () => void;
  displayName: string;
  setDisplayName: (name: string) => void;
  activeCategory: "all" | GameCategory;
  setCategory: (cat: "all" | GameCategory) => void;
  touchMode: boolean;
  setTouchMode: (enabled: boolean) => void;
}

// ─── Misc UI ──────────────────────────────────────────────────────────────────

export interface FloatingScoreItem {
  id: number;
  x: number;
  y: number;
  value: number;
}

export interface TouchControlConfig {
  enabled: boolean;
  layout: "dpad" | "swipe" | "tap";
}
