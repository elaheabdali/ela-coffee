/**
 * POST /api/auth/verify-otp — { phone, code } (Phase 3, sign-in step 2).
 *
 * Checks the code against the stored challenge hash (timing-safe,
 * attempt-capped — lib/customer-auth) and, on success, exchanges it
 * for the signed `ela_customer` session cookie and returns the
 * customer profile. Every failure is the same generic 401: the API
 * never says whether the code was wrong, expired or burned.
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import {
  CUSTOMER_COOKIE,
  createCustomerToken,
  customerCookieOptions,
  isCustomerAuthConfigured,
  verifyOtp,
} from "@/lib/customer-auth";
import { otpVerifySchema } from "@/lib/schemas";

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

  const parsed = otpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "code"),
        message: issue.message,
      })),
    );
  }

  const result = await verifyOtp(parsed.data.phone, parsed.data.code);
  if (!result.ok) {
    return jsonError(401, "INVALID_CODE", "That code doesn't match or has expired.");
  }

  const { customer } = result;
  const response = NextResponse.json(
    { customer: { id: customer.id, phone: customer.phone, name: customer.name } },
    { headers: corsHeaders(request) },
  );
  response.cookies.set(
    CUSTOMER_COOKIE,
    createCustomerToken(customer.id),
    customerCookieOptions(),
  );
  return response;
}
