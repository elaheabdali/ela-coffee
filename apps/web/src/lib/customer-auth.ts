/**
 * Customer authentication (Phase 3) — phone + one-time code (OTP)
 * sign-in, mirroring lib/admin-auth.ts's token machinery.
 *
 * Identity is the Iranian mobile number. requestOtp() issues a
 * 6-digit code; only its SHA-256 hash is stored (OtpChallenge, 5-minute
 * expiry, max 5 attempts). A correct code deletes the challenge,
 * upserts the Customer by phone, and exchanges for a signed session
 * cookie.
 *
 * Token format: base64url(JSON { sub, exp }) + "." + base64url(
 * HMAC-SHA256 of the payload). The signing key is DOMAIN-SEPARATED
 * from the admin token: it is HMAC-SHA256(ADMIN_PASSWORD,
 * "ela-customer-session"), so an admin token never verifies as a
 * customer token (different payload AND different key), and rotating
 * ADMIN_PASSWORD invalidates both session kinds.
 *
 * When ADMIN_PASSWORD is unset/empty, customer auth is DISABLED the
 * same way the admin panel is: the auth APIs answer 503 and the login
 * page shows a "not configured" notice. There is no fallback secret.
 *
 * SMS delivery is a stub (deliverOtp): a real provider (Kavenegar /
 * SMS.ir) is wired by setting SMS_API_KEY — until then delivery is a
 * no-op log line, and the code reaches the client ONLY in demo mode
 * (DEMO_OTP === "true"), so the portfolio flow stays reviewable
 * without a provider account.
 */
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { clientIp, rateLimit } from "./rate-limit";
import { canonicalPhone } from "./schemas";
import {
  bumpOtpAttempts,
  createOtpChallenge,
  deleteOtpChallenges,
  getCustomerById,
  getLatestOtpChallenge,
  upsertCustomerByPhone,
} from "./store";
import type { CustomerDTO } from "./types";

export const CUSTOMER_COOKIE = "ela_customer";

/** Session lifetime: 30 days from sign-in. */
export const CUSTOMER_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

/** OTP lifetime: a code is good for 5 minutes. */
export const OTP_TTL_MS = 5 * 60 * 1000;

/** Wrong-code attempts before a challenge is burned. */
export const OTP_MAX_ATTEMPTS = 5;

export function isCustomerAuthConfigured(): boolean {
  const password = process.env.ADMIN_PASSWORD;
  return typeof password === "string" && password.length > 0;
}

/** Demo mode: the OTP is echoed to the client so the flow is reviewable. */
export function isDemoOtp(): boolean {
  return process.env.DEMO_OTP === "true";
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * The customer signing key, domain-separated from the admin token:
 * an HMAC of a fixed label keyed with ADMIN_PASSWORD. Admin tokens
 * are signed with the raw password, so the two token families can
 * never cross-verify.
 */
function customerSigningKey(): Buffer {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error("Customer auth is not configured (ADMIN_PASSWORD unset)");
  return createHmac("sha256", password).update("ela-customer-session", "utf8").digest();
}

function sign(payload: string): string {
  return createHmac("sha256", customerSigningKey()).update(payload, "utf8").digest("base64url");
}

/** Issue a fresh customer session token. Throws when not configured. */
export function createCustomerToken(
  customerId: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: customerId, exp: nowSeconds + CUSTOMER_TOKEN_TTL_SECONDS }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

interface CustomerTokenPayload {
  sub: string;
  exp: number;
}

function parsePayload(value: string): CustomerTokenPayload | null {
  const [payload] = value.split(".");
  if (!payload) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (parsed && typeof parsed === "object") {
      const { sub, exp } = parsed as { sub?: unknown; exp?: unknown };
      if (
        typeof sub === "string" &&
        sub.length > 0 &&
        typeof exp === "number" &&
        Number.isFinite(exp)
      ) {
        return { sub, exp };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verify a customer token: well-formed, signature matches
 * (timing-safe), carries a subject, and not expired. Returns the
 * payload on success, null on any failure — callers never learn
 * WHICH check failed.
 */
export function verifyCustomerToken(
  value: string | null | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): CustomerTokenPayload | null {
  if (!isCustomerAuthConfigured() || !value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts as [string, string];
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload), "utf8");
  const given = Buffer.from(signature, "utf8");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const parsed = parsePayload(value);
  if (parsed === null || parsed.exp <= nowSeconds) return null;
  return parsed;
}

export interface CustomerSession {
  customerId: string;
  /** Unix seconds when the session token expires. */
  expiresAt: number;
}

/** Read the customer session from the request cookies (server components / layouts). */
export async function getCustomerSession(): Promise<CustomerSession | null> {
  // Session state is request-time by definition: opting into the
  // dynamic pass explicitly keeps the prerender probe from tripping
  // over the token expiry check's Date.now() (Cache Components).
  await connection();
  const store = await cookies();
  const payload = verifyCustomerToken(store.get(CUSTOMER_COOKIE)?.value);
  return payload === null ? null : { customerId: payload.sub, expiresAt: payload.exp };
}

/** Extract the customer token from a Cookie header (route handlers, tests). */
export function customerTokenFromRequest(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === CUSTOMER_COOKIE) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

/** The signed-in customer for a request, or null (route handlers). */
export async function getCustomerFromRequest(request: Request): Promise<CustomerDTO | null> {
  const payload = verifyCustomerToken(customerTokenFromRequest(request));
  if (payload === null) return null;
  return getCustomerById(payload.sub);
}

/** The signed-in customer for a server component / layout, or null. */
export async function getSessionCustomer(): Promise<CustomerDTO | null> {
  const session = await getCustomerSession();
  if (session === null) return null;
  return getCustomerById(session.customerId);
}

/** Cookie flags for the session cookie (verify-otp sets it, logout clears it). */
export function customerCookieOptions(): {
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
    maxAge: CUSTOMER_TOKEN_TTL_SECONDS,
  };
}

/**
 * SMS delivery stub. With SMS_API_KEY set a real provider call would
 * live here; until one is wired, delivery is a server-side log line
 * and the code reaches the customer only through demo mode
 * (DEMO_OTP=true — see requestOtp's caller, the API route).
 */
export async function deliverOtp(phone: string, code: string): Promise<void> {
  if (process.env.SMS_API_KEY) {
    // Provider not wired yet: adding Kavenegar/SMS.ir is a config +
    // fetch call here; until then fall through to the log line so a
    // misconfigured deploy fails loudly in the logs, not silently.
    console.error(`[otp] SMS_API_KEY is set but no SMS provider is wired; code for ${phone} not sent`);
    return;
  }
  // No provider: the code is never logged outside demo mode (where
  // the API hands it to the client anyway).
  console.info(
    isDemoOtp()
      ? `[otp] demo mode; sign-in code for ${phone}: ${code}`
      : `[otp] SMS provider not configured; sign-in code for ${phone} not delivered`,
  );
}

export type RequestOtpResult =
  | { ok: true; demoCode?: string }
  | { ok: false; reason: "rate_limited"; retryAfterSeconds: number };

/**
 * Issue a new OTP for a phone: previous challenges are invalidated,
 * the code is stored only as a hash, and delivery goes through the
 * stub. Rate limits (token bucket, per phone): 1 request / 60 s and
 * 5 requests / hour — the second bucket also keys on the caller IP
 * so one network cannot drain a victim's hourly quota as fast, and a
 * victim's own requests still count against their phone bucket.
 */
export async function requestOtp(rawPhone: string, request?: Request): Promise<RequestOtpResult> {
  const phone = canonicalPhone(rawPhone);

  const perMinute = rateLimit(`otp-request:${phone}`, 1, 60);
  if (!perMinute.allowed) {
    return { ok: false, reason: "rate_limited", retryAfterSeconds: perMinute.retryAfterSeconds };
  }
  const ip = request ? clientIp(request) : "unknown";
  const perHour = rateLimit(`otp-request-hour:${phone}:${ip}`, 5, 3600);
  if (!perHour.allowed) {
    return { ok: false, reason: "rate_limited", retryAfterSeconds: perHour.retryAfterSeconds };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await deleteOtpChallenges(phone);
  await createOtpChallenge({
    phone,
    codeHash: sha256Hex(code),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });
  await deliverOtp(phone, code);
  return isDemoOtp() ? { ok: true, demoCode: code } : { ok: true };
}

export type VerifyOtpResult =
  | { ok: true; customer: CustomerDTO }
  | { ok: false; reason: "no_challenge" | "burned" | "mismatch" };

/**
 * Check a code against the latest live challenge. A wrong code bumps
 * the attempt counter; at OTP_MAX_ATTEMPTS the challenge is burned
 * (deleted — even the right code then fails). Success deletes the
 * challenge (one-time use) and upserts the customer by phone.
 */
export async function verifyOtp(rawPhone: string, code: string): Promise<VerifyOtpResult> {
  const phone = canonicalPhone(rawPhone);
  const challenge = await getLatestOtpChallenge(phone);
  if (challenge === null) return { ok: false, reason: "no_challenge" };
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    await deleteOtpChallenges(phone);
    return { ok: false, reason: "burned" };
  }

  const candidate = Buffer.from(sha256Hex(code), "utf8");
  const stored = Buffer.from(challenge.codeHash, "utf8");
  const matches = candidate.length === stored.length && timingSafeEqual(candidate, stored);
  if (!matches) {
    const bumped = await bumpOtpAttempts(challenge.id);
    if (bumped !== null && bumped.attempts >= OTP_MAX_ATTEMPTS) {
      await deleteOtpChallenges(phone);
      return { ok: false, reason: "burned" };
    }
    return { ok: false, reason: "mismatch" };
  }

  await deleteOtpChallenges(phone);
  const customer = await upsertCustomerByPhone(phone);
  return { ok: true, customer };
}
