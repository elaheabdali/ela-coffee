"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";

/**
 * Customer sign-out (Phase 3): clears the session cookie through the
 * API, then returns to the sign-in page. Mirrors the admin logout —
 * even if the request fails the navigation still happens, and the
 * account layout bounces any stale session back to login on its own.
 */
export function AccountLogoutButton() {
  const t = useTranslations("account");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onLogout() {
    setPending(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Navigation below is the visible outcome either way.
    }
    router.push("/account/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={() => void onLogout()}
      disabled={pending}
      className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60"
    >
      <LogOut aria-hidden className="size-4" />
      {t("logout")}
    </button>
  );
}
