/**
 * Shop filtering/sorting (Phase 1) — pure functions over the drink
 * dataset, shared by the shop page (server) and unit tests. The shop
 * URL carries the state (?q=&brand=&sort=), so these stay free of any
 * React/router concerns.
 */
import type { Brand, Drink } from "@/data/flavours";

export type BrandFilter = "all" | Brand;
export type ShopSort = "featured" | "price-asc" | "price-desc" | "name";

export const SHOP_SORTS: ShopSort[] = ["featured", "price-asc", "price-desc", "name"];

export function isBrandFilter(value: string | undefined): value is BrandFilter {
  return value === "all" || value === "ela" || value === "midori";
}

export function isShopSort(value: string | undefined): value is ShopSort {
  return (SHOP_SORTS as string[]).includes(value ?? "");
}

export interface ShopFilter {
  q?: string;
  brand?: BrandFilter;
}

/**
 * Filter by brand and a free-text query. The query matches the drink
 * name (fa + en), description (fa + en) and tasting notes (fa + en),
 * case-insensitively, so a Persian shopper and an English one find
 * the same drinks.
 */
export function filterDrinks(drinks: Drink[], filter: ShopFilter): Drink[] {
  const q = filter.q?.trim().toLowerCase() ?? "";
  return drinks.filter((drink) => {
    if (filter.brand && filter.brand !== "all" && drink.brand !== filter.brand) return false;
    if (!q) return true;
    const haystack = [
      drink.nameEn,
      drink.nameFa,
      drink.descriptionEn,
      drink.descriptionFa,
      ...drink.notesEn,
      ...drink.notesFa,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Sort a filtered list. "featured" keeps the dataset order (the
 * input order — never mutate the caller's array). "name" compares
 * the locale's display name with locale-aware collation.
 */
export function sortDrinks(drinks: Drink[], sort: ShopSort, locale: "fa" | "en" = "en"): Drink[] {
  const sorted = [...drinks];
  switch (sort) {
    case "price-asc":
      return sorted.sort((a, b) => a.priceToman - b.priceToman);
    case "price-desc":
      return sorted.sort((a, b) => b.priceToman - a.priceToman);
    case "name":
      return sorted.sort((a, b) =>
        (locale === "fa" ? a.nameFa : a.nameEn).localeCompare(
          locale === "fa" ? b.nameFa : b.nameEn,
          locale,
        ),
      );
    case "featured":
    default:
      return sorted;
  }
}
