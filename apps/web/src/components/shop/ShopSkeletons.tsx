import { Coffee } from "lucide-react";

/**
 * Streaming skeletons for the shop segment (Phase 1 QA fix, round 2).
 *
 * The shop and product pages stream their content behind <Suspense>.
 * With a null fallback the initial document was only header + footer,
 * so on a client navigation the browser clamped the preserved scroll
 * offset to that short shell and painted the footer before the real
 * content arrived. These skeletons mirror the real layouts (toolbar
 * + card grid / breadcrumb + two-column hero) at realistic heights,
 * so the shell occupies real space and the first paint is already
 * the shape of the page. Server components — no client JS.
 *
 * Image blocks reuse the DrinkImage placeholder gradient + icon so
 * the loading state reads as one intentional design.
 */
const IMAGE_PLACEHOLDER =
  "bg-gradient-to-br from-[#4a2e1b] to-[#2b1a10]";

function SkeletonImageBlock({ className = "" }: { className?: string }) {
  return (
    <div
      className={`relative aspect-[4/5] overflow-hidden ${IMAGE_PLACEHOLDER} ${className}`}
    >
      <div className="absolute inset-0 flex items-center justify-center">
        <Coffee size={40} strokeWidth={1.5} className="text-[#f3e6cf]/40" />
      </div>
    </div>
  );
}

/** Fallback for the shop grid page: toolbar + results line + cards. */
export function ShopGridSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="h-11 flex-1 rounded-full bg-muted sm:min-w-56" />
        <div className="h-11 w-64 max-w-full rounded-full bg-muted" />
        <div className="h-11 w-44 rounded-full bg-muted" />
      </div>

      <div className="mt-6 h-4 w-36 rounded bg-muted" />

      <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li
            key={i}
            className="overflow-hidden rounded-[1.75rem] border border-border bg-card"
          >
            <SkeletonImageBlock />
            <div className="p-5">
              <div className="h-7 w-2/3 rounded bg-muted" />
              <div className="mt-3 h-4 w-full rounded bg-muted" />
              <div className="mt-2 h-4 w-4/5 rounded bg-muted" />
              <div className="mt-4 flex flex-wrap gap-1.5">
                <div className="h-7 w-16 rounded-full bg-muted" />
                <div className="h-7 w-20 rounded-full bg-muted" />
                <div className="h-7 w-14 rounded-full bg-muted" />
              </div>
              <div className="flex items-center justify-between pt-5">
                <div className="h-6 w-20 rounded bg-muted" />
                <div className="h-10 w-28 rounded-full bg-muted" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Fallback for the product page: breadcrumb + two-column hero. */
export function ProductSkeleton() {
  return (
    <main
      aria-hidden="true"
      className="mx-auto min-h-svh w-full max-w-7xl animate-pulse px-5 pb-20 pt-28 sm:px-12 sm:pt-32 lg:px-16"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="h-4 w-12 rounded bg-muted" />
        <span className="text-muted-foreground">/</span>
        <div className="h-4 w-12 rounded bg-muted" />
        <span className="text-muted-foreground">/</span>
        <div className="h-4 w-28 rounded bg-muted" />
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <SkeletonImageBlock className="rounded-[1.75rem]" />
        <div>
          <div className="h-12 w-3/4 rounded bg-muted" />
          <div className="mt-4 h-4 w-full rounded bg-muted" />
          <div className="mt-2 h-4 w-5/6 rounded bg-muted" />
          <div className="mt-5 flex flex-wrap gap-1.5">
            <div className="h-7 w-16 rounded-full bg-muted" />
            <div className="h-7 w-20 rounded-full bg-muted" />
            <div className="h-7 w-14 rounded-full bg-muted" />
          </div>
          <div className="mt-8 border-t border-border pt-6">
            <div className="h-10 w-40 rounded bg-muted" />
            <div className="mt-4 flex gap-2">
              <div className="h-11 w-24 rounded-full bg-muted" />
              <div className="h-11 w-24 rounded-full bg-muted" />
              <div className="h-11 w-24 rounded-full bg-muted" />
            </div>
            <div className="mt-6 flex items-center gap-4">
              <div className="h-12 w-32 rounded-full bg-muted" />
              <div className="h-12 flex-1 rounded-full bg-muted" />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
