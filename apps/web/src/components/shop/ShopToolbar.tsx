"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BrandFilter, ShopSort } from "@/lib/shop-filter";

export interface ShopToolbarProps {
  initialQ: string;
  initialBrand: BrandFilter;
  initialSort: ShopSort;
}

const BRAND_OPTIONS: {
  value: BrandFilter;
  labelKey: "brandAll" | "brandCoffee" | "brandMatcha";
}[] = [
  { value: "all", labelKey: "brandAll" },
  { value: "ela", labelKey: "brandCoffee" },
  { value: "midori", labelKey: "brandMatcha" },
];

const SORT_OPTIONS: { value: ShopSort; labelKey: string }[] = [
  { value: "featured", labelKey: "sortFeatured" },
  { value: "price-asc", labelKey: "sortPriceAsc" },
  { value: "price-desc", labelKey: "sortPriceDesc" },
  { value: "name", labelKey: "sortName" },
];

/**
 * Shop toolbar (Phase 1): search + brand segmented control + sort.
 * Every change is written back to the URL with router.replace, so
 * shop views are shareable and the back button walks the filter
 * history. The server page re-renders from searchParams — this
 * component only owns the input state.
 */
export function ShopToolbar({ initialQ, initialBrand, initialSort }: ShopToolbarProps) {
  const t = useTranslations("shop");
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(initialQ);
  const [brand, setBrand] = useState<BrandFilter>(initialBrand);
  const [sort, setSort] = useState<ShopSort>(initialSort);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (brand !== "all") params.set("brand", brand);
      if (sort !== "featured") params.set("sort", sort);
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [q, brand, sort, pathname, router]);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <label className="relative flex-1 sm:min-w-56">
        <span className="sr-only">{t("searchLabel")}</span>
        <Search
          size={18}
          aria-hidden="true"
          className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={t("searchPlaceholder")}
          data-testid="shop-search"
          className="w-full rounded-full border border-input bg-background py-2.5 pe-4 ps-11 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
        />
      </label>
      <div
        role="group"
        aria-label={t("title")}
        className="inline-flex rounded-full border border-border bg-secondary p-1"
      >
        {BRAND_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={brand === option.value}
            onClick={() => setBrand(option.value)}
            className={
              brand === option.value
                ? "rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground"
                : "rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            }
          >
            {t(option.labelKey)}
          </button>
        ))}
      </div>
      <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        {t("sortLabel")}
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as ShopSort)}
          data-testid="shop-sort"
          className="rounded-full border border-input bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
