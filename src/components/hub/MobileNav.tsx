"use client";

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useGameStore } from "@/store/gameStore";
import { audioManager } from "@/lib/audioManager";

const NAV_ITEMS = [
  { label: "Home",     icon: "🏠", path: "/" },
  { label: "Games",    icon: "🎮", path: "/#game-grid" },
  { label: "Settings", icon: "⚙️", path: "/?settings=1" },
];

export default function MobileNav() {
  const pathname = usePathname();
  const router   = useRouter();

  // Only show on hub — not inside a game
  if (pathname.startsWith("/games/")) return null;

  const handleNav = (path: string) => {
    audioManager?.play("buttonClick");
    if (path.startsWith("/#")) {
      const id = path.slice(2);
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: "smooth" });
    } else {
      router.push(path);
    }
  };

  return (
    <nav
      className="bottom-nav sm:hidden fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around"
      style={{
        height: 60,
        background: "rgba(10,10,26,0.95)",
        backdropFilter: "blur(12px)",
        borderTop: "1px solid rgba(255,255,255,0.08)",
      }}
    >
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.path || (pathname === "/" && item.path === "/");
        return (
          <button
            key={item.label}
            onClick={() => handleNav(item.path)}
            className="flex flex-col items-center justify-center gap-0.5 flex-1 py-1 transition-colors"
            style={{ color: active ? "#FF9933" : "rgba(255,255,255,0.45)" }}
          >
            <span className="text-xl leading-none">{item.icon}</span>
            <span className="text-[10px] font-heading font-semibold">{item.label}</span>
            {active && (
              <motion.div
                layoutId="nav-dot"
                className="w-1 h-1 rounded-full"
                style={{ background: "#FF9933" }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
