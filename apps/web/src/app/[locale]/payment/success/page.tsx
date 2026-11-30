import { Suspense } from "react";
import { Check, CircleHelp } from "lucide-react";
import { formatToman } from "@ela-coffee/i18n";
import { Link } from "@/i18n/navigation";
import { OrderStatus } from "@/components/OrderStatus";
import { getOrder } from "@/lib/store";

/**
 * Payment success page (batch 9, item 6).
 *
 * Zarinpal's callback redirects here after the payment is verified
 * and the order is marked PAID. The copy is inline (not a dictionary
 * key): these pages sit outside the checkout flow and were added
 * without touching the dictionaries.
 *
 * The success state is earned, not assumed (Phase 0 fix): the order
 * named by `?order=` is looked up server-side and the checkmark copy
 * renders only when the order exists AND its payment status is PAID.
 * A direct visit, an unknown id, or an unpaid order gets a neutral
 * "couldn't confirm" state instead — never the success copy.
 */
const COPY = {
  fa: {
    title: "پرداخت انجام شد",
    body: "سفارشت ثبت شد و پرداختت با موفقیت انجام شد. به‌زودی آماده‌اش می‌کنیم.",
    orderLabel: "شمارهٔ سفارش",
    totalLabel: "مبلغ پرداخت‌شده",
    unconfirmedTitle: "پرداختت را نتوانستیم تأیید کنیم",
    unconfirmedBody:
      "برای این پیوند، سفارش پرداخت‌شده‌ای پیدا نکردیم. اگر همین حالا پرداختی انجام داده‌ای و مبلغ از حسابت کم شده است، چند دقیقه صبر کن و دوباره این صفحه را باز کن؛ اگر باز هم تأیید نشد، با ما در تماس باش.",
    back: "بازگشت به خانه",
  },
  en: {
    title: "Payment successful",
    body: "Your order is in and paid. We'll start making it right away.",
    orderLabel: "Order number",
    totalLabel: "Amount paid",
    unconfirmedTitle: "We couldn't confirm this payment",
    unconfirmedBody:
      "We couldn't find a paid order for this link. If you just completed a payment and the amount left your account, give it a few minutes and open this page again; if it still doesn't confirm, please contact us.",
    back: "Back home",
  },
} as const;

/**
 * The order number comes from the callback's `?order=` query param, so it
 * is read in a separate async component behind a Suspense boundary —
 * reading searchParams in the page itself would block prerendering.
 * The server-side order lookup happens here for the same reason.
 * (Exported for tests: an async component under Suspense cannot be
 * awaited by React Testing Library, so tests await this directly.)
 */
export async function PaymentResult({
  searchParams,
  locale,
}: {
  searchParams: Promise<{ order?: string }>;
  locale: "fa" | "en";
}) {
  const t = COPY[locale];
  const { order: orderId } = await searchParams;
  const order = orderId ? await getOrder(orderId) : null;

  if (!order || order.payment !== "PAID") {
    return (
      <>
        <p className="flex size-16 items-center justify-center rounded-full bg-muted text-foreground">
          <CircleHelp size={32} aria-hidden="true" />
        </p>
        <h1 className="font-display text-3xl font-bold">{t.unconfirmedTitle}</h1>
        <p className="max-w-md text-muted-foreground">{t.unconfirmedBody}</p>
      </>
    );
  }

  return (
    <>
      <p className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check size={32} aria-hidden="true" />
      </p>
      <h1 className="font-display text-3xl font-bold">{t.title}</h1>
      <p className="max-w-md text-muted-foreground">{t.body}</p>
      <p className="text-muted-foreground">
        {t.orderLabel}:{" "}
        <span dir="ltr" className="font-mono text-foreground">
          {order.id}
        </span>
      </p>
      <p className="text-muted-foreground">
        {t.totalLabel}:{" "}
        <span className="text-foreground">{formatToman(order.totalToman, locale)}</span>
      </p>
      {/* Live order tracking (architecture §5): the drawer tracking
          view is no longer on the checkout path — the customer pays
          on the gateway first — so the success page carries the
          tracker instead. */}
      <div className="mt-4 w-full max-w-md text-start">
        <OrderStatus orderId={order.id} clearBagWhenPaid />
      </div>
    </>
  );
}

export default async function PaymentSuccessPage({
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
      <Suspense fallback={null}>
        <PaymentResult searchParams={searchParams} locale={resolvedLocale} />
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
