import { Suspense } from "react";
import { X } from "lucide-react";
import { formatToman } from "@ela-coffee/i18n";
import { Link } from "@/i18n/navigation";
import { getOrder } from "@/lib/store";

/**
 * Payment failure page (batch 9, item 6).
 *
 * Zarinpal's callback redirects here when the customer cancels on the
 * gateway, the payment fails there, or the verification does not
 * succeed. The order stays open (FAILED payment) and the customer can
 * check out again. Copy is inline, like the success page — no
 * dictionary keys were touched for these pages.
 */
const COPY = {
  fa: {
    title: "پرداخت انجام نشد",
    body: "پرداختت کامل نشد. می‌توانی دوباره تسویهٔ حساب را امتحان کنی؛ سفارشت هنوز باز است.",
    orderLabel: "شمارهٔ سفارش",
    totalLabel: "مبلغ سفارش",
    back: "بازگشت به خانه",
  },
  en: {
    title: "Payment didn't go through",
    body: "Your payment didn't complete. You can try checking out again — your order is still open.",
    orderLabel: "Order number",
    totalLabel: "Order total",
    back: "Back home",
  },
} as const;

/**
 * The order number comes from the callback's `?order=` query param, so it
 * is read in a separate async component behind a Suspense boundary —
 * reading searchParams in the page itself would block prerendering.
 *
 * The id is verified server-side (Phase 0 fix): the order number and
 * total render only when the order actually exists. An unknown id
 * falls back to the generic failure copy with no order line.
 * (Exported for tests: an async component under Suspense cannot be
 * awaited by React Testing Library, so tests await this directly.)
 */
export async function OrderLine({
  searchParams,
  locale,
}: {
  searchParams: Promise<{ order?: string }>;
  locale: "fa" | "en";
}) {
  const { orderLabel, totalLabel } = COPY[locale];
  const { order: orderId } = await searchParams;
  if (!orderId) return null;
  const order = await getOrder(orderId);
  if (!order) return null;
  return (
    <>
      <p className="text-muted-foreground">
        {orderLabel}:{" "}
        <span dir="ltr" className="font-mono text-foreground">
          {order.id}
        </span>
      </p>
      <p className="text-muted-foreground">
        {totalLabel}:{" "}
        <span className="text-foreground">{formatToman(order.totalToman, locale)}</span>
      </p>
    </>
  );
}

export default async function PaymentFailedPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ order?: string }>;
}) {
  const { locale } = await params;
  const resolvedLocale = locale === "en" ? "en" : "fa";
  const t = COPY[resolvedLocale];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="flex size-16 items-center justify-center rounded-full bg-destructive text-white">
        <X size={32} aria-hidden="true" />
      </p>
      <h1 className="font-display text-3xl font-bold">{t.title}</h1>
      <p className="max-w-md text-muted-foreground">{t.body}</p>
      <Suspense fallback={null}>
        <OrderLine searchParams={searchParams} locale={resolvedLocale} />
      </Suspense>
      <Link
        href="/"
        className="mt-2 inline-flex items-center rounded-full bg-primary px-5 py-2.5 font-medium text-primary-foreground"
      >
        {t.back}
      </Link>
    </main>
  );
}
