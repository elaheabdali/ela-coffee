"use client";

import { useMemo, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatToman } from "@ela-coffee/i18n";
import { Price, Stepper } from "@ela-coffee/ui";
import type { Drink } from "@/data/flavours";
import {
  defaultOptions,
  getOptionGroups,
  unitPriceWithOptions,
  type DrinkOptions,
} from "@/lib/variants";
import { useBag } from "@/stores/bag";

/**
 * Product-page purchase panel (Phase 1): variant radio groups built
 * from the brand's makeItYours data (first option of each group
 * preselected), a quantity stepper, and a live unit/total price —
 * all priced through lib/variants, the same function the server
 * order path uses. Adding puts the chosen variant line in the bag
 * and opens the drawer.
 */
export function ProductPurchase({ drink }: { drink: Drink }) {
  const locale = useLocale();
  const isFa = locale === "fa";
  const priceLocale = isFa ? "fa" : "en";
  const tShop = useTranslations("shop");
  const tDialog = useTranslations("dialog");
  const tBag = useTranslations("bag");
  const add = useBag((state) => state.add);
  const openBag = useBag((state) => state.openBag);

  const groups = useMemo(() => getOptionGroups(drink.brand), [drink.brand]);
  const [options, setOptions] = useState<DrinkOptions>(() => defaultOptions(drink.brand));
  const [qty, setQty] = useState(1);

  const unitPrice = unitPriceWithOptions(drink, options);
  const name = isFa ? drink.nameFa : drink.nameEn;

  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <fieldset key={group.kind}>
          <legend className="text-sm font-semibold">{isFa ? group.labelFa : group.labelEn}</legend>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
            {(isFa ? group.optionsFa : group.optionsEn).map((label, index) => {
              const value = group.optionsEn[index] ?? label;
              const checked = options[group.kind] === value;
              return (
                <label
                  key={value}
                  className={
                    checked
                      ? "cursor-pointer rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                      : "cursor-pointer rounded-full border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                  }
                >
                  <input
                    type="radio"
                    name={`option-${group.kind}`}
                    value={value}
                    checked={checked}
                    onChange={() =>
                      setOptions((prev) => ({ ...prev, [group.kind]: value }) as DrinkOptions)
                    }
                    className="sr-only"
                  />
                  {label}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="flex flex-wrap items-center gap-4">
        <span className="text-sm font-semibold">{tShop("quantity")}</span>
        <Stepper
          value={qty}
          min={1}
          max={10}
          onChange={setQty}
          decreaseLabel={tBag("decrease")}
          increaseLabel={tBag("increase")}
          valueLabel={tShop("quantity")}
          locale={priceLocale}
        />
        <p className="ms-auto flex items-baseline gap-2">
          <span className="text-sm text-muted-foreground">{tShop("total")}</span>
          <span data-testid="product-total">
            <Price amountToman={unitPrice * qty} locale={priceLocale} size="lg" />
          </span>
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        {formatToman(unitPrice, priceLocale)} / {name}
      </p>

      <button
        type="button"
        onClick={() => {
          add(drink.id, options, qty);
          openBag();
        }}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground transition-[scale,opacity] hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto sm:px-8"
      >
        <ShoppingBag className="size-4" aria-hidden="true" />
        {tDialog("addToBag")}
      </button>
    </div>
  );
}
