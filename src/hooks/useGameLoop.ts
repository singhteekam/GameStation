import { useRef, useEffect, useCallback } from "react";

type LoopCallback = (deltaTime: number) => void;

/**
 * Drives a requestAnimationFrame loop and calls `callback` each frame.
 * Passes deltaTime (ms since last frame) so game speed stays constant.
 */
export function useGameLoop(
  callback: LoopCallback,
  running: boolean
): void {
  const rafRef     = useRef<number | null>(null);
  const lastTime   = useRef<number>(0);
  const callbackRef = useRef<LoopCallback>(callback);

  // Always keep the ref in sync without restarting the loop
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const loop = useCallback((timestamp: number) => {
    const delta = timestamp - lastTime.current;
    lastTime.current = timestamp;
    callbackRef.current(Math.min(delta, 50)); // clamp delta to avoid spiral-of-death
    rafRef.current = requestAnimationFrame(loop);
  }, []);

  useEffect(() => {
    if (!running) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastTime.current = performance.now();
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [running, loop]);
}
