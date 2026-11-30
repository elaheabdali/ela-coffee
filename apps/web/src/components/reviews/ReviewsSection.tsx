import { getTranslations } from "next-intl/server";
import { toFaDigits } from "@ela-coffee/i18n";
import type { Drink } from "@/data/flavours";
import { getSessionCustomer } from "@/lib/customer-auth";
import {
  customerHasPurchasedDrink,
  getCustomerReview,
  listReviewsByDrink,
  reviewAggregate,
} from "@/lib/store";
import { Link } from "@/i18n/navigation";
import { formatAdminDate } from "@/components/admin/format";
import { ReviewForm } from "./ReviewForm";
import { Stars } from "./Stars";

/**
 * Product reviews (Phase 3): the aggregate, the latest reviews, and
 * the write/edit form — with the verified-purchase rule mirrored for
 * display (the API re-checks it on submit):
 * - signed out → a sign-in prompt;
 * - signed in, never paid for this drink → an explanatory note;
 * - signed in and eligible → the form (prefilled with their
 *   existing review when they have one).
 */

function formatAverage(average: number, isFa: boolean): string {
  const text = new Intl.NumberFormat(isFa ? "fa-IR" : "en-US", {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  }).format(average);
  return text;
}

function countText(
  t: Awaited<ReturnType<typeof getTranslations<"reviews">>>,
  count: number,
  isFa: boolean,
): string {
  if (count === 1) return t("countOne");
  return t("countLabel", { count: isFa ? toFaDigits(count) : String(count) });
}

/** Compact aggregate shown next to the product title (count > 0 only). */
export async function ProductRatingBadge({
  drink,
  locale,
}: {
  drink: Drink;
  locale: string;
}) {
  const isFa = locale === "fa";
  const t = await getTranslations("reviews");
  const aggregate = await reviewAggregate(drink.id);
  if (aggregate.count === 0) return null;

  return (
    <a
      href="#reviews"
      className="mt-3 inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Stars value={aggregate.average} />
      <span className="font-semibold text-foreground">{formatAverage(aggregate.average, isFa)}</span>
      <span>· {countText(t, aggregate.count, isFa)}</span>
    </a>
  );
}

export async function ReviewsSection({ drink, locale }: { drink: Drink; locale: string }) {
  const isFa = locale === "fa";
  const t = await getTranslations("reviews");

  const [aggregate, reviews, customer] = await Promise.all([
    reviewAggregate(drink.id),
    listReviewsByDrink(drink.id, 20),
    getSessionCustomer(),
  ]);
  const eligible = customer
    ? await customerHasPurchasedDrink(customer.id, drink.id)
    : false;
  const ownReview =
    customer && eligible ? await getCustomerReview(customer.id, drink.id) : null;

  return (
    <section id="reviews" className="mt-16 scroll-mt-32">
      <h2 className="font-display text-3xl font-semibold tracking-[-0.02em]">{t("title")}</h2>

      {aggregate.count > 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Stars value={aggregate.average} />
          <span className="font-semibold text-foreground">
            {formatAverage(aggregate.average, isFa)}
          </span>
          <span>· {countText(t, aggregate.count, isFa)}</span>
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{t("emptyReviews")}</p>
      )}

      {reviews.length > 0 ? (
        <ul className="mt-6 flex flex-col gap-4">
          {reviews.map((review) => (
            <li
              key={review.id}
              data-testid="review-card"
              className="rounded-[1.75rem] border border-border bg-card p-5 text-card-foreground shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold">{review.customerName ?? t("customerFallback")}</span>
                <Stars value={review.rating} className="size-3.5" />
                <span className="text-xs text-muted-foreground">
                  {formatAdminDate(review.createdAt, isFa ? "fa" : "en")}
                </span>
              </div>
              {review.body ? (
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{review.body}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-8 rounded-[1.75rem] border border-border bg-card p-6 text-card-foreground shadow-sm">
        {customer === null ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted-foreground">{t("signInPrompt")}</p>
            <Link
              href="/account/login"
              className="inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t("signInLink")}
            </Link>
          </div>
        ) : !eligible ? (
          <p className="text-sm leading-relaxed text-muted-foreground">{t("notEligible")}</p>
        ) : (
          <>
            <h3 className="font-display text-xl font-semibold">
              {ownReview ? t("editTitle") : t("writeTitle")}
            </h3>
            <div className="mt-4">
              <ReviewForm
                drinkId={drink.id}
                initialRating={ownReview?.rating ?? 0}
                initialBody={ownReview?.body ?? ""}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
