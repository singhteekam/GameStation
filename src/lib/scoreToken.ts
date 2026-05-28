// SERVER-SIDE ONLY — never import this from client components.
// Next.js will tree-shake it correctly as long as it stays in /lib and is
// only imported by API routes or Server Components.

import { createHmac, timingSafeEqual } from "crypto";

const SECRET = process.env.SCORE_SECRET ?? "";
const TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

interface Payload {
  gameSlug: string;
  nonce: string;
  exp: number;
}

/** Issue a short-lived signed token for one game session. */
export function issueToken(gameSlug: string): string {
  const payload: Payload = {
    gameSlug,
    nonce: crypto.randomUUID(),
    exp: Date.now() + TTL_MS,
  };
  const b64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

/**
 * Verify a token and return its payload.
 * Returns null if the signature is wrong, the token is expired, or
 * SCORE_SECRET is not configured.
 */
export function verifyToken(token: string): Payload | null {
  if (!SECRET) return null;
  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  const b64 = token.slice(0, dot);
  const sig  = token.slice(dot + 1);

  const expected = createHmac("sha256", SECRET).update(b64).digest("base64url");
  try {
    const a = Buffer.from(sig,      "base64url");
    const b = Buffer.from(expected, "base64url");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const payload: Payload = JSON.parse(Buffer.from(b64, "base64url").toString());
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
