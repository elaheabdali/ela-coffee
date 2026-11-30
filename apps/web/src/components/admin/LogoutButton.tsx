"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";

/**
 * Admin logout (Phase 2): clears the session cookie through the API,
 * then returns to the login page. Even if the request fails the
 * cookie is httpOnly — the navigation still happens, and the panel
 * layout will bounce any stale session back to login on its own.
 */
export function LogoutButton() {
  const t = useTranslations("admin");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onLogout() {
    setPending(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // Navigation below is the visible outcome either way.
    }
    router.push("/admin/login");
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
