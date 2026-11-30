import type { ReactNode } from "react";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getAdminSession } from "@/lib/admin-auth";
import { redirect } from "@/i18n/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { LogoutButton } from "@/components/admin/LogoutButton";

/**
 * Admin panel shell (Phase 2) — wraps only the (panel) route group;
 * the login page lives outside it and stays reachable.
 *
 * The session check runs in a <Suspense>-wrapped gate (Cache
 * Components: cookies() is request-time data). Children render only
 * after the gate passes, so a logged-out visitor is redirected to
 * the login page before any panel markup is produced.
 */
async function PanelGate({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const session = await getAdminSession();
  if (!session) {
    redirect({ href: "/admin/login", locale: locale as "fa" | "en" });
  }

  const t = await getTranslations("admin");

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-4 px-5 py-5 sm:px-12 lg:px-16">
          <p className="font-display text-2xl font-semibold tracking-[-0.02em]">{t("title")}</p>
          <div className="flex-1">
            <AdminNav />
          </div>
          <LogoutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-12 lg:px-16">{children}</main>
    </div>
  );
}

export default function PanelLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <PanelGate params={params}>{children}</PanelGate>
    </Suspense>
  );
}
