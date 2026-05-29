"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import GameWrapper from "@/components/game-ui/GameWrapper";

const ASSET_ROOT = "/bounce_tales/data";
const CW = 960;
const CH = 668;
const WORLD_W = 3904;
const WORLD_H = 704;
const PLAYER_W = 42;
const PLAYER_H = 42;
const TOTAL_EGGS = 30;

type Phase = "loading" | "ready" | "playing" | "complete" | "error";

type InputKey = "left" | "right" | "jump";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Player extends Rect {
  vx: number;
  vy: number;
  grounded: boolean;
  facing: 1 | -1;
}

interface EggEntity extends Rect {
  id: number;
  color: "normal" | "blue";
  collected: boolean;
}

interface BarrierEntity extends Rect {
  openOffset: number;
  activated: boolean;
}

interface SwitchEntity extends Rect {
  activated: boolean;
}

interface MachineEntity extends Rect {
  broken: boolean;
  frame: number;
}

interface TopoEntity extends Rect {
  active: boolean;
  baseY: number;
  time: number;
}

interface TopoGroundEntity extends Rect {
  active: boolean;
  frame: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface LevelData {
  collisions: Rect[];
  playerStart: Rect;
  eggs: EggEntity[];
  barrier: BarrierEntity | null;
  switcher: SwitchEntity | null;
  machine: MachineEntity | null;
  topo: TopoEntity | null;
  topoGround: TopoGroundEntity | null;
  end: Rect | null;
}

interface RuntimeState {
  player: Player;
  collisions: Rect[];
  eggs: EggEntity[];
  barrier: BarrierEntity | null;
  switcher: SwitchEntity | null;
  machine: MachineEntity | null;
  topo: TopoEntity | null;
  topoGround: TopoGroundEntity | null;
  end: Rect | null;
  cameraX: number;
  cameraY: number;
  score: number;
  lives: number;
  time: number;
  particles: Particle[];
}

interface AtlasFrame {
  filename: string;
  frame: {
    x: number;
    y: number;
    w: number;
    h: number;
  };
  rotated: boolean;
}

interface TextureAtlas {
  frames: AtlasFrame[];
}

interface Resources {
  images: {
    background: HTMLImageElement;
    map: HTMLImageElement;
    skyTrees: HTMLImageElement;
    texture: HTMLImageElement;
    barrier: HTMLImageElement;
    switchOff: HTMLImageElement;
    switchOn: HTMLImageElement;
    machine1: HTMLImageElement;
    machine2: HTMLImageElement;
    machine3: HTMLImageElement;
    machineBroken: HTMLImageElement;
    topoGround1: HTMLImageElement;
    topoGround2: HTMLImageElement;
    topoGround3: HTMLImageElement;
  };
  atlas: Map<string, AtlasFrame>;
  level: LevelData;
}

interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpQueued: boolean;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function overlaps(a: Rect, b: Rect) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function parseNumber(value: string | null, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getDirectObjects(group: Element | null) {
  if (!group) return [];
  return Array.from(group.children).filter((child) => child.tagName === "object");
}

function getProperties(object: Element) {
  const props = new Map<string, string>();
  const properties = Array.from(object.getElementsByTagName("property"));
  for (const prop of properties) {
    const name = prop.getAttribute("name");
    if (name) props.set(name, prop.getAttribute("value") ?? "");
  }
  return props;
}

function objectToRect(object: Element, offsetX = 0, offsetY = 0): Rect {
  const x = parseNumber(object.getAttribute("x")) + offsetX;
  const y = parseNumber(object.getAttribute("y")) + offsetY;
  const w = parseNumber(object.getAttribute("width"));
  const h = parseNumber(object.getAttribute("height"));
  const polygon = object.getElementsByTagName("polygon")[0];

  if (!polygon) {
    return { x, y, w, h };
  }

  const points = (polygon.getAttribute("points") ?? "")
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(",").map(Number))
    .filter(([px, py]) => Number.isFinite(px) && Number.isFinite(py));

  if (points.length === 0) {
    return { x, y, w, h };
  }

  const xs = points.map(([px]) => px);
  const ys = points.map(([, py]) => py);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  return {
    x: x + minX,
    y: y + minY,
    w: Math.max(1, maxX - minX),
    h: Math.max(1, maxY - minY),
  };
}

function findObjectGroup(doc: Document, name: string) {
  return Array.from(doc.getElementsByTagName("objectgroup")).find(
    (group) => group.getAttribute("name") === name
  );
}

function parseLevel(tmx: string): LevelData {
  const doc = new DOMParser().parseFromString(tmx, "application/xml");
  const collisionGroup = findObjectGroup(doc, "collision");
  const collisionOffsetX = parseNumber(collisionGroup?.getAttribute("offsetx") ?? null);
  const collisionOffsetY = parseNumber(collisionGroup?.getAttribute("offsety") ?? null);
  const collisions = getDirectObjects(collisionGroup ?? null)
    .map((object) => objectToRect(object, collisionOffsetX, collisionOffsetY))
    .filter((rect) => rect.w > 0 && rect.h > 0);

  const mainPlayerGroup = findObjectGroup(doc, "mainPlayer");
  const playerObject = getDirectObjects(mainPlayerGroup ?? null)[0];
  const playerStart = playerObject
    ? objectToRect(playerObject)
    : { x: 382, y: 43, w: PLAYER_W, h: PLAYER_H };

  const level: LevelData = {
    collisions,
    playerStart,
    eggs: [],
    barrier: null,
    switcher: null,
    machine: null,
    topo: null,
    topoGround: null,
    end: null,
  };

  for (const group of Array.from(doc.getElementsByTagName("objectgroup"))) {
    for (const object of getDirectObjects(group)) {
      const name = object.getAttribute("name");
      const id = parseNumber(object.getAttribute("id"));
      const rect = objectToRect(object);
      const props = getProperties(object);

      if (name === "EggEntity") {
        level.eggs.push({
          ...rect,
          id,
          color: props.get("color") === "blue" ? "blue" : "normal",
          collected: false,
        });
      }

      if (name === "BarrierEntity") {
        level.barrier = { ...rect, openOffset: 0, activated: false };
      }

      if (name === "switchEntity") {
        level.switcher = { ...rect, activated: false };
      }

      if (name === "machineEntity") {
        level.machine = { ...rect, broken: false, frame: 0 };
      }

      if (name === "topoEntity") {
        level.topo = { ...rect, active: true, baseY: rect.y, time: 0 };
      }

      if (name === "topoGroundEntity") {
        level.topoGround = { ...rect, active: true, frame: 0 };
      }

      if (name === "EndGameEntity") {
        level.end = rect;
      }
    }
  }

  return level;
}

function cloneLevel(level: LevelData): RuntimeState {
  return {
    player: {
      x: level.playerStart.x,
      y: level.playerStart.y,
      w: PLAYER_W,
      h: PLAYER_H,
      vx: 0,
      vy: 0,
      grounded: false,
      facing: 1,
    },
    collisions: level.collisions.map((rect) => ({ ...rect })),
    eggs: level.eggs.map((egg) => ({ ...egg })),
    barrier: level.barrier ? { ...level.barrier } : null,
    switcher: level.switcher ? { ...level.switcher } : null,
    machine: level.machine ? { ...level.machine } : null,
    topo: level.topo ? { ...level.topo } : null,
    topoGround: level.topoGround ? { ...level.topoGround } : null,
    end: level.end ? { ...level.end } : null,
    cameraX: 0,
    cameraY: 0,
    score: 0,
    lives: 3,
    time: 0,
    particles: [],
  };
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    image.src = src;
  });
}

async function fetchText(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${url}`);
  return response.text();
}

async function fetchJson<T>(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${url}`);
  return response.json() as Promise<T>;
}

async function loadResources(): Promise<Resources> {
  const [
    background,
    map,
    skyTrees,
    texture,
    barrier,
    switchOff,
    switchOn,
    machine1,
    machine2,
    machine3,
    machineBroken,
    topoGround1,
    topoGround2,
    topoGround3,
    atlasJson,
    levelText,
  ] = await Promise.all([
    loadImage(`${ASSET_ROOT}/img/background.png`),
    loadImage(`${ASSET_ROOT}/img/bouncing_tales_map1.png`),
    loadImage(`${ASSET_ROOT}/img/sky_trees.png`),
    loadImage(`${ASSET_ROOT}/img/texture.png`),
    loadImage(`${ASSET_ROOT}/img/barrier.png`),
    loadImage(`${ASSET_ROOT}/img/assets/switch_off.png`),
    loadImage(`${ASSET_ROOT}/img/assets/switch_on.png`),
    loadImage(`${ASSET_ROOT}/img/assets/machine_1.png`),
    loadImage(`${ASSET_ROOT}/img/assets/machine_2.png`),
    loadImage(`${ASSET_ROOT}/img/assets/machine_3.png`),
    loadImage(`${ASSET_ROOT}/img/assets/machine_broken.png`),
    loadImage(`${ASSET_ROOT}/img/assets/topo_ground_1.png`),
    loadImage(`${ASSET_ROOT}/img/assets/topo_ground_2.png`),
    loadImage(`${ASSET_ROOT}/img/assets/topo_ground_3.png`),
    fetchJson<TextureAtlas>(`${ASSET_ROOT}/img/texture.json`),
    fetchText(`${ASSET_ROOT}/map/level1_map.tmx`),
  ]);

  return {
    images: {
      background,
      map,
      skyTrees,
      texture,
      barrier,
      switchOff,
      switchOn,
      machine1,
      machine2,
      machine3,
      machineBroken,
      topoGround1,
      topoGround2,
      topoGround3,
    },
    atlas: new Map(atlasJson.frames.map((frame) => [frame.filename, frame])),
    level: parseLevel(levelText),
  };
}

function addBurst(state: RuntimeState, x: number, y: number, color: string, count: number) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.2 + Math.random() * 4;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      life: 28 + Math.random() * 22,
      maxLife: 50,
      color,
      size: 2 + Math.random() * 4,
    });
  }
}

function activeCollisionRects(state: RuntimeState) {
  const rects = state.collisions.slice();
  if (state.barrier && state.barrier.openOffset < state.barrier.h + 24) {
    rects.push({
      x: state.barrier.x,
      y: state.barrier.y - state.barrier.openOffset,
      w: state.barrier.w,
      h: state.barrier.h,
    });
  }
  return rects;
}

function resolveHorizontal(player: Player, collisions: Rect[]) {
  for (const rect of collisions) {
    if (!overlaps(player, rect)) continue;
    if (player.vx > 0) player.x = rect.x - player.w;
    if (player.vx < 0) player.x = rect.x + rect.w;
    player.vx = 0;
  }
}

function resolveVertical(player: Player, collisions: Rect[]) {
  player.grounded = false;
  for (const rect of collisions) {
    if (!overlaps(player, rect)) continue;
    if (player.vy > 0) {
      player.y = rect.y - player.h;
      player.grounded = true;
    }
    if (player.vy < 0) {
      player.y = rect.y + rect.h;
    }
    player.vy = 0;
  }
}

function drawAtlasFrame(
  ctx: CanvasRenderingContext2D,
  resources: Resources,
  frameName: string,
  x: number,
  y: number,
  w: number,
  h: number,
  flipX = false
) {
  const frame = resources.atlas.get(frameName);
  if (!frame) return;
  const { x: sx, y: sy, w: sw, h: sh } = frame.frame;

  ctx.save();
  if (flipX) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    x = 0;
    y = 0;
  }

  if (frame.rotated) {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(resources.images.texture, sx, sy, sh, sw, -h / 2, -w / 2, h, w);
  } else {
    ctx.drawImage(resources.images.texture, sx, sy, sw, sh, x, y, w, h);
  }
  ctx.restore();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.drawImage(image, x, y, w, h);
}

function ButtonControl({
  label,
  onPress,
}: {
  label: string;
  onPress: (pressed: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onPress(true);
      }}
      onPointerUp={() => onPress(false)}
      onPointerCancel={() => onPress(false)}
      onPointerLeave={() => onPress(false)}
      className="h-14 min-w-14 rounded-lg border border-white/20 bg-black/45 px-4 font-heading text-sm font-semibold text-white shadow-lg backdrop-blur active:bg-white/20 max-[900px]:landscape:h-12 max-[900px]:landscape:min-w-12 max-[900px]:landscape:px-3"
      style={{ touchAction: "none" }}
    >
      {label}
    </button>
  );
}

export default function BounceTalesGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resourcesRef = useRef<Resources | null>(null);
  const stateRef = useRef<RuntimeState | null>(null);
  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    jump: false,
    jumpQueued: false,
  });
  const phaseRef = useRef<Phase>("loading");
  const pausedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const lastScoreRef = useRef(0);
  const lastLivesRef = useRef(3);

  const [phase, setPhaseState] = useState<Phase>("loading");
  const [isPaused, setIsPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [loadError, setLoadError] = useState("");
  const [restartKey, setRestartKey] = useState(0);
  const [playerName, setPlayerName] = useState("Player");
  const [submitState, setSubmitState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const setControl = useCallback((key: InputKey, pressed: boolean) => {
    const input = inputRef.current;
    if (key === "jump") {
      if (pressed && !input.jump) input.jumpQueued = true;
      input.jump = pressed;
      return;
    }
    input[key] = pressed;
  }, []);

  const restartGame = useCallback(() => {
    const resources = resourcesRef.current;
    if (!resources) return;
    stateRef.current = cloneLevel(resources.level);
    inputRef.current = { left: false, right: false, jump: false, jumpQueued: false };
    lastScoreRef.current = 0;
    lastLivesRef.current = 3;
    pausedRef.current = false;
    setIsPaused(false);
    setScore(0);
    setLives(3);
    setSubmitState("idle");
    setRestartKey((value) => value + 1);
    setPhase("ready");
  }, [setPhase]);

  const completeLevel = useCallback(() => {
    pausedRef.current = false;
    setIsPaused(false);
    setPhase("complete");
  }, [setPhase]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const resources = resourcesRef.current;
    const state = stateRef.current;
    if (!canvas || !resources || !state) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, CW, CH);
    ctx.imageSmoothingEnabled = true;

    const camX = state.cameraX;
    const camY = state.cameraY;
    const bgShift = camX * 0.12;
    const treeShift = camX * 0.2;

    ctx.fillStyle = "#79cdf4";
    ctx.fillRect(0, 0, CW, CH);
    drawImageCover(ctx, resources.images.background, -bgShift, -camY * 0.1, 3840, 720);
    drawImageCover(ctx, resources.images.background, 3840 - bgShift, -camY * 0.1, 3840, 720);
    drawImageCover(ctx, resources.images.skyTrees, 410 - treeShift, -50 - camY * 0.2, 3840, 712);
    drawImageCover(ctx, resources.images.map, 64 - camX, -camY, 3840, 705);

    for (const egg of state.eggs) {
      if (egg.collected) continue;
      const frame = egg.color === "blue" ? "blue_egg.png" : "egg.png";
      drawAtlasFrame(ctx, resources, frame, egg.x - camX, egg.y - camY, egg.w, egg.h);
    }

    if (state.switcher) {
      const switchImage = state.switcher.activated
        ? resources.images.switchOn
        : resources.images.switchOff;
      ctx.drawImage(
        switchImage,
        state.switcher.x - 14 - camX,
        state.switcher.y - 14 - camY,
        48,
        64
      );
    }

    if (state.barrier && state.barrier.openOffset < state.barrier.h + 24) {
      ctx.drawImage(
        resources.images.barrier,
        state.barrier.x - camX,
        state.barrier.y - state.barrier.openOffset - camY,
        state.barrier.w,
        state.barrier.h
      );
    }

    if (state.machine) {
      const frame = state.machine.broken
        ? resources.images.machineBroken
        : [resources.images.machine1, resources.images.machine2, resources.images.machine3][
            Math.floor(state.machine.frame) % 3
          ];
      ctx.drawImage(
        frame,
        state.machine.x - 68 - camX,
        state.machine.y - 84 - camY,
        140,
        state.machine.broken ? 86 : 152
      );
    }

    if (state.topoGround?.active) {
      const frame = [
        resources.images.topoGround1,
        resources.images.topoGround2,
        resources.images.topoGround3,
      ][Math.floor(state.topoGround.frame) % 3];
      ctx.drawImage(
        frame,
        state.topoGround.x - camX,
        state.topoGround.y - 10 - camY,
        state.topoGround.w,
        24
      );
    }

    if (state.topo?.active) {
      drawAtlasFrame(
        ctx,
        resources,
        "topo.png",
        state.topo.x - camX,
        state.topo.y - camY,
        48,
        50
      );
    }

    const player = state.player;
    const frame =
      player.grounded && Math.abs(player.vx) > 0.4
        ? `bounce00${(Math.floor(state.time / 7) % 4) + 1}.png`
        : "bounce001.png";
    drawAtlasFrame(
      ctx,
      resources,
      frame,
      player.x - camX,
      player.y - camY,
      player.w,
      player.h,
      player.facing < 0
    );

    for (const particle of state.particles) {
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x - camX, particle.y - camY, particle.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (phaseRef.current === "ready") {
      ctx.fillStyle = "rgba(0,0,0,0.24)";
      ctx.fillRect(0, 0, CW, CH);
    }
  }, []);

  const update = useCallback(
    (dt: number) => {
      const state = stateRef.current;
      if (!state) return;
      const input = inputRef.current;
      const player = state.player;

      state.time += dt;

      const targetVx = input.left ? -4.8 : input.right ? 4.8 : 0;
      player.vx += (targetVx - player.vx) * (input.left || input.right ? 0.28 : 0.18) * dt;
      if (Math.abs(player.vx) < 0.04) player.vx = 0;
      if (input.left) player.facing = -1;
      if (input.right) player.facing = 1;

      if (input.jumpQueued && player.grounded) {
        player.vy = -13.5;
        player.grounded = false;
      }
      input.jumpQueued = false;

      player.vy = clamp(player.vy + 0.58 * dt, -16, 14);

      const collisions = activeCollisionRects(state);
      player.x += player.vx * dt;
      player.x = clamp(player.x, 0, WORLD_W - player.w);
      resolveHorizontal(player, collisions);

      player.y += player.vy * dt;
      resolveVertical(player, collisions);

      if (player.y > WORLD_H + 120) {
        state.lives = Math.max(0, state.lives - 1);
        player.x = 382;
        player.y = 43;
        player.vx = 0;
        player.vy = 0;
        player.grounded = false;
      }

      for (const egg of state.eggs) {
        if (egg.collected || !overlaps(player, egg)) continue;
        egg.collected = true;
        const value = egg.color === "blue" ? 4 : 1;
        state.score += value;
        addBurst(
          state,
          egg.x + egg.w / 2,
          egg.y + egg.h / 2,
          egg.color === "blue" ? "#70d8ff" : "#ffd766",
          egg.color === "blue" ? 18 : 10
        );
      }

      if (state.switcher && !state.switcher.activated && overlaps(player, state.switcher)) {
        state.switcher.activated = true;
        if (state.barrier) state.barrier.activated = true;
        addBurst(state, state.switcher.x + 10, state.switcher.y + 10, "#80ff7a", 14);
      }

      if (state.barrier?.activated) {
        state.barrier.openOffset = clamp(
          state.barrier.openOffset + 4.2 * dt,
          0,
          state.barrier.h + 28
        );
      }

      if (state.machine) {
        state.machine.frame += 0.14 * dt;
        if (!state.machine.broken && overlaps(player, state.machine)) {
          const playerBottom = player.y + player.h;
          const stomped = player.vy > 0 && playerBottom - state.machine.y < 22;
          if (stomped) {
            state.machine.broken = true;
            player.vy = -9;
            addBurst(state, state.machine.x + state.machine.w / 2, state.machine.y, "#fff176", 28);
          }
        }
      }

      if (state.topo?.active) {
        state.topo.time += dt;
        state.topo.y = state.topo.baseY + Math.sin(state.topo.time * 0.055) * 32;

        if (overlaps(player, state.topo)) {
          const stomped = player.vy > 0 && player.y + player.h - state.topo.y < 28;
          if (stomped) {
            state.topo.active = false;
            if (state.topoGround) state.topoGround.active = false;
            player.vy = -10;
            addBurst(state, state.topo.x + state.topo.w / 2, state.topo.y, "#8be3ff", 24);
          } else {
            state.lives = Math.max(0, state.lives - 1);
            player.x -= player.facing * 42;
            player.vy = -8;
            addBurst(state, player.x + player.w / 2, player.y + player.h / 2, "#ff6b6b", 12);
          }
        }
      }

      if (state.topoGround?.active) {
        state.topoGround.frame += 0.11 * dt;
      }

      for (const particle of state.particles) {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += 0.12 * dt;
        particle.life -= dt;
      }
      state.particles = state.particles.filter((particle) => particle.life > 0);

      state.cameraX = clamp(player.x - CW * 0.45, 0, WORLD_W - CW);
      state.cameraY = clamp(player.y - CH * 0.5, 0, Math.max(0, WORLD_H - CH));

      if (state.score !== lastScoreRef.current) {
        lastScoreRef.current = state.score;
        setScore(state.score);
      }
      if (state.lives !== lastLivesRef.current) {
        lastLivesRef.current = state.lives;
        setLives(state.lives);
      }
      if (state.lives <= 0) {
        restartGame();
        return;
      }
      if (state.end && overlaps(player, state.end)) {
        completeLevel();
      }
    },
    [completeLevel, restartGame]
  );

  useEffect(() => {
    let cancelled = false;
    setPhase("loading");
    setLoadError("");

    loadResources()
      .then((resources) => {
        if (cancelled) return;
        resourcesRef.current = resources;
        stateRef.current = cloneLevel(resources.level);
        setScore(0);
        setLives(3);
        lastScoreRef.current = 0;
        lastLivesRef.current = 3;
        setPhase("ready");
      })
      .catch((error: Error) => {
        if (cancelled) return;
        setLoadError(error.message);
        setPhase("error");
      });

    return () => {
      cancelled = true;
    };
  }, [setPhase]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(event.code)) {
        event.preventDefault();
      }
      if (event.code === "ArrowLeft" || event.code === "KeyA") setControl("left", true);
      if (event.code === "ArrowRight" || event.code === "KeyD") setControl("right", true);
      if (
        event.code === "ArrowUp" ||
        event.code === "KeyW" ||
        event.code === "Space"
      ) {
        setControl("jump", true);
      }
      if (event.code === "KeyP" && phaseRef.current === "playing") {
        pausedRef.current = !pausedRef.current;
        setIsPaused(pausedRef.current);
      }
      if (event.code === "Enter" && phaseRef.current === "ready") {
        setPhase("playing");
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") setControl("left", false);
      if (event.code === "ArrowRight" || event.code === "KeyD") setControl("right", false);
      if (
        event.code === "ArrowUp" ||
        event.code === "KeyW" ||
        event.code === "Space"
      ) {
        setControl("jump", false);
      }
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [setControl, setPhase]);

  useEffect(() => {
    const frame = (time: number) => {
      const last = lastTimeRef.current ?? time;
      const dt = clamp((time - last) / 16.666, 0.1, 2.4);
      lastTimeRef.current = time;

      if (phaseRef.current === "playing" && !pausedRef.current) {
        update(dt);
      }
      draw();
      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastTimeRef.current = null;
    };
  }, [draw, update, restartKey]);

  const togglePause = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    pausedRef.current = !pausedRef.current;
    setIsPaused(pausedRef.current);
  }, []);

  const startGame = useCallback(() => {
    if (phaseRef.current === "ready") setPhase("playing");
  }, [setPhase]);

  const submitScore = useCallback(async () => {
    const state = stateRef.current;
    if (!state || submitState === "saving") return;
    setSubmitState("saving");
    try {
      const response = await fetch("/api/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game: "bounce-tales",
          username: playerName.trim() || "Player",
          score: state.score,
        }),
      });
      if (!response.ok) throw new Error("Score submission failed");
      setSubmitState("saved");
    } catch {
      setSubmitState("error");
    }
  }, [playerName, submitState]);

  return (
    <GameWrapper
      gameSlug="bounce-tales"
      title="Bounce Tales"
      score={score}
      lives={lives}
      level="1"
      maxLives={3}
      isPaused={isPaused}
      onPauseToggle={togglePause}
      onRestart={restartGame}
      mobileHintText="Use the controls to move and jump"
    >
      <div className="relative flex h-full w-full items-stretch justify-stretch overflow-hidden bg-black">
        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          className="block h-full w-full rounded-none"
          style={{
            touchAction: "none",
            visibility: phase === "loading" ? "hidden" : "visible",
          }}
          onContextMenu={(event) => event.preventDefault()}
        />

        {phase === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black text-sm text-white/70">
            Loading Bounce Tales...
          </div>
        )}

        {phase === "error" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-6 text-center">
            <div className="max-w-sm rounded-lg border border-white/10 bg-white/10 p-5 text-white">
              <p className="font-heading text-lg">Unable to load Bounce Tales</p>
              <p className="mt-2 text-sm text-white/60">{loadError}</p>
              <button
                type="button"
                onClick={restartGame}
                className="mt-4 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {phase === "ready" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/35 p-6 text-center">
            <div className="max-w-sm rounded-lg border border-white/15 bg-black/55 p-6 text-white shadow-2xl backdrop-blur">
              <h2 className="font-heading text-2xl font-semibold">Bounce Tales</h2>
              <p className="mt-3 text-sm leading-6 text-white/70">
                Collect eggs, open the barrier, and reach the finish.
              </p>
              <button
                type="button"
                onClick={startGame}
                className="mt-5 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-white/90"
              >
                Start
              </button>
            </div>
          </div>
        )}

        {phase === "complete" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/65 p-6 text-center backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-lg border border-white/15 bg-black/70 p-6 text-white shadow-2xl">
              <h2 className="font-heading text-2xl font-semibold">Level Complete</h2>
              <p className="mt-2 text-sm text-white/70">
                Score: {score}/{TOTAL_EGGS}
              </p>
              <input
                value={playerName}
                onChange={(event) => {
                  setPlayerName(event.target.value.slice(0, 20));
                  setSubmitState("idle");
                }}
                className="mt-5 h-11 w-full rounded-lg border border-white/15 bg-white/10 px-3 text-center text-sm text-white outline-none focus:border-white/40"
                placeholder="Your name"
              />
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={restartGame}
                  className="h-11 flex-1 rounded-lg border border-white/15 bg-white/10 text-sm font-semibold text-white"
                >
                  Replay
                </button>
                <button
                  type="button"
                  onClick={submitScore}
                  disabled={submitState === "saving" || submitState === "saved"}
                  className="h-11 flex-1 rounded-lg bg-white text-sm font-semibold text-black disabled:opacity-60"
                >
                  {submitState === "saving"
                    ? "Saving"
                    : submitState === "saved"
                      ? "Saved"
                      : "Submit"}
                </button>
              </div>
              {submitState === "error" && (
                <p className="mt-3 text-xs text-red-300">Score could not be saved.</p>
              )}
            </div>
          </div>
        )}

        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)_+_12px)] z-50 flex items-end justify-between px-4 lg:hidden max-[900px]:landscape:bottom-[calc(env(safe-area-inset-bottom)_+_8px)]">
          <div className="pointer-events-auto flex gap-3">
            <ButtonControl label="L" onPress={(pressed) => setControl("left", pressed)} />
            <ButtonControl label="R" onPress={(pressed) => setControl("right", pressed)} />
          </div>
          <div className="pointer-events-auto">
            <ButtonControl label="Jump" onPress={(pressed) => setControl("jump", pressed)} />
          </div>
        </div>
      </div>
    </GameWrapper>
  );
}
