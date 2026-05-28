import { NextRequest, NextResponse } from "next/server";
import { issueToken } from "@/lib/scoreToken";
import { games } from "@/lib/gameRegistry";

// Rate limiting: ip → { count, resetAt }
const rl = new Map<string, { count: number; resetAt: number }>();
const RL_MAX = 30; // 30 sessions per hour per IP (generously covers multiple restarts)
const RL_MS  = 60 * 60 * 1000;

function checkRL(ip: string): boolean {
  const now = Date.now();
  const e = rl.get(ip);
  if (!e || now > e.resetAt) { rl.set(ip, { count: 1, resetAt: now + RL_MS }); return true; }
  if (e.count >= RL_MAX) return false;
  e.count++;
  return true;
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (!checkRL(ip)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: { gameSlug?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { gameSlug } = body;
  if (!gameSlug || !games.find((g) => g.slug === gameSlug)) {
    return NextResponse.json({ error: "Unknown game" }, { status: 400 });
  }

  // When SCORE_SECRET is not set (local dev), return null — scoreService skips API POST
  if (!process.env.SCORE_SECRET) {
    return NextResponse.json({ token: null });
  }

  return NextResponse.json({ token: issueToken(gameSlug) });
}
