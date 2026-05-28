"use client";

import { useState, useEffect, useCallback, useRef } from "react";

interface UseFullscreenReturn {
  isFullscreen: boolean;
  toggleFullscreen: (element?: HTMLElement) => void;
  isIOSSafari: boolean;
}

function detectIOSSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua);
  const isChromeIOS = /CriOS/.test(ua);
  return isIOS && isWebKit && !isChromeIOS;
}

/**
 * Manages fullscreen for canvas games.
 * - Real requestFullscreen on Chrome/Firefox/Edge
 * - CSS position:fixed trick for iOS Safari (which doesn't support FS API)
 * - F key shortcut toggles fullscreen while game is mounted
 */
export function useFullscreen(
  containerRef?: React.RefObject<HTMLElement | null>
): UseFullscreenReturn {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isIOSSafari = detectIOSSafari();
  const cssClassApplied = useRef(false);

  // Sync state with native fullscreen events
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const applyIOSFullscreen = useCallback(
    (el: HTMLElement, enter: boolean) => {
      if (enter) {
        el.classList.add("ios-fullscreen");
        cssClassApplied.current = true;
        setIsFullscreen(true);
      } else {
        el.classList.remove("ios-fullscreen");
        cssClassApplied.current = false;
        setIsFullscreen(false);
      }
    },
    []
  );

  const toggleFullscreen = useCallback(
    (element?: HTMLElement) => {
      const target =
        element ?? containerRef?.current ?? document.documentElement;

      if (isIOSSafari) {
        applyIOSFullscreen(target, !cssClassApplied.current);
        return;
      }

      if (!document.fullscreenElement) {
        target.requestFullscreen?.().catch(() => {
          // Fallback to CSS if native FS rejected
          applyIOSFullscreen(target, true);
        });
      } else {
        document.exitFullscreen?.();
      }
    },
    [isIOSSafari, applyIOSFullscreen, containerRef]
  );

  // F key shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "f" || e.key === "F") toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFullscreen]);

  return { isFullscreen, toggleFullscreen, isIOSSafari };
}
