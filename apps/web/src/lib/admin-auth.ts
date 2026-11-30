/**
 * Admin authentication (Phase 2) — a single shared password, no user
 * accounts. The password comes from the ADMIN_PASSWORD env var and
 * never leaves the server: a successful login exchanges it for a
 * signed, expiring cookie token.
 *
 * Token format: base64url(JSON { exp }) + "." + base64url(HMAC-SHA256
 * of the payload, keyed with the password itself). Verification is
 * timing-safe and re-derives the signature on every check, so rotating
 * ADMIN_PASSWORD invalidates every outstanding token.
 *
 * When ADMIN_PASSWORD is unset/empty the admin is DISABLED: the login
 * page shows a "not configured" notice and the admin APIs answer 503.
 * There is deliberately no default password.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "ela_admin";

/** Session lifetime: 12 hours from login. */
export const ADMIN_TOKEN_TTL_SECONDS = 12 * 60 * 60;

export function isAdminConfigured(): boolean {
  const password = process.env.ADMIN_PASSWORD;
  return typeof password === "string" && password.length > 0;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Timing-safe password check. Both sides are hashed first so the
 * comparison always runs on equal-length buffers — the candidate's
 * length never leaks through an early exit.
 */
export function verifyAdminPassword(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured) return false;
  return timingSafeEqual(sha256(candidate), sha256(configured));
}

function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload, "utf8").digest("base64url");
}

/** Issue a fresh session token. Throws when admin is not configured. */
export function createAdminToken(nowSeconds: number = Math.floor(Date.now() / 1000)): string {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error("Admin is not configured (ADMIN_PASSWORD unset)");
  const payload = Buffer.from(
    JSON.stringify({ exp: nowSeconds + ADMIN_TOKEN_TTL_SECONDS }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${sign(payload, password)}`;
}

/** The expiry (unix seconds) carried by a token payload, or null when malformed. */
function tokenExpiry(value: string): number | null {
  const [payload] = value.split(".");
  if (!payload) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (parsed && typeof parsed === "object" && "exp" in parsed) {
      const exp = (parsed as { exp: unknown }).exp;
      return typeof exp === "number" && Number.isFinite(exp) ? exp : null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verify a token: well-formed, signature matches (timing-safe), and
 * not expired. Returns the expiry on success, null on any failure —
 * callers never learn WHICH check failed.
 */
export function verifyAdminToken(
  value: string | null | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): number | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || !value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts as [string, string];
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload, password), "utf8");
  const given = Buffer.from(signature, "utf8");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const exp = tokenExpiry(value);
  if (exp === null || exp <= nowSeconds) return null;
  return exp;
}

export interface AdminSession {
  /** Unix seconds when the session token expires. */
  expiresAt: number;
}

/** Read the admin session from the request cookies (server components / layouts). */
export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  const expiresAt = verifyAdminToken(store.get(ADMIN_COOKIE)?.value);
  return expiresAt === null ? null : { expiresAt };
}

/** Extract the admin token from a Cookie header (route handlers, tests). */
export function adminTokenFromRequest(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === ADMIN_COOKIE) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

/** True when the request carries a valid admin session cookie. */
export function hasAdminSession(request: Request): boolean {
  return verifyAdminToken(adminTokenFromRequest(request)) !== null;
}

/** Cookie flags for the session cookie (login sets it, logout clears it). */
export function adminCookieOptions(): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_TOKEN_TTL_SECONDS,
  };
}
