/**
 * POST /api/auth/request-otp — { phone } (Phase 3, sign-in step 1).
 *
 * Issues a 6-digit OTP for an Iranian mobile (lib/customer-auth):
 * only the code's hash is stored, previous challenges are
 * invalidated, and the per-phone rate limits live in requestOtp().
 * The response is a plain { ok: true } — in demo mode only
 * (DEMO_OTP=true) it also carries the code so the portfolio flow can
 * be reviewed without an SMS provider.
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import { isCustomerAuthConfigured, requestOtp } from "@/lib/customer-auth";
import { rateLimitHeaders } from "@/lib/rate-limit";
import { otpRequestSchema } from "@/lib/schemas";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  // CSRF first: cross-origin requests are rejected before any other work.
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  if (!isCustomerAuthConfigured()) {
    return jsonError(503, "AUTH_NOT_CONFIGURED", "Customer sign-in is not configured.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return parseBodyError();
  }

  const parsed = otpRequestSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "phone"),
        message: issue.message,
      })),
    );
  }

  const result = await requestOtp(parsed.data.phone, request);
  if (!result.ok) {
    return jsonError(
      429,
      "RATE_LIMITED",
      "Too many code requests. Try again later.",
      rateLimitHeaders({ allowed: false, retryAfterSeconds: result.retryAfterSeconds }),
    );
  }

  return NextResponse.json(
    result.demoCode ? { ok: true, demoCode: result.demoCode } : { ok: true },
    { headers: corsHeaders(request) },
  );
}
