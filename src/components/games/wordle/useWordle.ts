"use client";

import { useState, useCallback } from "react";
import type { TileState, KeyboardState } from "@/types";
import { isValidWord } from "./wordList";
import { audioManager } from "@/lib/audioManager";

const WORD_LENGTH = 5;
const MAX_GUESSES = 6;

export type WordleTileData = { letter: string; state: TileState };
export type WordleRow = { tiles: WordleTileData[]; submitted: boolean; shaking: boolean };
export type WordleStatus = "playing" | "won" | "lost";

function evaluateGuess(guess: string, answer: string): TileState[] {
  const result: TileState[] = Array(WORD_LENGTH).fill("absent");
  const answerArr = answer.split("");
  const guessArr  = guess.split("");

  // First pass: correct positions
  const remaining: (string | null)[] = [...answerArr];
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guessArr[i] === answerArr[i]) {
      result[i]    = "correct";
      remaining[i] = null;
    }
  }

  // Second pass: present but wrong position
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === "correct") continue;
    const idx = remaining.indexOf(guessArr[i]);
    if (idx !== -1) {
      result[i]       = "present";
      remaining[idx]  = null;
    }
  }

  return result;
}

function emptyRows(): WordleRow[] {
  return Array.from({ length: MAX_GUESSES }, () => ({
    tiles:     Array.from({ length: WORD_LENGTH }, () => ({ letter: "", state: "empty" as TileState })),
    submitted: false,
    shaking:   false,
  }));
}

export function useWordle(answer: string) {
  const [rows, setRows]         = useState<WordleRow[]>(emptyRows);
  const [currentRow, setCurrent] = useState(0);
  const [currentCol, setCol]    = useState(0);
  const [status, setStatus]     = useState<WordleStatus>("playing");
  const [keyboard, setKeyboard] = useState<KeyboardState>({});
  const [message, setMessage]   = useState("");
  const [revealRow, setRevealRow] = useState<number | null>(null);

  const showMessage = (msg: string, ms = 1600) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), ms);
  };

  const addLetter = useCallback((letter: string) => {
    if (status !== "playing") return;
    if (currentCol >= WORD_LENGTH) return;
    setRows((prev) => {
      const next = prev.map((r) => ({ ...r, tiles: [...r.tiles] }));
      next[currentRow].tiles[currentCol] = { letter, state: "filled" };
      return next;
    });
    setCol((c) => c + 1);
  }, [status, currentRow, currentCol]);

  const deleteLetter = useCallback(() => {
    if (status !== "playing") return;
    if (currentCol === 0) return;
    setRows((prev) => {
      const next = prev.map((r) => ({ ...r, tiles: [...r.tiles] }));
      next[currentRow].tiles[currentCol - 1] = { letter: "", state: "empty" };
      return next;
    });
    setCol((c) => c - 1);
  }, [status, currentRow, currentCol]);

  const submitGuess = useCallback(() => {
    if (status !== "playing") return;
    if (currentCol < WORD_LENGTH) {
      showMessage("Not enough letters");
      setRows((prev) => {
        const next = prev.map((r, i) => i === currentRow ? { ...r, shaking: true } : r);
        setTimeout(() => setRows((p) => p.map((r, i) => i === currentRow ? { ...r, shaking: false } : r)), 400);
        return next;
      });
      return;
    }

    const guess = rows[currentRow].tiles.map((t) => t.letter).join("");
    if (!isValidWord(guess)) {
      showMessage("Not in word list");
      setRows((prev) => {
        const next = prev.map((r, i) => i === currentRow ? { ...r, shaking: true } : r);
        setTimeout(() => setRows((p) => p.map((r, i) => i === currentRow ? { ...r, shaking: false } : r)), 400);
        return next;
      });
      audioManager?.play("wordWrong");
      return;
    }

    const states = evaluateGuess(guess, answer);

    // Update keyboard colours (correct > present > absent precedence)
    const newKb = { ...keyboard };
    for (let i = 0; i < WORD_LENGTH; i++) {
      const ch    = guess[i];
      const prev  = newKb[ch];
      const next  = states[i];
      if (!prev || (prev !== "correct" && next === "correct") || (prev === "absent" && next === "present")) {
        newKb[ch] = next;
      }
    }
    setKeyboard(newKb);

    // Reveal animation timing
    setRevealRow(currentRow);
    setTimeout(() => setRevealRow(null), WORD_LENGTH * 350 + 100);

    setRows((prev) => {
      const next = prev.map((r, ri) =>
        ri === currentRow
          ? { ...r, submitted: true, tiles: r.tiles.map((t, ti) => ({ ...t, state: states[ti] })) }
          : r
      );
      return next;
    });

    const won = states.every((s) => s === "correct");
    const lost = !won && currentRow === MAX_GUESSES - 1;

    if (won) {
      setTimeout(() => {
        setStatus("won");
        audioManager?.play("wordCorrect");
      }, WORD_LENGTH * 350 + 200);
    } else if (lost) {
      setTimeout(() => {
        setStatus("lost");
        showMessage(`Answer: ${answer}`, 4000);
        audioManager?.play("gameOver");
      }, WORD_LENGTH * 350 + 200);
    }

    setCurrent((r) => r + 1);
    setCol(0);
  }, [status, currentRow, currentCol, rows, answer, keyboard]);

  const resetGame = useCallback((newAnswer: string) => {
    setRows(emptyRows());
    setCurrent(0);
    setCol(0);
    setStatus("playing");
    setKeyboard({});
    setMessage("");
    setRevealRow(null);
    // newAnswer is used externally — this just resets state
    void newAnswer;
  }, []);

  return {
    rows, currentRow, currentCol, status,
    keyboard, message, revealRow,
    addLetter, deleteLetter, submitGuess, resetGame,
  };
}
