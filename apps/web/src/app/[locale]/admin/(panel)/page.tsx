import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { toFaDigits } from "@ela-coffee/i18n";
import { adminCounts } from "@/lib/store";
import { ORDER_STATUSES } from "@/lib/types";

/**
 * Admin dashboard (Phase 2): the day's counters at a glance — orders
 * per status, reservations waiting for a decision, inbox size and
 * newsletter reach. All numbers come from store.adminCounts(), so
 * the dashboard reads the same data layer as the public site.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  return { title: t("dashboard") };
}

const ORDER_STATUS_KEYS = {
  RECEIVED: "statusReceived",
  PREPARING: "statusPreparing",
  READY: "statusReady",
  DONE: "statusDone",
} as const;

async function DashboardContent({ locale }: { locale: string }) {
  const isFa = locale === "fa";
  const t = await getTranslations("admin");
  const tOrder = await getTranslations("order");
  const counts = await adminCounts();
  const num = (n: number) => (isFa ? toFaDigits(n) : String(n));

  const cards: { label: string; value: number }[] = [
    ...ORDER_STATUSES.map((status) => ({
      label: `${t("orders")} · ${tOrder(ORDER_STATUS_KEYS[status])}`,
      value: counts.ordersByStatus[status],
    })),
    { label: t("pendingReservations"), value: counts.pendingReservations },
    { label: t("totalMessages"), value: counts.messages },
    { label: t("totalSubscribers"), value: counts.subscribers },
  ];

  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <li
          key={card.label}
          className="rounded-[1.75rem] border border-border bg-card p-6 text-card-foreground shadow-sm"
        >
          <p className="text-sm text-muted-foreground">{card.label}</p>
          <p className="mt-2 font-display text-4xl font-semibold">{num(card.value)}</p>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">{t("dashboard")}</h1>
      <div className="mt-8">
        <Suspense fallback={null}>
          <DashboardContent locale={locale} />
        </Suspense>
      </div>
    </>
  );
}
