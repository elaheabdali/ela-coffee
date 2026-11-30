import { Star } from "lucide-react";

/**
 * Star row (Phase 3): five stars, filled up to the (rounded) value.
 * Used for the aggregate near the product title, each review in the
 * list, and — interactively, with buttons — the review form.
 */
export function Stars({
  value,
  className = "size-4",
}: {
  /** 0–5; fractional values round to the nearest whole star. */
  value: number;
  className?: string;
}) {
  const filled = Math.round(value);
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${className} ${star <= filled ? "fill-primary text-primary" : "text-muted-foreground"}`}
        />
      ))}
    </span>
  );
}
