import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { listContactMessages } from "@/lib/store";
import { formatAdminDate } from "@/components/admin/format";

/**
 * Admin contact inbox (Phase 2): the newest 100 messages from the
 * public contact form, read-only — replies happen through the
 * visitor's own email/phone, exactly as the form promises.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  return { title: t("messages") };
}

async function MessagesContent({ locale }: { locale: string }) {
  const isFa = locale === "fa";
  const t = await getTranslations("admin");
  const messages = await listContactMessages(100);

  if (messages.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">{t("emptyMessages")}</p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-5">
      {messages.map((message) => (
        <li
          key={message.id}
          data-testid="admin-message-card"
          className="rounded-[1.75rem] border border-border bg-card p-6 text-card-foreground shadow-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="font-display text-xl font-semibold">{message.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatAdminDate(message.createdAt, isFa ? "fa" : "en")}
            </p>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            <span dir="ltr">{message.contact}</span>
          </p>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{message.message}</p>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminMessagesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">{t("messages")}</h1>
      <div className="mt-8">
        <Suspense fallback={null}>
          <MessagesContent locale={locale} />
        </Suspense>
      </div>
    </>
  );
}
