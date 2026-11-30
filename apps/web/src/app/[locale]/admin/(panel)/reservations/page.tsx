import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { formatJalali, toFaDigits } from "@ela-coffee/i18n";
import { listReservations } from "@/lib/store";
import { RESERVATION_STATUSES, type ReservationStatus } from "@/lib/types";
import { formatAdminDate } from "@/components/admin/format";
import { StatusSelect, type StatusOption } from "@/components/admin/StatusSelect";

/**
 * Admin reservations (Phase 2): the newest 100 bookings with a
 * free-moving status picker (PENDING / CONFIRMED / CANCELLED) — a
 * cancellation can be undone when the guest calls back, so unlike
 * orders there is no forward-only rule here.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  return { title: t("reservations") };
}

const RESERVATION_STATUS_KEYS: Record<
  ReservationStatus,
  "reservationStatusPending" | "reservationStatusConfirmed" | "reservationStatusCancelled"
> = {
  PENDING: "reservationStatusPending",
  CONFIRMED: "reservationStatusConfirmed",
  CANCELLED: "reservationStatusCancelled",
};

async function ReservationsContent({ locale }: { locale: string }) {
  const isFa = locale === "fa";
  const t = await getTranslations("admin");
  const num = (n: number) => (isFa ? toFaDigits(n) : String(n));
  const reservations = await listReservations(100);

  if (reservations.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">{t("emptyReservations")}</p>
      </div>
    );
  }

  const statusOptions: StatusOption[] = RESERVATION_STATUSES.map((status) => ({
    value: status,
    label: t(RESERVATION_STATUS_KEYS[status]),
  }));

  return (
    <ul className="flex flex-col gap-5">
      {reservations.map((reservation) => (
        <li
          key={reservation.id}
          data-testid="admin-reservation-card"
          className="rounded-[1.75rem] border border-border bg-card p-6 text-card-foreground shadow-sm"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="font-display text-xl font-semibold">{reservation.name}</p>
              <p className="text-sm text-muted-foreground">
                <span dir="ltr">{isFa ? toFaDigits(reservation.phone) : reservation.phone}</span>
                {" · "}
                {formatJalali(new Date(reservation.date), isFa ? "fa" : "en")}
                {" · "}
                {t("guestsCount", { count: num(reservation.guests) })}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatAdminDate(reservation.createdAt, isFa ? "fa" : "en")}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-muted-foreground">{t("status")}</span>
              <StatusSelect
                endpoint={`/api/admin/reservations/${reservation.id}`}
                current={reservation.status}
                options={statusOptions}
                label={`${t("status")} — ${reservation.name}`}
                updatedText={t("statusUpdated")}
                errorText={t("statusUpdateError")}
                testId="reservation-status-select"
              />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminReservationsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">{t("reservations")}</h1>
      <div className="mt-8">
        <Suspense fallback={null}>
          <ReservationsContent locale={locale} />
        </Suspense>
      </div>
    </>
  );
}
