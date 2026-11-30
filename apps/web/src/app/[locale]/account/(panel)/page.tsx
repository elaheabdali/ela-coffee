import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { toFaDigits } from "@ela-coffee/i18n";
import { getSessionCustomer } from "@/lib/customer-auth";
import { ProfileForm } from "@/components/account/ProfileForm";

/**
 * Account dashboard (Phase 3): the profile at a glance — the phone
 * (the account identity, read-only) and the editable display name.
 * The (panel) layout has already gated the session; a customer row
 * that vanished mid-session simply renders nothing.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("account");
  return { title: t("title") };
}

async function ProfileContent({ locale }: { locale: string }) {
  const isFa = locale === "fa";
  const t = await getTranslations("account");
  const customer = await getSessionCustomer();
  if (!customer) return null;

  return (
    <div className="max-w-xl rounded-[1.75rem] border border-border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">{t("phoneLabel")}</span>
        <p dir="ltr" className="text-start text-sm text-muted-foreground">
          {isFa ? toFaDigits(customer.phone) : customer.phone}
        </p>
      </div>
      <div className="mt-6 border-t border-border pt-6">
        <ProfileForm initialName={customer.name ?? ""} />
      </div>
    </div>
  );
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("account");

  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">{t("profile")}</h1>
      <div className="mt-8">
        <Suspense fallback={null}>
          <ProfileContent locale={locale} />
        </Suspense>
      </div>
    </>
  );
}
