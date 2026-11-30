import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { formatToman, toFaDigits } from "@ela-coffee/i18n";
import { getDrinks, listOrders } from "@/lib/store";
import { ORDER_STATUSES, type OrderDTO, type PaymentStatus } from "@/lib/types";
import { optionsSummary, type DrinkOptions } from "@/lib/variants";
import { formatAdminDate } from "@/components/admin/format";
import { StatusSelect, type StatusOption } from "@/components/admin/StatusSelect";

/**
 * Admin orders (Phase 2): the newest 100 orders with items (variant
 * summaries included), totals and payment state — and the status
 * picker that drives the customer's live tracker. Statuses already
 * passed are disabled in the picker: the API only moves orders
 * forward, and the UI says so instead of offering a move it would
 * reject.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  return { title: t("orders") };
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
  const t = await getTranslations("admin");
  const tOrder = await getTranslations("order");
  const num = (n: number) => (isFa ? toFaDigits(n) : String(n));

  const [orders, drinks] = await Promise.all([listOrders(100), getDrinks()]);
  const drinkById = new Map(drinks.map((d) => [d.id, d]));

  if (orders.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">{t("emptyOrders")}</p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-5">
      {orders.map((order: OrderDTO) => {
        const currentIndex = ORDER_STATUSES.indexOf(order.status);
        const statusOptions: StatusOption[] = ORDER_STATUSES.map((status, index) => ({
          value: status,
          label: tOrder(ORDER_STATUS_KEYS[status]),
          disabled: index < currentIndex,
        }));
        return (
          <li
            key={order.id}
            data-testid="admin-order-card"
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
                <p className="text-sm">
                  {order.customerName} ·{" "}
                  <span dir="ltr">{isFa ? toFaDigits(order.phone) : order.phone}</span>
                </p>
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

            <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-border pt-4">
              <p className="text-sm">
                <span className="text-muted-foreground">{t("total")}: </span>
                <span className="font-semibold">
                  {formatToman(order.totalToman, isFa ? "fa" : "en")}
                </span>
              </p>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted-foreground">{t("status")}</span>
                <StatusSelect
                  endpoint={`/api/admin/orders/${order.id}`}
                  current={order.status}
                  options={statusOptions}
                  label={`${t("status")} — ${order.id.slice(0, 8)}`}
                  updatedText={t("statusUpdated")}
                  errorText={t("statusUpdateError")}
                  testId="order-status-select"
                />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default async function AdminOrdersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">{t("orders")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{t("liveNote")}</p>
      <div className="mt-8">
        <Suspense fallback={null}>
          <OrdersContent locale={locale} />
        </Suspense>
      </div>
    </>
  );
}
