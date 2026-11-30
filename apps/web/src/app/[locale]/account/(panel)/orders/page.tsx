import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { formatToman, toFaDigits } from "@ela-coffee/i18n";
import { getSessionCustomer } from "@/lib/customer-auth";
import { getDrinks, listOrdersByCustomer } from "@/lib/store";
import type { OrderDTO, PaymentStatus } from "@/lib/types";
import { optionsSummary, type DrinkOptions } from "@/lib/variants";
import { Link } from "@/i18n/navigation";
import { formatAdminDate } from "@/components/admin/format";

/**
 * Order history (Phase 3): the signed-in customer's own orders,
 * newest first — items with their variant summaries, totals, payment
 * state and live status. Each card links to the existing order
 * tracker (the payment success page carries the live OrderStatus
 * view for paid orders). Only orders placed while signed in belong
 * to the account; guest orders stay anonymous by design.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("account");
  return { title: t("ordersTitle") };
}

const ORDER_STATUS_KEYS = {
  RECEIVED: "statusReceived",
  PREPARING: "statusPreparing",
  READY: "statusReady",
  DONE: "statusDone",
} as const;

const PAYMENT_KEYS: Record<PaymentStatus, "paymentPaid" | "paymentPending" | "paymentFailed"> = {
  PAID: "paymentPaid",
  PENDING: "paymentPending",
  FAILED: "paymentFailed",
};

function parseOptions(optionsJson: string | null | undefined): DrinkOptions | undefined {
  if (!optionsJson) return undefined;
  try {
    const parsed: unknown = JSON.parse(optionsJson);
    return parsed && typeof parsed === "object" ? (parsed as DrinkOptions) : undefined;
  } catch {
    return undefined;
  }
}

function paymentBadgeClass(payment: PaymentStatus): string {
  if (payment === "PAID") return "bg-primary text-primary-foreground";
  if (payment === "FAILED") return "bg-destructive text-white";
  return "bg-secondary text-secondary-foreground ring-1 ring-border";
}

async function OrdersContent({ locale }: { locale: string }) {
  const isFa = locale === "fa";
  const t = await getTranslations("account");
  const tOrder = await getTranslations("order");
  const num = (n: number) => (isFa ? toFaDigits(n) : String(n));

  const customer = await getSessionCustomer();
  if (!customer) return null;
  const [orders, drinks] = await Promise.all([listOrdersByCustomer(customer.id, 50), getDrinks()]);
  const drinkById = new Map(drinks.map((d) => [d.id, d]));

  if (orders.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">{t("emptyOrders")}</p>
        <Link
          href="/shop"
          className="mt-4 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t("shopNow")}
        </Link>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-5">
      {orders.map((order: OrderDTO) => (
        <li
          key={order.id}
          data-testid="account-order-card"
          className="rounded-[1.75rem] border border-border bg-card p-6 text-card-foreground shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="font-display text-xl font-semibold">
                {t("orderNumber")}{" "}
                <span dir="ltr" className="font-mono text-base">
                  {order.id.slice(0, 8)}
                </span>
              </p>
              <p className="text-sm text-muted-foreground">
                {formatAdminDate(order.createdAt, isFa ? "fa" : "en")}
              </p>
              <p className="text-sm font-medium">{tOrder(ORDER_STATUS_KEYS[order.status])}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${paymentBadgeClass(order.payment)}`}
            >
              {t(PAYMENT_KEYS[order.payment])}
            </span>
          </div>

          <ul className="mt-4 flex flex-col gap-1.5 border-t border-border pt-4">
            {order.items.map((item) => {
              const drink = drinkById.get(item.drinkId);
              const name = drink ? (isFa ? drink.nameFa : drink.nameEn) : item.drinkId;
              const summary = drink
                ? optionsSummary(drink.brand, parseOptions(item.optionsJson), isFa ? "fa" : "en")
                : "";
              return (
                <li key={item.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-medium">{name}</span>
                  <span className="text-muted-foreground">× {num(item.qty)}</span>
                  {summary ? <span className="text-muted-foreground">· {summary}</span> : null}
                  <span className="ms-auto text-muted-foreground">
                    {formatToman(item.priceToman * item.qty, isFa ? "fa" : "en")}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
            <p className="text-sm">
              <span className="text-muted-foreground">{t("total")}: </span>
              <span className="font-semibold">
                {formatToman(order.totalToman, isFa ? "fa" : "en")}
              </span>
            </p>
            <Link
              href={`/payment/success?order=${order.id}`}
              className="inline-flex rounded-full border border-border px-4 py-2 text-sm font-medium transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t("trackOrder")}
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function AccountOrdersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("account");

  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">{t("ordersTitle")}</h1>
      <div className="mt-8">
        <Suspense fallback={null}>
          <OrdersContent locale={locale} />
        </Suspense>
      </div>
    </>
  );
}
