/**
 * POST /api/auth/logout (Phase 3) — clears the customer session
 * cookie. Idempotent and session-agnostic, like the admin logout:
 * signing out with no (or an expired) session still succeeds.
 */
import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE, customerCookieOptions } from "@/lib/customer-auth";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  const response = NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
  response.cookies.set(CUSTOMER_COOKIE, "", { ...customerCookieOptions(), maxAge: 0 });
  return response;
}
