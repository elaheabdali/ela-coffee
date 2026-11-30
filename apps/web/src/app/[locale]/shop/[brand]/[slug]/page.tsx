import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ToastProvider } from "@ela-coffee/ui";
import { ALL_DRINKS, type Brand, type Drink } from "@/data/flavours";
import { Link } from "@/i18n/navigation";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";
import { getDrinks } from "@/lib/store";
import { QueryProvider } from "@/components/QueryProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductRatingBadge, ReviewsSection } from "@/components/reviews/ReviewsSection";
import { DrinkImage } from "@/components/shop/DrinkImage";
import { ProductSkeleton } from "@/components/shop/ShopSkeletons";
import { ProductPurchase } from "@/components/shop/ProductPurchase";
import { ShopCard } from "@/components/shop/ShopCard";

/**
 * Product page (Phase 1): /[locale]/shop/[brand]/[slug]. Resolves the
 * drink from the dataset by brand+slug (slug is only unique per
 * brand), with the unit price overridden by the data layer when it
 * answers — the same merge as the shop page and homepage menu.
 * Variant selection lives in the ProductPurchase client island.
 */
async function resolveDrink(brand: string, slug: string): Promise<Drink | null> {
  if (brand !== "ela" && brand !== "midori") return null;
  const drink = ALL_DRINKS.find((d) => d.brand === (brand as Brand) && d.slug === slug);
  if (!drink) return null;
  try {
    const dto = (await getDrinks()).find((d) => d.id === drink.id);
    return dto ? { ...drink, priceToman: dto.priceToman } : drink;
  } catch {
    return drink;
  }
}

/** Every brand+slug pair is known from the dataset — prerender them all. */
export function generateStaticParams() {
  return ALL_DRINKS.map((drink) => ({ brand: drink.brand, slug: drink.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; brand: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, brand, slug } = await params;
  setRequestLocale(locale);
  // Dataset-only here: metadata must stay prerenderable under Cache
  // Components; the data-layer price merge happens in the body.
  const drink =
    brand === "ela" || brand === "midori"
      ? ALL_DRINKS.find((d) => d.brand === brand && d.slug === slug)
      : undefined;
  if (!drink) return {};
  const isFa = locale === "fa";
  return {
    title: isFa ? drink.nameFa : drink.nameEn,
    description: isFa ? drink.descriptionFa : drink.descriptionEn,
  };
}

async function ProductContent({
  params,
}: {
  params: Promise<{ locale: string; brand: string; slug: string }>;
}) {
  const { locale, brand, slug } = await params;
  const isFa = locale === "fa";
  const t = await getTranslations("shop");

  const drink = await resolveDrink(brand, slug);
  if (!drink) notFound();

  const name = isFa ? drink.nameFa : drink.nameEn;
  const description = isFa ? drink.descriptionFa : drink.descriptionEn;
  const notes = isFa ? drink.notesFa : drink.notesEn;
  const related = ALL_DRINKS.filter((d) => d.brand === drink.brand && d.id !== drink.id).slice(
    0,
    3,
  );

  const jsonLd = serializeJsonLd({
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    image: `${getSiteUrl()}${drink.image}`,
    offers: {
      "@type": "Offer",
      price: drink.priceToman,
      priceCurrency: "IRR",
      availability: "https://schema.org/InStock",
    },
  });

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-20 pt-28 sm:px-12 sm:pt-32 lg:px-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <nav
        aria-label="breadcrumb"
        className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
      >
        <Link
          href="/"
          className="rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {t("home")}
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          href="/shop"
          className="rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {t("title")}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-foreground">
          {name}
        </span>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <DrinkImage
          drink={drink}
          alt={name}
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="rounded-[1.75rem]"
        />
        <div>
          <h1 className="font-display text-4xl font-bold tracking-[-0.02em] sm:text-5xl">{name}</h1>
          <Suspense fallback={null}>
            <ProductRatingBadge drink={drink} locale={locale} />
          </Suspense>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">{description}</p>
          <ul aria-label={name} className="mt-4 flex flex-wrap gap-1.5">
            {notes.map((note) => (
              <li
                key={note}
                className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground"
              >
                {note}
              </li>
            ))}
          </ul>
          <div className="mt-8 border-t border-border pt-6">
            <ProductPurchase drink={drink} />
          </div>
        </div>
      </div>

      <Suspense fallback={null}>
        <ReviewsSection drink={drink} locale={locale} />
      </Suspense>

      {related.length > 0 ? (
        <section className="mt-16">
          <h2 className="font-display text-3xl font-semibold tracking-[-0.02em]">{t("related")}</h2>
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((relatedDrink) => (
              <li key={relatedDrink.id}>
                <ShopCard drink={relatedDrink} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; brand: string; slug: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <QueryProvider>
      <ToastProvider>
        <SiteHeader />
        <Suspense fallback={<ProductSkeleton />}>
          <ProductContent params={params} />
        </Suspense>
        <SiteFooter />
      </ToastProvider>
    </QueryProvider>
  );
}
