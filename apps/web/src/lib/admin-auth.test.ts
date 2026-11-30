/**
 * Admin auth tests (Phase 2): token sign/verify round-trip, tamper
 * and expiry rejection, timing-safe password verification, and the
 * disabled mode (no ADMIN_PASSWORD → nothing verifies, nothing is
 * issued). Pure functions only — getAdminSession (next/headers) is
 * exercised end-to-end by the Playwright admin spec.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ADMIN_COOKIE,
  ADMIN_TOKEN_TTL_SECONDS,
  adminTokenFromRequest,
  createAdminToken,
  hasAdminSession,
  isAdminConfigured,
  verifyAdminPassword,
  verifyAdminToken,
} from "./admin-auth";

const PASSWORD = "correct horse battery staple";
const NOW = 1_800_000_000; // fixed clock for deterministic tokens

beforeEach(() => {
  process.env.ADMIN_PASSWORD = PASSWORD;
});

afterEach(() => {
  delete process.env.ADMIN_PASSWORD;
});

describe("configuration", () => {
  it("is configured when ADMIN_PASSWORD is set", () => {
    expect(isAdminConfigured()).toBe(true);
  });

  it("is disabled when ADMIN_PASSWORD is unset or empty", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(isAdminConfigured()).toBe(false);
    process.env.ADMIN_PASSWORD = "";
    expect(isAdminConfigured()).toBe(false);
  });
});

describe("verifyAdminPassword", () => {
  it("accepts the configured password", () => {
    expect(verifyAdminPassword(PASSWORD)).toBe(true);
  });

  it("rejects wrong passwords of any length", () => {
    expect(verifyAdminPassword("wrong")).toBe(false);
    expect(verifyAdminPassword("")).toBe(false);
    expect(verifyAdminPassword(`${PASSWORD}x`)).toBe(false);
    expect(verifyAdminPassword(PASSWORD.slice(0, -1))).toBe(false);
  });

  it("rejects everything when disabled", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(verifyAdminPassword(PASSWORD)).toBe(false);
    expect(verifyAdminPassword("")).toBe(false);
  });
});

describe("session tokens", () => {
  it("round-trips: a fresh token verifies and reports its expiry", () => {
    const token = createAdminToken(NOW);
    expect(verifyAdminToken(token, NOW)).toBe(NOW + ADMIN_TOKEN_TTL_SECONDS);
    expect(verifyAdminToken(token, NOW + ADMIN_TOKEN_TTL_SECONDS - 1)).toBe(
      NOW + ADMIN_TOKEN_TTL_SECONDS,
    );
  });

  it("rejects an expired token", () => {
    const token = createAdminToken(NOW);
    expect(verifyAdminToken(token, NOW + ADMIN_TOKEN_TTL_SECONDS)).toBeNull();
    expect(verifyAdminToken(token, NOW + ADMIN_TOKEN_TTL_SECONDS + 3600)).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const token = createAdminToken(NOW);
    const [, signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ exp: NOW + 999_999_999 }),
      "utf8",
    ).toString("base64url");
    expect(verifyAdminToken(`${forgedPayload}.${signature}`, NOW)).toBeNull();
  });

  it("rejects a tampered signature", () => {
    const token = createAdminToken(NOW);
    const [payload, signature] = token.split(".");
    const flipped = `${signature!.slice(0, -1)}${signature!.endsWith("A") ? "B" : "A"}`;
    expect(verifyAdminToken(`${payload}.${flipped}`, NOW)).toBeNull();
  });

  it("rejects malformed values", () => {
    expect(verifyAdminToken(undefined, NOW)).toBeNull();
    expect(verifyAdminToken(null, NOW)).toBeNull();
    expect(verifyAdminToken("", NOW)).toBeNull();
    expect(verifyAdminToken("no-dot-here", NOW)).toBeNull();
    expect(verifyAdminToken("a.b.c", NOW)).toBeNull();
    expect(verifyAdminToken(".", NOW)).toBeNull();
  });

  it("rejects tokens once the password rotates (and in disabled mode)", () => {
    const token = createAdminToken(NOW);
    process.env.ADMIN_PASSWORD = "a-different-password";
    expect(verifyAdminToken(token, NOW)).toBeNull();
    delete process.env.ADMIN_PASSWORD;
    expect(verifyAdminToken(token, NOW)).toBeNull();
  });

  it("throws when issuing a token while disabled", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(() => createAdminToken(NOW)).toThrow();
  });
});

describe("request session lookup", () => {
  function requestWithCookie(cookie: string): Request {
    return new Request("http://x/api/admin/orders/1", { headers: { Cookie: cookie } });
  }

  it("finds the session cookie among others", () => {
    const token = createAdminToken();
    const request = requestWithCookie(`NEXT_LOCALE=en; ${ADMIN_COOKIE}=${token}; other=1`);
    expect(adminTokenFromRequest(request)).toBe(token);
    expect(hasAdminSession(request)).toBe(true);
  });

  it("reports no session without the cookie", () => {
    expect(hasAdminSession(requestWithCookie("NEXT_LOCALE=en"))).toBe(false);
    expect(hasAdminSession(new Request("http://x/"))).toBe(false);
  });

  it("reports no session for a forged cookie", () => {
    expect(hasAdminSession(requestWithCookie(`${ADMIN_COOKIE}=forged.token`))).toBe(false);
  });
});
