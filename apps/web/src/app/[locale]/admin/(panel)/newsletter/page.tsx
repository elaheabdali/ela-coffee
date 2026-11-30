import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { toFaDigits } from "@ela-coffee/i18n";
import { listSubscribers } from "@/lib/store";
import { formatAdminDate } from "@/components/admin/format";

/**
 * Admin newsletter list (Phase 2): every subscriber with the locale
 * they signed up in and the signup date, newest first, with the
 * total reach at the top.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  return { title: t("newsletter") };
}

async function NewsletterContent({ locale }: { locale: string }) {
  const isFa = locale === "fa";
  const t = await getTranslations("admin");
  const subscribers = await listSubscribers(200);

  if (subscribers.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">{t("emptySubscribers")}</p>
      </div>
    );
  }

  const count = subscribers.length;
  const countText =
    count === 1
      ? t("subscribersOne")
      : t("subscribersCount", { count: isFa ? toFaDigits(count) : String(count) });

  return (
    <>
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {countText}
      </p>
      <ul className="mt-6 flex flex-col gap-3">
        {subscribers.map((subscriber) => (
          <li
            key={subscriber.email}
            data-testid="admin-subscriber-row"
            className="flex flex-wrap items-baseline justify-between gap-3 rounded-[1.75rem] border border-border bg-card px-6 py-4 text-card-foreground shadow-sm"
          >
            <span dir="ltr" className="text-sm font-medium">
              {subscriber.email}
            </span>
            <span className="flex gap-4 text-xs text-muted-foreground">
              <span>{subscriber.locale === "fa" ? t("localeFa") : t("localeEn")}</span>
              <span>{formatAdminDate(subscriber.createdAt, isFa ? "fa" : "en")}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

export default async function AdminNewsletterPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">{t("newsletter")}</h1>
      <div className="mt-8">
        <Suspense fallback={null}>
          <NewsletterContent locale={locale} />
        </Suspense>
      </div>
    </>
  );
}
