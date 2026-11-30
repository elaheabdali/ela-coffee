/**
 * PATCH /api/admin/orders/[id] — { status } (Phase 2, admin only).
 *
 * Status moves FORWARD ONLY along ORDER_STATUSES
 * (RECEIVED → PREPARING → READY → DONE): a kitchen can mark progress
 * but never quietly rewind an order a customer may already have seen
 * advance. Re-sending the current status is an idempotent no-op
 * (200); a backward move is a 400. The write goes through
 * store.updateOrderStatus, so the customer's live tracker (SSE /
 * polling on /api/orders/[id]) picks the new status up on its own.
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import { isValidRecordId, orderStatusPatchSchema } from "@/lib/schemas";
import { getOrder, updateOrderStatus } from "@/lib/store";
import { ORDER_STATUSES } from "@/lib/types";
import { adminApiGuard } from "../../guard";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  // CSRF first: cross-origin requests are rejected before any other work.
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  const guard = adminApiGuard(request);
  if (guard) return guard;

  const { id } = await params;
  if (!isValidRecordId(id)) {
    return jsonError(400, "INVALID_ID", "Order id is not well-formed.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return parseBodyError();
  }

  const parsed = orderStatusPatchSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "status"),
        message: issue.message,
      })),
    );
  }

  const order = await getOrder(id);
  if (!order) {
    return jsonError(404, "ORDER_NOT_FOUND", "No order with this id.");
  }

  const currentIndex = ORDER_STATUSES.indexOf(order.status);
  const targetIndex = ORDER_STATUSES.indexOf(parsed.data.status);
  if (targetIndex < currentIndex) {
    return jsonError(
      400,
      "INVALID_STATUS_TRANSITION",
      `Order status cannot move backward from ${order.status} to ${parsed.data.status}.`,
    );
  }
  if (targetIndex === currentIndex) {
    // Idempotent no-op: the order is already in the requested status.
    return NextResponse.json({ order }, { headers: corsHeaders(request) });
  }

  const updated = await updateOrderStatus(id, parsed.data.status);
  if (!updated) {
    return jsonError(404, "ORDER_NOT_FOUND", "No order with this id.");
  }
  return NextResponse.json({ order: updated }, { headers: corsHeaders(request) });
}
