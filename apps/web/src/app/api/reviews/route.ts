/**
 * POST /api/reviews — { drinkId, rating, body? } (Phase 3).
 *
 * Verified-purchase reviews: the caller must be signed in (401) AND
 * have a PAID order containing the drink (403 — re-checked here,
 * server-side; the product page only mirrors the rule for display).
 * One review per customer per drink: posting again edits the
 * existing review (store upsert).
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import { reviewSchema } from "@/lib/schemas";
import { createOrUpdateReview, customerHasPurchasedDrink, getDrink } from "@/lib/store";
import { requireCustomer } from "../auth/guard";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function POST(request: Request): Promise<NextResponse> {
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

  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "review"),
        message: issue.message,
      })),
    );
  }

  const drink = await getDrink(parsed.data.drinkId);
  if (drink === null) {
    return jsonError(404, "DRINK_NOT_FOUND", "Drink not found.");
  }

  const eligible = await customerHasPurchasedDrink(auth.customer.id, drink.id);
  if (!eligible) {
    return jsonError(
      403,
      "REVIEW_NOT_ELIGIBLE",
      "Only customers who bought and paid for this drink can review it.",
    );
  }

  const bodyText = parsed.data.body?.trim();
  const review = await createOrUpdateReview({
    drinkId: drink.id,
    customerId: auth.customer.id,
    rating: parsed.data.rating,
    body: bodyText ? bodyText : null,
  });

  return NextResponse.json({ review }, { status: 201, headers: corsHeaders(request) });
}
