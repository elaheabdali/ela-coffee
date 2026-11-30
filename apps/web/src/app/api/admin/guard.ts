/**
 * Shared guard for the /api/admin/* route handlers (Phase 2).
 * Returns the error response to send, or null when the request may
 * proceed: admin disabled → 503, no valid session → 401. The two are
 * distinct on purpose: 503 tells the operator the panel was never
 * configured; 401 is the ordinary "log in first".
 */
import type { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-errors";
import { hasAdminSession, isAdminConfigured } from "@/lib/admin-auth";

export function adminApiGuard(request: Request): NextResponse | null {
  if (!isAdminConfigured()) {
    return jsonError(503, "ADMIN_NOT_CONFIGURED", "The admin panel is not configured.");
  }
  if (!hasAdminSession(request)) {
    return jsonError(401, "ADMIN_UNAUTHORIZED", "Admin sign-in required.");
  }
  return null;
}
