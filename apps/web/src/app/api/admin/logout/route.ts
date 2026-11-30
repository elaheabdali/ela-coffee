/**
 * POST /api/admin/logout (Phase 2) — clears the session cookie.
 * Idempotent and session-agnostic: logging out with no (or an expired)
 * session still succeeds and still clears whatever cookie is there.
 */
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminCookieOptions } from "@/lib/admin-auth";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  const response = NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
  response.cookies.set(ADMIN_COOKIE, "", { ...adminCookieOptions(), maxAge: 0 });
  return response;
}
