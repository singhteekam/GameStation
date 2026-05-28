"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type { TambolaTicket, TambolaWin, TambolaWinType } from "@/types";
import { audioManager } from "@/lib/audioManager";

// ─── Ticket generation ────────────────────────────────────────────────────────
// Tambola ticket: 3 rows × 9 columns, 5 numbers per row (4 blanks), 1-2 per column
// Ranges: col 0 = 1-9, col 1-7 = 10-79 (10 each), col 8 = 80-90

function generateTicket(): TambolaTicket {
  const cols: number[][] = [];
  for (let c = 0; c < 9; c++) {
    const lo = c === 0 ? 1 : c === 8 ? 80 : c * 10;
    const hi = c === 0 ? 9 : c === 8 ? 90 : c * 10 + 9;
    const pool: number[] = [];
    for (let n = lo; n <= hi; n++) pool.push(n);
    // Shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    cols.push(pool.slice(0, Math.floor(Math.random() * 2) + 1)); // 1 or 2 per column
  }

  // Build rows: each row gets exactly 5 numbers across 9 columns
  const rows: (number | null)[][] = [
    Array(9).fill(null),
    Array(9).fill(null),
    Array(9).fill(null),
  ];

  for (let c = 0; c < 9; c++) {
    const nums = cols[c];
    // Sort so smaller goes to earlier rows
    nums.sort((a, b) => a - b);
    for (let i = 0; i < nums.length; i++) {
      rows[Math.min(i, 2)][c] = nums[i];
    }
  }

  // Ensure each row has exactly 5 numbers: add from cols with 0 numbers in that row
  for (let r = 0; r < 3; r++) {
    const filled   = rows[r].filter((n) => n !== null).length;
    const missing  = 5 - filled;
    if (missing > 0) {
      // Find cols where this row is null but another row could spare a number
      const emptyCols = rows[r]
        .map((v, ci) => (v === null ? ci : -1))
        .filter((ci) => ci !== -1);
      // Shuffle and pick `missing` cols, fill with a number from that col's range
      for (let i = emptyCols.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [emptyCols[i], emptyCols[j]] = [emptyCols[j], emptyCols[i]];
      }
      for (let k = 0; k < Math.min(missing, emptyCols.length); k++) {
        const c  = emptyCols[k];
        const lo = c === 0 ? 1 : c === 8 ? 80 : c * 10;
        const hi = c === 0 ? 9 : c === 8 ? 90 : c * 10 + 9;
        // Pick unused number
        const used = new Set(rows.flat().filter(Boolean) as number[]);
        for (let n = lo; n <= hi; n++) {
          if (!used.has(n)) {
            rows[r][c] = n;
            break;
          }
        }
      }
    }
    // If too many, null the extras (rare edge case)
    const over = rows[r].filter((n) => n !== null).length - 5;
    if (over > 0) {
      let removed = 0;
      for (let c = 8; c >= 0 && removed < over; c--) {
        if (rows[r][c] !== null) {
          rows[r][c] = null;
          removed++;
        }
      }
    }
  }

  return { rows, markedNumbers: new Set() };
}

// ─── Win condition checks ─────────────────────────────────────────────────────

function checkWins(ticket: TambolaTicket, called: Set<number>): TambolaWin[] {
  const wins: TambolaWin[] = [
    { type: "earlyFive",   label: "Early Five",   achieved: false },
    { type: "topLine",     label: "Top Line",     achieved: false },
    { type: "middleLine",  label: "Middle Line",  achieved: false },
    { type: "bottomLine",  label: "Bottom Line",  achieved: false },
    { type: "fullHouse",   label: "Full House",   achieved: false },
  ];

  const allNums = ticket.rows.flat().filter(Boolean) as number[];
  const marked  = allNums.filter((n) => called.has(n));

  wins[0].achieved = marked.length >= 5;

  for (let r = 0; r < 3; r++) {
    const rowNums = ticket.rows[r].filter(Boolean) as number[];
    const rowDone = rowNums.every((n) => called.has(n));
    if (r === 0) wins[1].achieved = rowDone;
    if (r === 1) wins[2].achieved = rowDone;
    if (r === 2) wins[3].achieved = rowDone;
  }

  wins[4].achieved = allNums.every((n) => called.has(n));
  return wins;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useTambola(ticketCount: 1 | 2 | 4 = 1) {
  const [tickets, setTickets] = useState<TambolaTicket[]>([]);
  const [calledNumbers, setCalledNumbers] = useState<number[]>([]);
  const [latestNumber, setLatestNumber]   = useState<number | null>(null);
  const [wins, setWins]                   = useState<TambolaWin[][]>([]);
  const [newWins, setNewWins]             = useState<TambolaWinType[]>([]);
  const [running, setRunning]             = useState(false);
  const [gameOver, setGameOver]           = useState(false);

  const callerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const remaining = useRef<number[]>([]);

  const startGame = useCallback(() => {
    const t = Array.from({ length: ticketCount }, generateTicket);
    setTickets(t);
    setWins(t.map(() => []));
    setCalledNumbers([]);
    setLatestNumber(null);
    setNewWins([]);
    setGameOver(false);

    // Build shuffled pool 1-90
    const pool = Array.from({ length: 90 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    remaining.current = pool;
    setRunning(true);
  }, [ticketCount]);

  // Auto-caller
  useEffect(() => {
    if (!running) return;
    if (callerRef.current) clearInterval(callerRef.current);

    callerRef.current = setInterval(() => {
      if (remaining.current.length === 0) {
        setRunning(false);
        setGameOver(true);
        return;
      }

      const num = remaining.current.shift()!;
      audioManager?.play("tambola");

      setLatestNumber(num);
      setCalledNumbers((prev) => {
        const next = [...prev, num];
        const calledSet = new Set(next);

        setTickets((prevTickets) => {
          const updatedWins: TambolaWin[][] = [];
          const freshNewWins: TambolaWinType[] = [];

          prevTickets.forEach((ticket, ti) => {
            const w = checkWins(ticket, calledSet);
            updatedWins.push(w);
            setWins((pw) => {
              const prev = pw[ti] ?? [];
              w.forEach((win) => {
                if (win.achieved && !prev.some((p) => p.type === win.type && p.achieved)) {
                  freshNewWins.push(win.type);
                }
              });
              return pw;
            });
          });

          setWins(updatedWins);
          if (freshNewWins.length > 0) {
            setNewWins(freshNewWins);
            setTimeout(() => setNewWins([]), 3000);
            audioManager?.play("levelComplete");
          }

          return prevTickets;
        });

        return next;
      });
    }, 2000);

    return () => {
      if (callerRef.current) clearInterval(callerRef.current);
    };
  }, [running]);

  const markNumber = useCallback((ticketIdx: number, num: number) => {
    setTickets((prev) =>
      prev.map((t, ti) =>
        ti === ticketIdx
          ? { ...t, markedNumbers: new Set([...t.markedNumbers, num]) }
          : t
      )
    );
  }, []);

  const stopGame = useCallback(() => {
    if (callerRef.current) clearInterval(callerRef.current);
    setRunning(false);
  }, []);

  const togglePause = useCallback(() => {
    setRunning((r) => {
      if (r && callerRef.current) clearInterval(callerRef.current);
      return !r;
    });
  }, []);

  return {
    tickets, calledNumbers, latestNumber, wins, newWins,
    running, gameOver, startGame, markNumber, stopGame, togglePause,
  };
}
