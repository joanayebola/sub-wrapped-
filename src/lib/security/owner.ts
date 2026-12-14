import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ensureOwner, findOwnerId } from "@/lib/db/repo";

/**
 * Anonymous ownership. A writer who generates a report gets a random 256-bit
 * token in an httpOnly, SameSite=Lax cookie. The database stores only its
 * SHA-256 hash, so a database leak does not grant access to anyone's reports.
 */
export const OWNER_COOKIE = "sw_owner";
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

async function readToken(): Promise<string | null> {
  const store = await cookies();
  const v = store.get(OWNER_COOKIE)?.value;
  return v && TOKEN_RE.test(v) ? v : null;
}

/** Returns the current owner's id, creating an owner (and cookie) if needed. Route handlers and server actions only. */
export async function getOrCreateOwnerId(): Promise<string> {
  let token = await readToken();
  if (!token) {
    token = newToken();
    const store = await cookies();
    store.set(OWNER_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
    });
  }
  return ensureOwner(hashToken(token));
}

/** Returns the current owner's id, or null when the visitor has no valid owner cookie. */
export async function currentOwnerId(): Promise<string | null> {
  const token = await readToken();
  if (!token) return null;
  return findOwnerId(hashToken(token));
}
