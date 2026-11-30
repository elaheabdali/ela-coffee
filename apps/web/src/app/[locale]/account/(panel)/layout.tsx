import type { ReactNode } from "react";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { Link, redirect } from "@/i18n/navigation";
import { AccountLogoutButton } from "@/components/account/LogoutButton";

/**
 * Account shell (Phase 3) — wraps only the (panel) route group; the
 * login page lives outside it and stays reachable. Mirrors the admin
 * panel's gate: the session check runs in a <Suspense>-wrapped
 * component (Cache Components: cookies() is request-time data), and
 * children render only after it passes, so a signed-out visitor is
 * redirected to the login page before any account markup is produced.
 */
async function AccountGate({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const session = await getCustomerSession();
  if (!session) {
    redirect({ href: "/account/login", locale: locale as "fa" | "en" });
  }

  const t = await getTranslations("account");
  const tabClass =
    "rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-4 px-5 py-5 sm:px-12 lg:px-16">
          <p className="font-display text-2xl font-semibold tracking-[-0.02em]">{t("title")}</p>
          <nav aria-label={t("title")} className="flex flex-1 flex-wrap items-center gap-1">
            <Link href="/account" className={tabClass}>
              {t("profile")}
            </Link>
            <Link href="/account/orders" className={tabClass}>
              {t("orders")}
            </Link>
            <Link href="/shop" className={tabClass}>
              {t("shopNow")}
            </Link>
          </nav>
          <AccountLogoutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-12 lg:px-16">{children}</main>
    </div>
  );
}

export default function AccountLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <AccountGate params={params}>{children}</AccountGate>
    </Suspense>
  );
}
