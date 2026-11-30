/**
 * POST /api/admin/login — { password } (Phase 2).
 *
 * Exchanges the shared ADMIN_PASSWORD for a signed session cookie
 * (lib/admin-auth). Defences, in order: same-origin CSRF check,
 * disabled-mode 503, a strict login rate limit (5 attempts / 10 min
 * per IP — password guessing must be slow), Zod validation, and a
 * timing-safe password comparison. A wrong password gets one generic
 * 401 — never a hint about which part failed.
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  createAdminToken,
  isAdminConfigured,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import { clientIp, rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { adminLoginSchema } from "@/lib/schemas";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  // CSRF first: cross-origin requests are rejected before any other work.
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  if (!isAdminConfigured()) {
    return jsonError(503, "ADMIN_NOT_CONFIGURED", "The admin panel is not configured.");
  }

  const limit = rateLimit(`admin-login:${clientIp(request)}`, 5, 600);
  if (!limit.allowed) {
    return jsonError(
      429,
      "RATE_LIMITED",
      "Too many sign-in attempts. Try again later.",
      rateLimitHeaders(limit),
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return parseBodyError();
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "password"),
        message: issue.message,
      })),
    );
  }

  if (!verifyAdminPassword(parsed.data.password)) {
    return jsonError(401, "INVALID_CREDENTIALS", "Invalid password.");
  }

  const response = NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
  response.cookies.set(ADMIN_COOKIE, createAdminToken(), adminCookieOptions());
  return response;
}
