"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

/**
 * Admin section tabs (Phase 2). usePathname from next-intl is
 * locale-less ("/admin/orders"), so tab matching compares against
 * the locale-less hrefs directly.
 */
const TABS = [
  { href: "/admin", key: "dashboard" },
  { href: "/admin/orders", key: "orders" },
  { href: "/admin/reservations", key: "reservations" },
  { href: "/admin/messages", key: "messages" },
  { href: "/admin/newsletter", key: "newsletter" },
] as const;

export function AdminNav() {
  const t = useTranslations("admin");
  const pathname = usePathname();

  return (
    <nav aria-label={t("title")} className="flex flex-wrap gap-1.5">
      {TABS.map((tab) => {
        const active =
          tab.href === "/admin"
            ? pathname === "/admin"
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                : "rounded-full border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            }
          >
            {t(tab.key)}
          </Link>
        );
      })}
    </nav>
  );
}
