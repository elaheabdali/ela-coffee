import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { toFaDigits } from "@ela-coffee/i18n";
import { ToastProvider } from "@ela-coffee/ui";
import { ALL_DRINKS, type Drink } from "@/data/flavours";
import { Link } from "@/i18n/navigation";
import { getDrinks } from "@/lib/store";
import {
  filterDrinks,
  isBrandFilter,
  isShopSort,
  sortDrinks,
  type BrandFilter,
  type ShopSort,
} from "@/lib/shop-filter";
import { QueryProvider } from "@/components/QueryProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ShopCard } from "@/components/shop/ShopCard";
import { ShopGridSkeleton } from "@/components/shop/ShopSkeletons";
import { ShopToolbar } from "@/components/shop/ShopToolbar";

/**
 * Shop page (Phase 1): every drink from both brands, with URL-synced
 * search / brand filter / sort (?q=&brand=&sort=). Filtering happens
 * on the server via lib/shop-filter; the client toolbar only writes
 * the URL. Prices come from the data layer (getDrinks) merged onto
 * the dataset drinks — the same merge the homepage menu does — so
 * the shop can never disagree with the menu on price.
 *
 * Cache Components: searchParams + the data layer are runtime data,
 * so the content streams inside <Suspense> (the shell — header,
 * title, footer — prerenders).
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("shop");
  return { title: t("title"), description: t("subtitle") };
}

async function ShopContent({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: Promise<{ q?: string; brand?: string; sort?: string }>;
}) {
  const isFa = locale === "fa";
  const t = await getTranslations("shop");

  const raw = await searchParams;
  const q = raw.q ?? "";
  const brand: BrandFilter = isBrandFilter(raw.brand) ? raw.brand : "all";
  const sort: ShopSort = isShopSort(raw.sort) ? raw.sort : "featured";

  // Server prices win; the dataset price is the fallback when the
  // data layer is unreachable.
  let priceById = new Map<string, number>();
  try {
    priceById = new Map((await getDrinks()).map((d) => [d.id, d.priceToman]));
  } catch {
    priceById = new Map();
  }
  const allDrinks: Drink[] = ALL_DRINKS.map((drink) => ({
    ...drink,
    priceToman: priceById.get(drink.id) ?? drink.priceToman,
  }));

  const visible = sortDrinks(filterDrinks(allDrinks, { q, brand }), sort, isFa ? "fa" : "en");
  const count = visible.length;
  const countText =
    count === 1
      ? t("resultsOne")
      : t("resultsCount", { count: isFa ? toFaDigits(count) : String(count) });

  return (
    <>
      <div className="mt-8">
        <ShopToolbar initialQ={q} initialBrand={brand} initialSort={sort} />
      </div>

      <p aria-live="polite" className="mt-6 text-sm text-muted-foreground">
        {countText}
      </p>

      {count === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-[1.75rem] border border-dashed border-border px-6 py-16 text-center">
          <p className="font-display text-2xl font-semibold">{t("emptyTitle")}</p>
          <p className="max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
          <Link
            href="/shop"
            className="mt-2 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t("clearFilters")}
          </Link>
        </div>
      ) : (
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((drink) => (
            <li key={drink.id}>
              <ShopCard drink={drink} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default async function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; brand?: string; sort?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("shop");

  return (
    <QueryProvider>
      <ToastProvider>
        <SiteHeader />
        <main className="mx-auto w-full max-w-7xl px-5 pb-20 pt-28 sm:px-12 sm:pt-32 lg:px-16">
          <h1 className="font-display text-4xl font-bold tracking-[-0.02em] sm:text-5xl">
            {t("title")}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
            {t("subtitle")}
          </p>
          <Suspense fallback={<ShopGridSkeleton />}>
            <ShopContent locale={locale} searchParams={searchParams} />
          </Suspense>
        </main>
        <SiteFooter />
      </ToastProvider>
    </QueryProvider>
  );
}
