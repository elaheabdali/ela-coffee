/**
 * Shared guard for the /api/auth/* and session-gated route handlers
 * (Phase 3). Returns the error response to send, or null when the
 * request may proceed: customer auth disabled → 503 (ADMIN_PASSWORD
 * unset — the same switch as the admin panel, see lib/customer-auth),
 * no valid session → 401.
 */
import type { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-errors";
import { getCustomerFromRequest, isCustomerAuthConfigured } from "@/lib/customer-auth";
import type { CustomerDTO } from "@/lib/types";

export function customerAuthGuard(): NextResponse | null {
  if (!isCustomerAuthConfigured()) {
    return jsonError(503, "AUTH_NOT_CONFIGURED", "Customer sign-in is not configured.");
  }
  return null;
}

/** The signed-in customer for this request, or the error to send. */
export async function requireCustomer(
  request: Request,
): Promise<{ customer: CustomerDTO } | { error: NextResponse }> {
  const disabled = customerAuthGuard();
  if (disabled) return { error: disabled };
  const customer = await getCustomerFromRequest(request);
  if (customer === null) {
    return { error: jsonError(401, "CUSTOMER_UNAUTHORIZED", "Sign-in required.") };
  }
  return { customer };
}
