/**
 * POST /api/orders — creates an order (architecture §6, §9).
 *
 * - Zod validation: items [{drinkId, qty 1–10}], customerName, phone.
 * - Idempotency: an Idempotency-Key header returns the original order
 *   when the same key is sent twice (no double charge, no duplicate).
 * - The total is computed server-side from data-layer prices — any
 *   total sent by the client is stripped by Zod and ignored.
 * - A payment is created through PaymentPort (Mock by default: no
 *   network, no real money). The order stays PENDING until the
 *   customer pays on the gateway page and verification happens at
 *   GET /api/payments/callback (batch 9, item 6), which marks the
 *   order PAID / FAILED and redirects to the result page — the Mock
 *   gateway (/payment/mock) simulates Zarinpal's StartPay page, and
 *   the sandbox provider does the same against sandbox.zarinpal.com.
 *   The client redirects to the gateway URL when the order response
 *   reports the payment as unverified (see BagDrawer).
 * - Honeypot + in-memory rate limit (10/min per IP).
 */
import { NextResponse } from "next/server";
import { jsonError, parseBodyError, validationError } from "@/lib/api-errors";
import { getCustomerFromRequest } from "@/lib/customer-auth";
import { getPaymentProvider } from "@/lib/payments/port";
import { clientIp, rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { assertSameOrigin, corsHeaders, handleOptions } from "@/lib/csrf";
import { canonicalPhone, orderSchema } from "@/lib/schemas";
import { createOrder, getOrderByIdempotencyKey, updateOrderPayment } from "@/lib/store";

/** CORS preflight — ACAO only for our own origin (see lib/csrf.ts). */
export function OPTIONS(request: Request): NextResponse {
  return handleOptions(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  // CSRF first: cross-origin requests are rejected before any other work.
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  const limit = rateLimit(`orders:${clientIp(request)}`, 10, 60);
  if (!limit.allowed) {
    return jsonError(
      429,
      "RATE_LIMITED",
      "Too many requests. Try again shortly.",
      rateLimitHeaders(limit),
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return parseBodyError();
  }

  const parsed = orderSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(
      parsed.error.issues.map((issue) => ({
        field: issue.path.map(String).join(".") || "order",
        message: issue.message,
      })),
    );
  }

  // Honeypot filled → bot. Answer like a success, create nothing.
  if (parsed.data.website) {
    return NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
  }

  const idempotencyKey = request.headers.get("Idempotency-Key") ?? undefined;
  if (idempotencyKey) {
    const existing = await getOrderByIdempotencyKey(idempotencyKey);
    if (existing) {
      return NextResponse.json(
        { order: existing, idempotent: true },
        { headers: corsHeaders(request) },
      );
    }
  }

  // Phase 3: a signed-in customer's orders belong to their account.
  // The customer id comes from the session cookie ONLY — a
  // customerId field in the body is stripped by Zod and never read.
  // When the form left name/phone blank, the profile fills them in;
  // guest checkout is untouched.
  const sessionCustomer = await getCustomerFromRequest(request);
  const customerName =
    parsed.data.customerName.trim() || sessionCustomer?.name || parsed.data.customerName.trim();
  const phone = canonicalPhone(parsed.data.phone || sessionCustomer?.phone || "");

  let order;
  try {
    order = await createOrder(
      {
        items: parsed.data.items,
        customerName,
        phone,
        customerId: sessionCustomer?.id ?? null,
      },
      idempotencyKey,
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Unknown drink")) {
      return jsonError(400, "UNKNOWN_DRINK", error.message);
    }
    // Never leak internals (Prisma errors, stack traces): a generic
    // 500 code. The real error is logged server-side by Next.js.
    return jsonError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  }

  // Create the payment through the port (Mock by default).
  const provider = getPaymentProvider();
  const payment = await provider.createPayment(order);
  await updateOrderPayment(order.id, "PENDING", payment.authority);

  // The order stays PENDING here by design (batch 9, item 6): the
  // payment is only marked PAID by GET /api/payments/callback after
  // the customer pays on the gateway page and the gateway verifies
  // it. Verifying immediately at creation would make the gateway
  // — and the cancel path (Status=NOK → FAILED) — unreachable, and
  // the Mock would no longer mirror the real Zarinpal flow.
  const verified = false;

  return NextResponse.json(
    { order, payment: { authority: payment.authority, url: payment.url, verified } },
    { status: 201, headers: corsHeaders(request) },
  );
}
