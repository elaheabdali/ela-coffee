"use client";

import Image from "next/image";
import { ShoppingBag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Price } from "@ela-coffee/ui";
import type { Drink } from "@/data/flavours";
import { Link } from "@/i18n/navigation";
import { useBag } from "@/stores/bag";
import { useBagToast } from "@/components/BagToast";

/**
 * Shop grid card (Phase 1): the whole visual + name link to the
 * product page; the quick-add button adds the drink with default
 * (no) options and fires the shared bag toast, like the menu cards.
 */
export function ShopCard({ drink }: { drink: Drink }) {
  const locale = useLocale();
  const isFa = locale === "fa";
  const priceLocale = isFa ? "fa" : "en";
  const tShop = useTranslations("shop");
  const tDialog = useTranslations("dialog");
  const add = useBag((state) => state.add);
  const { notifyAdded } = useBagToast();

  const name = isFa ? drink.nameFa : drink.nameEn;
  const description = isFa ? drink.descriptionFa : drink.descriptionEn;
  const notes = isFa ? drink.notesFa : drink.notesEn;
  const href = `/shop/${drink.brand}/${drink.slug}`;

  return (
    <article
      data-testid="shop-card"
      className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] border border-border bg-card text-card-foreground shadow-sm transition-colors hover:border-foreground/25"
    >
      <Link href={href} className="relative block aspect-[4/5] overflow-hidden bg-espresso">
        <Image
          src={drink.image}
          alt={name}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover object-[50%_48%] transition-[scale] duration-700 ease-out group-hover:scale-105"
        />
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <Link
          href={href}
          className="w-fit rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
        >
          <h3 className="font-display text-2xl font-medium leading-tight tracking-[-0.02em]">
            {name}
          </h3>
        </Link>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
        <ul aria-label={name} className="mt-3 flex flex-wrap gap-1.5">
          {notes.map((note) => (
            <li
              key={note}
              className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground"
            >
              {note}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <Price amountToman={drink.priceToman} locale={priceLocale} />
          <button
            type="button"
            aria-label={tShop("quickAdd", { name })}
            onClick={() => {
              add(drink.id);
              notifyAdded(name);
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-[scale,background-color] hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            {tDialog("addToBag")}
          </button>
        </div>
      </div>
    </article>
  );
}
