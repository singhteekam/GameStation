import type { Particle } from "@/types";

/** Spawn particles in all directions from (x, y) */
export function emitBurst(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  count: number = 12,
  speed: number = 3
): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const s = speed * (0.6 + Math.random() * 0.8);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * s,
      vy: Math.sin(angle) * s,
      r: 2 + Math.random() * 3,
      color,
      life: 1,
      maxLife: 1,
      gravity: 0.08,
    });
  }
}

/** Spawn a directional spray (e.g. upward explosion) */
export function emitSpray(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  count: number = 8,
  dirAngle: number = -Math.PI / 2, // default: upward
  spread: number = 0.8
): void {
  for (let i = 0; i < count; i++) {
    const angle = dirAngle + (Math.random() - 0.5) * spread;
    const speed = 2 + Math.random() * 4;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 1.5 + Math.random() * 2.5,
      color,
      life: 1,
      maxLife: 1,
      gravity: 0.1,
    });
  }
}

/** Advance particle physics and remove dead particles */
export function updateParticles(particles: Particle[]): Particle[] {
  const alive: Particle[] = [];
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity ?? 0;
    // Drag
    p.vx *= 0.97;
    p.life -= 0.025;
    if (p.life > 0) alive.push(p);
  }
  return alive;
}

/** Render all particles onto the canvas */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[]
): void {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.shadowBlur = 6;
    ctx.shadowColor = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
