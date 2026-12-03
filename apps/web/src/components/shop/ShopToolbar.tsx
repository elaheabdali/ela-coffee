"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, Search, X } from "lucide-react";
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
 *
 * Search is LIVE: typing debounce-pushes ?q= after ~300 ms, no Enter
 * needed. `urlState` remembers the filter state the URL is known to
 * hold (what the server last rendered, or what we last pushed), which
 * keeps the two sync directions apart:
 * - local state that differs from `urlState` is user input → push it;
 * - an initial* prop that differs from `urlState` changed externally
 *   (back/forward, the clear-filters link) → adopt it.
 * Without that bookkeeping the router.replace round-trip would
 * clobber in-progress typing, and back/forward would leave the
 * toolbar showing stale filters.
 */
export function ShopToolbar({ initialQ, initialBrand, initialSort }: ShopToolbarProps) {
  const t = useTranslations("shop");
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(initialQ);
  const [brand, setBrand] = useState<BrandFilter>(initialBrand);
  const [sort, setSort] = useState<ShopSort>(initialSort);
  const urlState = useRef({ q: initialQ, brand: initialBrand, sort: initialSort });

  // Adopt external URL changes (back/forward navigation, links that
  // land on a differently-filtered shop URL).
  useEffect(() => {
    if (initialQ !== urlState.current.q) {
      urlState.current.q = initialQ;
      setQ(initialQ);
    }
    if (initialBrand !== urlState.current.brand) {
      urlState.current.brand = initialBrand;
      setBrand(initialBrand);
    }
    if (initialSort !== urlState.current.sort) {
      urlState.current.sort = initialSort;
      setSort(initialSort);
    }
  }, [initialQ, initialBrand, initialSort]);

  // Push local filter state to the URL, debounced — this is what
  // makes the search live as the user types.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = { q: q.trim(), brand, sort };
      const current = urlState.current;
      if (next.q === current.q && next.brand === current.brand && next.sort === current.sort) {
        return;
      }
      urlState.current = next;
      const params = new URLSearchParams();
      if (next.q) params.set("q", next.q);
      if (next.brand !== "all") params.set("brand", next.brand);
      if (next.sort !== "featured") params.set("sort", next.sort);
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [q, brand, sort, pathname, router]);

  const showClear = q.length > 0 || initialQ.length > 0;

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
          className={`w-full rounded-full border border-input bg-background py-2.5 ps-11 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-search-cancel-button]:hidden ${
            showClear ? "pe-11" : "pe-4"
          }`}
        />
        {showClear ? (
          <button
            type="button"
            aria-label={t("clearSearch")}
            title={t("clearSearch")}
            data-testid="shop-search-clear"
            onClick={() => setQ("")}
            className="absolute end-2 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : null}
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
      <SortDropdown value={sort} onChange={setSort} />
    </div>
  );
}

/**
 * Sort control: a custom listbox dropdown, NOT a native <select> —
 * the native control's open list renders with OS-default styling
 * (white/blue) that clashes with the dark design. The closed state
 * keeps the old select's pill styling; the panel is a design-system
 * card surface with the selected option marked in crema + a check.
 *
 * Keyboard (listbox pattern): Enter/Space/click toggles from the
 * button, ArrowUp/Down open it and move between options, Enter/Space
 * selects, Escape closes and returns focus to the button, Tab
 * closes. Focus lives on the option elements while open, so the
 * focus background and aria-selected always agree. Selecting writes
 * through the same `sort` state as before — the toolbar's debounced
 * effect syncs it to the URL.
 */
function SortDropdown({
  value,
  onChange,
}: {
  value: ShopSort;
  onChange: (sort: ShopSort) => void;
}) {
  const t = useTranslations("shop");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);
  const labelId = useId();
  const buttonId = useId();
  const listboxId = useId();

  const selectedIndex = Math.max(
    0,
    SORT_OPTIONS.findIndex((option) => option.value === value),
  );
  const selected = SORT_OPTIONS[selectedIndex];

  // While open, focus sits on the selected option so keyboard and
  // pointer stay in sync (hover focuses the hovered option too).
  useEffect(() => {
    if (open) optionRefs.current[selectedIndex]?.focus();
  }, [open, selectedIndex]);

  // Close on any pointer press outside the control.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open ]);

  const select = (option: (typeof SORT_OPTIONS)[number]) => {
    onChange(option.value);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const focusOption = (index: number) => {
    const clamped = Math.min(Math.max(index, 0), SORT_OPTIONS.length - 1);
    optionRefs.current[clamped]?.focus();
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const current = optionRefs.current.findIndex((el) => el === document.activeElement);
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusOption(current + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusOption(current - 1);
        break;
      case "Home":
        event.preventDefault();
        focusOption(0);
        break;
      case "End":
        event.preventDefault();
        focusOption(SORT_OPTIONS.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (current >= 0) select(SORT_OPTIONS[current]);
        break;
      case "Escape":
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  return (
    <div ref={rootRef} className="relative inline-flex items-center gap-2 text-sm text-muted-foreground">
      <span id={labelId}>{t("sortLabel")}</span>
      <button
        ref={buttonRef}
        type="button"
        id={buttonId}
        data-testid="shop-sort"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-labelledby={`${labelId} ${buttonId}`}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          } else if (event.key === "Escape" && open) {
            setOpen(false);
          }
        }}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-input bg-background px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
      >
        {t(selected.labelKey)}
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          onKeyDown={onListKeyDown}
          className="animate-ela-dialog-in absolute end-0 top-full z-30 mt-2 w-max min-w-full rounded-2xl border border-border bg-card p-1.5 text-foreground shadow-ela-card"
        >
          {SORT_OPTIONS.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <li
                key={option.value}
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onClick={() => select(option)}
                onMouseEnter={() => optionRefs.current[index]?.focus()}
                className={`flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm outline-none transition-colors hover:bg-accent focus:bg-accent ${
                  isSelected ? "font-semibold text-crema" : ""
                }`}
              >
                <Check
                  size={16}
                  aria-hidden="true"
                  className={isSelected ? "shrink-0" : "invisible shrink-0"}
                />
                {t(option.labelKey)}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
