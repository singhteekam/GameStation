import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/scoreToken";

// In-memory fallback for development (Vercel KV in production).
// Keys: gameSlug → sorted array of { username, score, timestamp }
const localStore = new Map<string, { username: string; score: number; timestamp: number }[]>();

// Rate limiting: ip → { count, resetAt }
const rateLimits = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour

// Nonce dedup fallback (when KV is unavailable): nonce → expiry ms
const usedNonces = new Map<string, number>();
function pruneNonces() {
  const now = Date.now();
  for (const [k, exp] of usedNonces) if (now > exp) usedNonces.delete(k);
}

// Maximum legitimate score per game
const SCORE_CAPS: Record<string, number> = {
  "bounce-ball":  100_000,
  "snake":        100_000,
  "minesweeper":   10_000,
  "wordle":           100,
  "tambola":          500,
  "flappy-bird":    9_999,
  "2048":         999_999,
  "ping-pong":          7,
  "tetris":       999_999,
  "simon-says":     9_999,
  "whack-a-mole":   9_999,
};

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimits.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT) return false;
  entry.count++;
  return true;
}

async function getKV() {
  // Try to use Vercel KV if env vars are present.
  // @vercel/kv is only available in Vercel production environments.
  if (
    process.env.KV_REST_API_URL &&
    process.env.KV_REST_API_TOKEN
  ) {
    try {
      // Dynamic import so missing package doesn't break local dev
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mod = await import("@vercel/kv" as any);
      return mod.kv ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const game = searchParams.get("game");
  if (!game) {
    return NextResponse.json({ error: "Missing game param" }, { status: 400 });
  }

  const kv = await getKV();

  if (kv) {
    // Vercel KV: sorted set (highest score first)
    const entries = await kv.zrange(`leaderboard:${game}`, 0, 9, {
      rev: true,
      withScores: true,
    });
    // entries alternates [member, score, member, score …]
    const results: { username: string; score: number; timestamp: number }[] = [];
    for (let i = 0; i < entries.length; i += 2) {
      const raw = entries[i] as string;
      const sc  = entries[i + 1] as number;
      try {
        const parsed = JSON.parse(raw) as { username: string; timestamp: number };
        results.push({ username: parsed.username, score: sc, timestamp: parsed.timestamp });
      } catch {
        results.push({ username: raw, score: sc, timestamp: 0 });
      }
    }
    return NextResponse.json(results);
  }

  // Fallback: local in-memory
  const entries = (localStore.get(game) ?? [])
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  return NextResponse.json(entries);
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again in an hour." },
      { status: 429 }
    );
  }

  let body: { game: string; username: string; score: number; token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { game, username, score, token } = body;

  if (!game || !username || typeof score !== "number") {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  // ── Token validation (only enforced when SCORE_SECRET is configured) ────────
  if (process.env.SCORE_SECRET) {
    if (!token) {
      return NextResponse.json({ error: "Missing session token" }, { status: 401 });
    }
    const claims = verifyToken(token);
    if (!claims || claims.gameSlug !== game) {
      return NextResponse.json({ error: "Invalid or expired token" }, { status: 401 });
    }

    // Nonce dedup — prevents the same token being replayed twice
    const kv = await getKV();
    if (kv) {
      const stored = await kv.set(`nonce:${claims.nonce}`, 1, { ex: 7200, nx: true });
      if (!stored) return NextResponse.json({ error: "Token already used" }, { status: 409 });
    } else {
      pruneNonces();
      if (usedNonces.has(claims.nonce)) {
        return NextResponse.json({ error: "Token already used" }, { status: 409 });
      }
      usedNonces.set(claims.nonce, claims.exp);
    }
  }

  // ── Score cap ────────────────────────────────────────────────────────────────
  const cap = SCORE_CAPS[game] ?? 9_999_999;
  if (score > cap) {
    return NextResponse.json({ error: "Score exceeds maximum for this game" }, { status: 400 });
  }

  const safeName  = username.trim().slice(0, 20).replace(/[<>]/g, "");
  const safeScore = Math.max(0, score);

  const kv = await getKV();

  if (kv) {
    const member = JSON.stringify({ username: safeName, timestamp: Date.now() });
    await kv.zadd(`leaderboard:${game}`, { score: safeScore, member });
    return NextResponse.json({ ok: true });
  }

  // Fallback: in-memory
  const existing = localStore.get(game) ?? [];
  existing.push({ username: safeName, score: safeScore, timestamp: Date.now() });
  localStore.set(game, existing);
  return NextResponse.json({ ok: true });
}
