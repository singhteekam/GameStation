"use client";

// AudioManager using Web Audio API to generate programmatic sounds.
// No external sound files needed — every sound is synthesized.

type SoundName =
  | "brickHit"
  | "brickBreak"
  | "paddleHit"
  | "wallHit"
  | "lifeLost"
  | "levelComplete"
  | "gameOver"
  | "buttonClick"
  | "tambola"
  | "cricketCheer"
  | "foodEat"
  | "mineExplode"
  | "wordCorrect"
  | "wordWrong";

class AudioManager {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext)();
    }
    // Resume if suspended (browser autoplay policy)
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(name: SoundName): void {
    if (this.muted) return;
    try {
      switch (name) {
        case "brickHit":      return this.tone(440, 0.05, "square", 0.15);
        case "brickBreak":    return this.crack();
        case "paddleHit":     return this.tone(330, 0.04, "sine", 0.2);
        case "wallHit":       return this.tone(280, 0.03, "sine", 0.1);
        case "lifeLost":      return this.sad();
        case "levelComplete": return this.fanfare();
        case "gameOver":      return this.fail();
        case "buttonClick":   return this.tone(600, 0.05, "sine", 0.08);
        case "tambola":       return this.tambola();
        case "cricketCheer":  return this.cheer();
        case "foodEat":       return this.tone(520, 0.04, "triangle", 0.15);
        case "mineExplode":   return this.explosion();
        case "wordCorrect":   return this.wordCorrectSound();
        case "wordWrong":     return this.tone(200, 0.05, "sawtooth", 0.2);
      }
    } catch {
      // Silently fail on AudioContext errors
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number = 0.3
  ): void {
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  }

  private crack(): void {
    const ctx = this.getCtx();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.15, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  private explosion(): void {
    const ctx = this.getCtx();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5, ctx.currentTime);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  private sad(): void {
    const ctx = this.getCtx();
    const notes = [440, 349, 294, 220];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.15);
      gain.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + i * 0.15 + 0.14
      );
      osc.start(ctx.currentTime + i * 0.15);
      osc.stop(ctx.currentTime + i * 0.15 + 0.15);
    });
  }

  private fanfare(): void {
    const ctx = this.getCtx();
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.12);
      gain.gain.setValueAtTime(0.2, ctx.currentTime + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + i * 0.12 + 0.25
      );
      osc.start(ctx.currentTime + i * 0.12);
      osc.stop(ctx.currentTime + i * 0.12 + 0.25);
    });
  }

  private fail(): void {
    const ctx = this.getCtx();
    const notes = [392, 349, 294];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.2);
      gain.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.2);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + i * 0.2 + 0.18
      );
      osc.start(ctx.currentTime + i * 0.2);
      osc.stop(ctx.currentTime + i * 0.2 + 0.2);
    });
  }

  private tambola(): void {
    const ctx = this.getCtx();
    this.tone(880, 0.1, "sine", 0.2);
    setTimeout(() => this.tone(1100, 0.08, "sine", 0.15), 100);
  }

  private cheer(): void {
    const ctx = this.getCtx();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const envelope = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * envelope * 0.3;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2000;
    src.connect(filter);
    filter.connect(ctx.destination);
    src.start();
  }

  private wordCorrectSound(): void {
    this.tone(523, 0.08, "sine", 0.2);
    setTimeout(() => this.tone(659, 0.08, "sine", 0.2), 80);
    setTimeout(() => this.tone(784, 0.1, "sine", 0.2), 160);
  }
}

// Singleton
export const audioManager = typeof window !== "undefined"
  ? new AudioManager()
  : null;

export type { SoundName };
