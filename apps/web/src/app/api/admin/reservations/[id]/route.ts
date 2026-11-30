/**
 * PATCH /api/admin/reservations/[id] — { status } (Phase 2, admin
 * only). Unlike orders, reservations may move freely between
 * PENDING / CONFIRMED / CANCELLED (a cancellation can be undone when
 * the guest calls back), so there is no transition rule here.
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import { isValidRecordId, reservationStatusPatchSchema } from "@/lib/schemas";
import { getReservation, updateReservationStatus } from "@/lib/store";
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
    return jsonError(400, "INVALID_ID", "Reservation id is not well-formed.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return parseBodyError();
  }

  const parsed = reservationStatusPatchSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "status"),
        message: issue.message,
      })),
    );
  }

  const reservation = await getReservation(id);
  if (!reservation) {
    return jsonError(404, "RESERVATION_NOT_FOUND", "No reservation with this id.");
  }

  const updated = await updateReservationStatus(id, parsed.data.status);
  if (!updated) {
    return jsonError(404, "RESERVATION_NOT_FOUND", "No reservation with this id.");
  }
  return NextResponse.json({ reservation: updated }, { headers: corsHeaders(request) });
}
