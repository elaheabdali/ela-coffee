/**
 * /api/auth/me (Phase 3) — the signed-in customer's profile.
 *
 * GET answers the current customer (used by the header account link)
 * or 401 when signed out. PATCH updates the display name — the only
 * editable profile field; the phone IS the identity and never
 * changes through the API.
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import { customerNameSchema } from "@/lib/schemas";
import { updateCustomerName } from "@/lib/store";
import { requireCustomer } from "../guard";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireCustomer(request);
  if ("error" in auth) return auth.error;
  const { customer } = auth;
  return NextResponse.json(
    { customer: { id: customer.id, phone: customer.phone, name: customer.name } },
    { headers: corsHeaders(request) },
  );
}

export async function PATCH(request: Request): Promise<NextResponse> {
  // CSRF first: cross-origin requests are rejected before any other work.
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  const auth = await requireCustomer(request);
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return parseBodyError();
  }

  const parsed = customerNameSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "name"),
        message: issue.message,
      })),
    );
  }

  const updated = await updateCustomerName(auth.customer.id, parsed.data.name.trim());
  if (updated === null) {
    return jsonError(404, "CUSTOMER_NOT_FOUND", "Customer not found.");
  }
  return NextResponse.json(
    { customer: { id: updated.id, phone: updated.phone, name: updated.name } },
    { headers: corsHeaders(request) },
  );
}
