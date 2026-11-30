import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getAdminSession, isAdminConfigured } from "@/lib/admin-auth";
import { redirect } from "@/i18n/navigation";
import { LoginForm } from "@/components/admin/LoginForm";

/**
 * Admin login (Phase 2) — deliberately OUTSIDE the (panel) route
 * group, so the guarded layout never wraps it. Three states:
 * - admin disabled (no ADMIN_PASSWORD): an explanatory notice, no form;
 * - already signed in: straight to the dashboard;
 * - otherwise: the password form.
 *
 * Cache Components: the session/config checks are request-time data,
 * so they run inside <Suspense>; the card shell prerenders.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  return { title: t("loginTitle") };
}

async function LoginContent({ locale }: { locale: string }) {
  const t = await getTranslations("admin");

  if (!isAdminConfigured()) {
    return (
      <div className="flex flex-col gap-3 text-center">
        <h1 className="font-display text-3xl font-semibold">{t("notConfiguredTitle")}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("notConfiguredBody")}</p>
      </div>
    );
  }

  const session = await getAdminSession();
  if (session) {
    redirect({ href: "/admin", locale: locale as "fa" | "en" });
  }

  return (
    <>
      <div className="flex flex-col gap-2 text-center">
        <h1 className="font-display text-3xl font-semibold">{t("loginTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("loginBody")}</p>
      </div>
      <LoginForm />
    </>
  );
}

export default async function AdminLoginPage({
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
