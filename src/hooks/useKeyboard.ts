import { useEffect, useRef } from "react";

type KeyHandler = (key: string) => void;

/**
 * Listens to keydown events and calls the provided handler.
 * Attaches to `window` only while `active` is true.
 * Uses a ref internally so the handler never needs to be memoised by the caller.
 */
export function useKeyboard(handler: KeyHandler, active: boolean = true): void {
  const handlerRef = useRef<KeyHandler>(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      handlerRef.current(e.key);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);
}

/**
 * Returns a set of currently-held keys (for polling inside a game loop).
 */
export function useHeldKeys(): React.MutableRefObject<Set<string>> {
  const keys = useRef<Set<string>>(new Set());

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => keys.current.add(e.key);
    const onUp   = (e: KeyboardEvent) => keys.current.delete(e.key);
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup",   onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup",   onUp);
    };
  }, []);

  return keys;
}
