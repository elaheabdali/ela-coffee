"use client";

import { CircleUserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCustomer } from "./useCustomer";

/**
 * Header account link (Phase 3): points at the sign-in page while
 * signed out and at the account dashboard once /api/auth/me answers
 * with a customer — the label switches with it ("Sign in" → "Your
 * account"). Rendered in the scrolled header pill; the menu drawer
 * renders its own entry from the same useCustomer hook.
 */
export function AccountLink({ className = "" }: { className?: string }) {
  const t = useTranslations("account");
  const { customer } = useCustomer();

  return (
    <Link
      href={customer ? "/account" : "/account/login"}
      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-cream/70 transition-[scale,color,background-color] hover:bg-cream/[0.07] hover:text-cream active:scale-95 focus-visible:outline-2 focus-visible:outline-crema ${className}`}
    >
      <CircleUserRound size={16} aria-hidden="true" />
      {customer ? t("title") : t("signIn")}
    </Link>
  );
}
