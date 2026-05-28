"use client";

import React, { useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";

const EMOJIS = ["🎯", "🏏", "🐍", "🎴", "🎲", "💣", "🔤"];

/** Floating emoji badge */
function FloatingEmoji({ emoji, style, animClass }: { emoji: string; style: React.CSSProperties; animClass: string }) {
  return (
    <span
      className={`absolute select-none pointer-events-none text-3xl sm:text-4xl opacity-20 ${animClass}`}
      style={style}
    >
      {emoji}
    </span>
  );
}

/** Animated canvas particle background */
function ParticleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf: number;

    interface Dot {
      x: number; y: number;
      vx: number; vy: number;
      r: number; alpha: number;
    }

    const resize = () => {
      canvas.width  = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const dots: Dot[] = Array.from({ length: 60 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      r: Math.random() * 1.5 + 0.5,
      alpha: Math.random() * 0.4 + 0.1,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const d of dots) {
        d.x += d.vx;
        d.y += d.vy;
        if (d.x < 0) d.x = canvas.width;
        if (d.x > canvas.width) d.x = 0;
        if (d.y < 0) d.y = canvas.height;
        if (d.y > canvas.height) d.y = 0;

        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,153,51,${d.alpha})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full"
      style={{ opacity: 0.6 }}
    />
  );
}

export default function HeroSection() {
  const router = useRouter();

  return (
    <section
      className="relative overflow-hidden flex flex-col items-center justify-center text-center"
      style={{
        minHeight: "clamp(380px, 50vh, 560px)",
        background: "linear-gradient(160deg, #0A0A1A 0%, #0f0c29 50%, #0A0A1A 100%)",
      }}
    >
      {/* Particle background */}
      <ParticleCanvas />

      {/* Radial glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 50%, rgba(255,153,51,0.06) 0%, transparent 70%)",
        }}
      />

      {/* Floating emojis */}
      <FloatingEmoji emoji="🎯" style={{ top: "12%", left: "8%" }}  animClass="float-1" />
      <FloatingEmoji emoji="🏏" style={{ top: "20%", right: "10%" }} animClass="float-2" />
      <FloatingEmoji emoji="🐍" style={{ bottom: "22%", left: "12%" }} animClass="float-3" />
      <FloatingEmoji emoji="🎴" style={{ bottom: "18%", right: "8%" }} animClass="float-1" />
      <FloatingEmoji emoji="🎲" style={{ top: "55%", left: "5%" }}   animClass="float-2" />
      <FloatingEmoji emoji="💣" style={{ top: "38%", right: "5%" }}  animClass="float-3" />

      {/* Content */}
      <div className="relative z-10 px-4 max-w-2xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        >
          <h1
            className="font-heading gradient-text-india font-semibold leading-none mb-3"
            style={{ fontSize: "clamp(2.8rem, 9vw, 5rem)" }}
          >
            GameStation TS
          </h1>
          <p className="text-white/50 mb-8 text-base sm:text-lg max-w-md mx-auto">
            India&apos;s favourite free games — all in one place
          </p>
        </motion.div>

        <motion.div
          className="flex flex-col sm:flex-row items-center justify-center gap-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5 }}
        >
          <button
            onClick={() => {
              const grid = document.getElementById("game-grid");
              grid?.scrollIntoView({ behavior: "smooth" });
            }}
            className="game-btn game-btn-primary px-8 py-3 text-base"
          >
            🎮 Play Now
          </button>
          <button
            onClick={() => router.push("/games/bounce-ball")}
            className="game-btn game-btn-outline px-8 py-3 text-base"
          >
            🏆 Featured Game
          </button>
        </motion.div>

        {/* Badge row */}
        <motion.div
          className="mt-8 flex items-center justify-center gap-4 flex-wrap"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
        >
          {[
            { label: "6 Games", icon: "🎮" },
            { label: "Free to Play", icon: "✨" },
            { label: "No Download", icon: "📱" },
            { label: "Made in India", icon: "🇮🇳" },
          ].map(({ label, icon }) => (
            <span
              key={label}
              className="flex items-center gap-1.5 text-xs text-white/50 px-3 py-1 rounded-full"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}
            >
              {icon} {label}
            </span>
          ))}
        </motion.div>
      </div>

      {/* Bottom fade */}
      <div
        className="absolute bottom-0 left-0 right-0 h-16 pointer-events-none"
        style={{ background: "linear-gradient(to bottom, transparent, #0A0A1A)" }}
      />
    </section>
  );
}
