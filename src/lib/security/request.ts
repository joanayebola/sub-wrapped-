import "server-only";
import { createHmac } from "node:crypto";
import { hitRateLimit } from "@/lib/db/repo";

/** Rate-limit buckets: requests allowed per window, per hashed client IP. */
export const LIMITS = {
  discover: { max: 30, windowSec: 600 },
  createJob: { max: 12, windowSec: 3600 },
  advance: { max: 900, windowSec: 3600 },
  import: { max: 20, windowSec: 3600 },
  share: { max: 40, windowSec: 3600 },
  card: { max: 150, windowSec: 600 },
  event: { max: 600, windowSec: 3600 },
  mutate: { max: 60, windowSec: 3600 },
} as const;

export type LimitName = keyof typeof LIMITS;

export function clientIp(req: Request): string {
  // Vercel and most proxies put the client first in x-forwarded-for.
  const xff = req.headers.get("x-forwarded-for");
  const ip = xff?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || "unknown";
  return ip.slice(0, 64);
}

/** Never store raw IPs: keyed HMAC, salt from IP_HASH_SALT. */
export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT ?? "development-only-salt";
  return createHmac("sha256", salt).update(ip).digest("base64url").slice(0, 22);
}

export async function rateLimit(req: Request, name: LimitName): Promise<Response | null> {
  const { max, windowSec } = LIMITS[name];
  try {
    const count = await hitRateLimit(`${name}:${hashIp(clientIp(req))}`, windowSec);
    if (count > max) {
      return Response.json(
        { error: "Too many requests. Please wait a few minutes and try again.", code: "rate_limited" },
        { status: 429, headers: { "retry-after": String(windowSec) } },
      );
    }
  } catch (err) {
    // Fail open for availability, but log: the database is the limiter.
    console.error("[rate-limit] unavailable", err instanceof Error ? err.message : "unknown");
  }
  return null;
}

export function jsonError(status: number, error: string, code: string, extra: Record<string, unknown> = {}) {
  return Response.json({ error, code, ...extra }, { status });
}

/** Blocks cross-site form posts to JSON endpoints (cookies are SameSite=Lax, this is defence in depth). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients; owner cookie still required where it matters
  try {
    return new URL(origin).host === new URL(req.url).host || new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function readJson(req: Request, maxBytes = 16_384): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new Error("Body too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("Body too large");
  return text ? JSON.parse(text) : {};
}
