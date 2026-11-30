import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCustomerSession, isCustomerAuthConfigured } from "@/lib/customer-auth";
import { redirect } from "@/i18n/navigation";
import { LoginForm } from "@/components/account/LoginForm";

/**
 * Customer sign-in (Phase 3) — deliberately OUTSIDE the (panel)
 * route group, so the guarded layout never wraps it. Three states,
 * mirroring the admin login:
 * - auth disabled (no ADMIN_PASSWORD): an explanatory notice, no form;
 * - already signed in: straight to the account dashboard;
 * - otherwise: the two-step phone → code form.
 *
 * Cache Components: the session/config checks are request-time
 * data, so they run inside <Suspense>; the card shell prerenders.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("account");
  return { title: t("signInTitle") };
}

async function LoginContent({ locale }: { locale: string }) {
  const t = await getTranslations("account");

  if (!isCustomerAuthConfigured()) {
    return (
      <div className="flex flex-col gap-3 text-center">
        <h1 className="font-display text-3xl font-semibold">{t("notConfiguredTitle")}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("notConfiguredBody")}</p>
      </div>
    );
  }

  const session = await getCustomerSession();
  if (session) {
    redirect({ href: "/account", locale: locale as "fa" | "en" });
  }

  return (
    <>
      <div className="flex flex-col gap-2 text-center">
        <h1 className="font-display text-3xl font-semibold">{t("signInTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("signInBody")}</p>
      </div>
      <LoginForm />
    </>
  );
}

export default async function AccountLoginPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-16">
      <div className="flex flex-col gap-6 rounded-[1.75rem] border border-border bg-card p-8 text-card-foreground shadow-sm">
        <Suspense fallback={null}>
          <LoginContent locale={locale} />
        </Suspense>
      </div>
    </main>
  );
}
