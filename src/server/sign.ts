import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stateless signed tokens (HMAC-SHA256, truncated to 128 bits).
 * Used for daily/challenge runs and challenge results so scores can't be edited client-side.
 */

let warned = false;
function secret(): string {
  const s = process.env.ZROKLI_SECRET;
  if (s && s.length >= 16) return s;
  if (!warned && process.env.NODE_ENV === "production") {
    warned = true;
    console.warn("[zrokli] ZROKLI_SECRET is not set (or too short). Using an insecure default; set it in production.");
  }
  return "zrokli-dev-secret-change-me";
}

const b64 = (buf: Buffer) => buf.toString("base64url");

function mac(body: string, purpose: string): string {
  return b64(createHmac("sha256", secret()).update(purpose + "|" + body).digest().subarray(0, 16));
}

export function sign(payload: unknown, purpose: string): string {
  const body = b64(Buffer.from(JSON.stringify(payload), "utf8"));
  return `${body}.${mac(body, purpose)}`;
}

export function verify<T>(token: unknown, purpose: string, maxLength = 4096): T | null {
  if (typeof token !== "string" || token.length > maxLength) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = mac(body, purpose);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}
