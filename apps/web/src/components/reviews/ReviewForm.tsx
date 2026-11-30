"use client";

import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";

/**
 * Review form (Phase 3): rendered by the product page ONLY for a
 * signed-in customer the server has verified as a buyer of this
 * drink — and the API re-checks eligibility on submit, so this form
 * is a courtesy, not the gate. Posting again edits the same review
 * (one per customer per drink).
 */
export function ReviewForm({
  drinkId,
  initialRating,
  initialBody,
}: {
  drinkId: string;
  initialRating: number;
  initialBody: string;
}) {
  const t = useTranslations("reviews");
  const router = useRouter();
  const [rating, setRating] = useState(initialRating);
  const [body, setBody] = useState(initialBody);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    if (rating < 1) {
      setError(t("submitError"));
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drinkId, rating, body: body.trim() ? body : undefined }),
      });
      if (!response.ok) throw new Error(`Review save failed: ${response.status}`);
      setSaved(true);
      router.refresh();
    } catch {
      setError(t("submitError"));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
      <fieldset>
        <legend className="text-sm font-semibold">{t("ratingLabel")}</legend>
        <div className="mt-2 flex items-center gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((value) => (
            <label
              key={value}
              className="cursor-pointer rounded-full p-1 focus-within:outline-2 focus-within:outline-ring"
            >
              <input
                type="radio"
                name="review-rating"
                value={value}
                checked={rating === value}
                onChange={() => setRating(value)}
                className="sr-only"
                aria-label={t("starLabel", { count: value })}
              />
              <Star
                aria-hidden="true"
                className={`size-7 ${value <= rating ? "fill-primary text-primary" : "text-muted-foreground"}`}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="review-body" className="text-sm font-semibold">
          {t("bodyLabel")}
        </label>
        <textarea
          id="review-body"
          name="body"
          rows={3}
          maxLength={500}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={t("bodyPlaceholder")}
          className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-60"
        >
          {pending ? t("submitting") : t("submit")}
        </button>
        {saved ? <p className="text-sm font-medium text-muted-foreground">{t("savedNote")}</p> : null}
      </div>
    </form>
  );
}
