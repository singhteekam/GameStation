import { NextRequest, NextResponse } from "next/server";
import { getRedis } from "@/lib/redis";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TTL = 90 * 24 * 60 * 60; // 90 days in seconds

// Rate limit: ip → { count, resetAt }
const rl = new Map<string, { count: number; resetAt: number }>();
function checkRL(ip: string, limit: number): boolean {
  const now = Date.now();
  const e = rl.get(ip);
  if (!e || now > e.resetAt) { rl.set(ip, { count: 1, resetAt: now + 60_000 }); return true; }
  if (e.count >= limit) return false;
  e.count++;
  return true;
}

function redisKey(bid: string) { return `candy:progress:${bid}`; }

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (!checkRL(ip, 60)) return NextResponse.json({ error: "Rate limit" }, { status: 429 });

  const bid = new URL(req.url).searchParams.get("bid") ?? "";
  if (!UUID_RE.test(bid)) return NextResponse.json({ progress: null });

  const redis = getRedis();
  if (!redis) return NextResponse.json({ progress: null });

  try {
    const data = await redis.get<string>(redisKey(bid));
    if (!data) return NextResponse.json({ progress: null });
    return NextResponse.json({ progress: typeof data === "string" ? JSON.parse(data) : data });
  } catch {
    return NextResponse.json({ progress: null });
  }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (!checkRL(ip, 30)) return NextResponse.json({ error: "Rate limit" }, { status: 429 });

  let body: { bid?: string; progress?: unknown };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { bid, progress } = body;
  if (!bid || !UUID_RE.test(bid) || !progress || typeof progress !== "object") {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  // Sanity-check progress size (prevent abuse)
  const raw = JSON.stringify(progress);
  if (raw.length > 8192) return NextResponse.json({ error: "Payload too large" }, { status: 413 });

  const redis = getRedis();
  if (!redis) return NextResponse.json({ ok: true }); // silently no-op if Redis not configured

  try {
    await redis.set(redisKey(bid), raw, { ex: TTL });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Storage error" }, { status: 500 });
  }
}
