"use client";

import { useRef, useCallback } from "react";
import type { Direction, SnakeSegment, FoodItem, Particle, GameState } from "@/types";
import { emitBurst, updateParticles } from "@/lib/particleSystem";
import { audioManager } from "@/lib/audioManager";

export const GRID_COLS = 20;
export const GRID_ROWS = 20;
export const CELL_SIZE = 24; // px per cell

const INITIAL_SPEED  = 8;   // frames between moves
const SPEED_INCREASE = 1;   // decrease frames every 5 foods (min 3)
const MIN_SPEED      = 3;

function randomCell(snake: SnakeSegment[]): { x: number; y: number } {
  const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
  let x: number, y: number;
  do {
    x = Math.floor(Math.random() * GRID_COLS);
    y = Math.floor(Math.random() * GRID_ROWS);
  } while (occupied.has(`${x},${y}`));
  return { x, y };
}

export interface SnakeRefs {
  gameState:   React.MutableRefObject<GameState>;
  snake:       React.MutableRefObject<SnakeSegment[]>;
  direction:   React.MutableRefObject<Direction>;
  nextDir:     React.MutableRefObject<Direction>;
  food:        React.MutableRefObject<FoodItem>;
  score:       React.MutableRefObject<number>;
  frameCount:  React.MutableRefObject<number>;
  moveEvery:   React.MutableRefObject<number>;
  particles:   React.MutableRefObject<Particle[]>;
  foodsEaten:  React.MutableRefObject<number>;
}

export interface SnakeActions {
  startGame: () => void;
  setDirection: (dir: Direction) => void;
  tick: () => { stateChanged: GameState | null; ate: boolean };
  resetGame: () => void;
}

export function useSnake(): { refs: SnakeRefs; actions: SnakeActions } {
  const gameState  = useRef<GameState>("menu");
  const snake      = useRef<SnakeSegment[]>([{ x: 10, y: 10 }]);
  const direction  = useRef<Direction>("RIGHT");
  const nextDir    = useRef<Direction>("RIGHT");
  const food       = useRef<FoodItem>({ x: 15, y: 10, pulse: 0 });
  const score      = useRef<number>(0);
  const frameCount = useRef<number>(0);
  const moveEvery  = useRef<number>(INITIAL_SPEED);
  const particles  = useRef<Particle[]>([]);
  const foodsEaten = useRef<number>(0);

  const startGame = useCallback(() => {
    const initSnake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
    snake.current      = initSnake;
    direction.current  = "RIGHT";
    nextDir.current    = "RIGHT";
    food.current       = { ...randomCell(initSnake), pulse: 0 };
    score.current      = 0;
    frameCount.current = 0;
    moveEvery.current  = INITIAL_SPEED;
    particles.current  = [];
    foodsEaten.current = 0;
    gameState.current  = "playing";
  }, []);

  const setDirection = useCallback((dir: Direction) => {
    const cur = direction.current;
    // Prevent reversing into itself
    if (dir === "UP"    && cur === "DOWN")  return;
    if (dir === "DOWN"  && cur === "UP")    return;
    if (dir === "LEFT"  && cur === "RIGHT") return;
    if (dir === "RIGHT" && cur === "LEFT")  return;
    nextDir.current = dir;
  }, []);

  const tick = useCallback((): { stateChanged: GameState | null; ate: boolean } => {
    if (gameState.current !== "playing") return { stateChanged: null, ate: false };

    frameCount.current++;
    food.current.pulse += 0.08;

    // Update particles
    particles.current = updateParticles(particles.current);

    // Only move every N frames
    if (frameCount.current % moveEvery.current !== 0) {
      return { stateChanged: null, ate: false };
    }

    // Apply queued direction
    direction.current = nextDir.current;
    const { x, y } = snake.current[0];
    const dir = direction.current;

    const newHead: SnakeSegment = {
      x: dir === "LEFT"  ? x - 1 : dir === "RIGHT" ? x + 1 : x,
      y: dir === "UP"    ? y - 1 : dir === "DOWN"  ? y + 1 : y,
    };

    // Wall collision
    if (newHead.x < 0 || newHead.x >= GRID_COLS || newHead.y < 0 || newHead.y >= GRID_ROWS) {
      audioManager?.play("lifeLost");
      gameState.current = "gameOver";
      return { stateChanged: "gameOver", ate: false };
    }

    // Self collision
    if (snake.current.some((s) => s.x === newHead.x && s.y === newHead.y)) {
      audioManager?.play("lifeLost");
      gameState.current = "gameOver";
      return { stateChanged: "gameOver", ate: false };
    }

    // Check food
    const ate = newHead.x === food.current.x && newHead.y === food.current.y;

    const newSnake = [newHead, ...snake.current];
    if (!ate) {
      newSnake.pop(); // Remove tail if no food eaten
    } else {
      foodsEaten.current++;
      score.current += moveEvery.current <= MIN_SPEED ? 20 : 10; // Speed bonus
      audioManager?.play("foodEat");

      // Particle burst at food position
      emitBurst(
        particles.current,
        food.current.x * CELL_SIZE + CELL_SIZE / 2,
        food.current.y * CELL_SIZE + CELL_SIZE / 2,
        "#FF1744",
        10,
        2.5
      );

      // Speed up every 5 foods
      if (foodsEaten.current % 5 === 0 && moveEvery.current > MIN_SPEED) {
        moveEvery.current = Math.max(MIN_SPEED, moveEvery.current - SPEED_INCREASE);
      }

      food.current = { ...randomCell(newSnake), pulse: 0 };
    }

    snake.current = newSnake;
    return { stateChanged: null, ate };
  }, []);

  const resetGame = useCallback(() => {
    gameState.current = "menu";
    score.current     = 0;
    particles.current = [];
  }, []);

  return {
    refs: { gameState, snake, direction, nextDir, food, score, frameCount, moveEvery, particles, foodsEaten },
    actions: { startGame, setDirection, tick, resetGame },
  };
}
