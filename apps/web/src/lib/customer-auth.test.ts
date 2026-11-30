/**
 * Customer auth tests (Phase 3): OTP lifecycle and session tokens.
 * All run against the in-memory fallback (no DATABASE_URL here).
 * ADMIN_PASSWORD doubles as the customer-auth switch (the session
 * signing key is derived from it — lib/customer-auth), so the tests
 * set a test-only value; DEMO_OTP=true makes requestOtp return the
 * code, exactly as the demo deployment does.
 */
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAdminToken, verifyAdminToken } from "@/lib/admin-auth";
import {
  createCustomerToken,
  getCustomerFromRequest,
  isDemoOtp,
  requestOtp,
  verifyCustomerToken,
  verifyOtp,
} from "@/lib/customer-auth";
import { resetMemoryStore } from "@/lib/memory-store";
import { resetRateLimits } from "@/lib/rate-limit";
import { createOtpChallenge, getLatestOtpChallenge } from "@/lib/store";

const PHONE = "09123456789";
const OTHER_PHONE = "09120000000";

beforeEach(() => {
  process.env.ADMIN_PASSWORD = "<MASKED_SECRET_003>";
  process.env.DEMO_OTP = "true";
  resetMemoryStore();
  resetRateLimits();
});

afterEach(() => {
  delete process.env.ADMIN_PASSWORD;
  delete process.env.DEMO_OTP;
});

async function requestCode(phone: string = PHONE): Promise<string> {
  const result = await requestOtp(phone);
  if (!result.ok) throw new Error("requestOtp was rate limited in a fresh test");
  if (!result.demoCode) throw new Error("demo mode must surface the code");
  return result.demoCode;
}

describe("OTP lifecycle", () => {
  it("stores only the code's SHA-256 hash, never the plain code", async () => {
    const code = await requestCode();
    const challenge = await getLatestOtpChallenge(PHONE);
    expect(challenge).not.toBeNull();
    expect(challenge?.codeHash).not.toBe(code);
    expect(challenge?.codeHash).toBe(createHash("sha256").update(code, "utf8").digest("hex"));
    expect(challenge?.attempts).toBe(0);
  });

  it("verifies the right code, upserts the customer, and burns the challenge", async () => {
    const code = await requestCode();
    const result = await verifyOtp(PHONE, code);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.customer.phone).toBe(PHONE);

    // One-time use: the same code cannot sign in twice.
    const again = await verifyOtp(PHONE, code);
    expect(again).toEqual({ ok: false, reason: "no_challenge" });

    // A later sign-in for the same phone returns the SAME customer.
    resetRateLimits();
    const secondCode = await requestCode();
    const second = await verifyOtp(PHONE, secondCode);
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error("expected success");
    expect(second.customer.id).toBe(result.customer.id);
  });

  it("counts wrong attempts and burns the challenge at the cap", async () => {
    const code = await requestCode();
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) {
      expect(await verifyOtp(PHONE, wrong)).toEqual({ ok: false, reason: "mismatch" });
    }
    expect((await getLatestOtpChallenge(PHONE))?.attempts).toBe(4);
    // The fifth wrong attempt burns the challenge…
    expect(await verifyOtp(PHONE, wrong)).toEqual({ ok: false, reason: "burned" });
    // …and now even the RIGHT code has nothing to match against.
    expect(await verifyOtp(PHONE, code)).toEqual({ ok: false, reason: "no_challenge" });
  });

  it("invalidates the previous challenge when a new code is requested", async () => {
    const firstCode = await requestCode();
    // The per-minute bucket is not what this test exercises. A fresh
    // code could theoretically repeat the old one (1 in 1,000,000) —
    // re-request until it differs so the assertions stay meaningful.
    let secondCode = firstCode;
    for (let i = 0; i < 3 && secondCode === firstCode; i++) {
      resetRateLimits();
      secondCode = await requestCode();
    }
    expect(secondCode).not.toBe(firstCode);
    expect(await verifyOtp(PHONE, firstCode)).toEqual({ ok: false, reason: "mismatch" });
    const result = await verifyOtp(PHONE, secondCode);
    expect(result.ok).toBe(true);
  });

  it("treats an expired challenge as no challenge", async () => {
    const code = "123456";
    await createOtpChallenge({
      phone: OTHER_PHONE,
      codeHash: createHash("sha256").update(code, "utf8").digest("hex"),
      expiresAt: new Date(Date.now() - 1000),
    });
    expect(await verifyOtp(OTHER_PHONE, code)).toEqual({ ok: false, reason: "no_challenge" });
  });

  it("rate-limits repeat requests for the same phone", async () => {
    await requestCode();
    const limited = await requestOtp(PHONE);
    expect(limited.ok).toBe(false);
    if (!limited.ok) {
      expect(limited.reason).toBe("rate_limited");
      expect(limited.retryAfterSeconds).toBeGreaterThan(0);
    }
  });

  it("does not surface the code outside demo mode", async () => {
    delete process.env.DEMO_OTP;
    expect(isDemoOtp()).toBe(false);
    const result = await requestOtp(PHONE);
    expect(result).toEqual({ ok: true });
  });
});

describe("customer session tokens", () => {
  it("round-trips the customer id and expiry", () => {
    const token = createCustomerToken("customer-1", 1_000_000);
    const payload = verifyCustomerToken(token, 1_000_100);
    expect(payload?.sub).toBe("customer-1");
    expect(payload?.exp).toBeGreaterThan(1_000_100);
  });

  it("rejects tampered and expired tokens", () => {
    const token = createCustomerToken("customer-1", 1_000_000);
    const [payload, signature] = token.split(".") as [string, string];
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: "customer-2", exp: 9_999_999_999 }),
      "utf8",
    ).toString("base64url");
    expect(verifyCustomerToken(`${forgedPayload}.${signature}`, 1_000_100)).toBeNull();
    expect(verifyCustomerToken(`${payload}.invalid-signature`, 1_000_100)).toBeNull();
    expect(verifyCustomerToken(token, 9_999_999_999)).toBeNull();
    expect(verifyCustomerToken("not-a-token")).toBeNull();
    expect(verifyCustomerToken(null)).toBeNull();
  });

  it("is domain-separated from admin tokens in BOTH directions", () => {
    const customerToken = createCustomerToken("customer-1");
    const adminToken = createAdminToken();
    // An admin token must never open a customer session…
    expect(verifyCustomerToken(adminToken)).toBeNull();
    // …and a customer token must never open the admin panel.
    expect(verifyAdminToken(customerToken)).toBeNull();
  });

  it("resolves the customer from a request cookie — and only from the customer cookie", async () => {
    const code = await requestCode();
    const verified = await verifyOtp(PHONE, code);
    if (!verified.ok) throw new Error("expected success");
    const token = createCustomerToken(verified.customer.id);

    const request = new Request("http://x/api/auth/me", {
      headers: { Cookie: `ela_customer=${token}` },
    });
    const customer = await getCustomerFromRequest(request);
    expect(customer?.id).toBe(verified.customer.id);
    expect(customer?.phone).toBe(PHONE);

    const adminOnly = new Request("http://x/api/auth/me", {
      headers: { Cookie: `ela_admin=${createAdminToken()}` },
    });
    expect(await getCustomerFromRequest(adminOnly)).toBeNull();
  });
});
