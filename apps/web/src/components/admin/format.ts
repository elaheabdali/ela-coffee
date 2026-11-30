/**
 * Admin date display (Phase 2): Jalali calendar date (the same
 * formatJalali the reservation form uses, so the panel and the
 * customer UI agree) plus a wall-clock time in the shop's timezone.
 */
import { formatJalali } from "@ela-coffee/i18n";

export function formatAdminDate(iso: string, locale: "fa" | "en"): string {
  const date = new Date(iso);
  const day = formatJalali(date, locale);
  const time = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Tehran",
  }).format(date);
  return `${day} · ${time}`;
}
