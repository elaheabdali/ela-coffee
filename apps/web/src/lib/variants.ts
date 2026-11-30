/**
 * Drink variants ("Make it yours") — the single source of truth for
 * option pricing and identity, shared by the client bag, the product
 * page and the server order path (Phase 1).
 *
 * Options are keyed by their ENGLISH label (e.g. "Oat", "16 oz"): the
 * EN label is the stable, locale-independent key stored in the bag and
 * in OrderItem.optionsJson; display labels are resolved per locale
 * from the brand's makeItYours data (optionsEn[i] ↔ optionsFa[i]).
 *
 * Pricing (Toman): size steps up the cup, plant milks cost extra,
 * sweetness never changes the price.
 */
import { BRANDS, type Brand, type Drink } from "@/data/flavours";

export interface DrinkOptions {
  milk?: string;
  sweetness?: string;
  size?: string;
}

export type OptionKind = keyof DrinkOptions;

/** Fixed kind order — keeps signatures and summaries stable. */
export const OPTION_KINDS: OptionKind[] = ["milk", "sweetness", "size"];

export const SIZE_DELTAS_TOMAN: Record<string, number> = {
  "12 oz": 0,
  "16 oz": 30_000,
  "20 oz": 60_000,
};

/** Plant milks that carry an upcharge (matched case-insensitively). */
export const MILK_DELTAS_TOMAN: Record<string, number> = {
  oat: 15_000,
  almond: 15_000,
};

export function milkDeltaToman(milk: string | undefined): number {
  if (!milk) return 0;
  const key = milk.trim().toLowerCase();
  for (const [label, delta] of Object.entries(MILK_DELTAS_TOMAN)) {
    if (key.includes(label)) return delta;
  }
  return 0;
}

export function sizeDeltaToman(size: string | undefined): number {
  if (!size) return 0;
  return SIZE_DELTAS_TOMAN[size.trim()] ?? 0;
}

/** Unit price of a drink with the chosen options applied. */
export function unitPriceWithOptions(
  drink: Pick<Drink, "priceToman">,
  options?: DrinkOptions,
): number {
  if (!options) return drink.priceToman;
  return drink.priceToman + milkDeltaToman(options.milk) + sizeDeltaToman(options.size);
}

/**
 * Stable identity string for an options set: two bag lines are the
 * same line iff drinkId AND signature match. Empty/absent options
 * collapse to "" so pre-variant persisted items keep merging.
 */
export function optionsSignature(options?: DrinkOptions): string {
  if (!options) return "";
  return OPTION_KINDS.map((kind) => options[kind]?.trim())
    .map((value, index) => (value ? `${OPTION_KINDS[index]}=${value}` : null))
    .filter(Boolean)
    .join("|");
}

export interface OptionGroup {
  kind: OptionKind;
  labelEn: string;
  labelFa: string;
  optionsEn: string[];
  optionsFa: string[];
}

/**
 * Detect which option kind a makeItYours group is, from its labels.
 * Sweetness is checked before milk: the fa milk label "شیر" is a
 * prefix of the sweetness label "شیرینی".
 */
export function optionKindOf(group: { labelEn: string; labelFa: string }): OptionKind | null {
  const en = group.labelEn.toLowerCase();
  if (en.includes("sweet") || group.labelFa.includes("شیرینی")) return "sweetness";
  if (en.includes("size") || group.labelFa.includes("اندازه") || group.labelFa.includes("سایز"))
    return "size";
  if (en.includes("milk") || group.labelFa.includes("شیر")) return "milk";
  return null;
}

/** A brand's makeItYours groups, mapped to option kinds (unknown groups skipped). */
export function getOptionGroups(brand: Brand): OptionGroup[] {
  return BRANDS[brand].makeItYours.flatMap((group) => {
    const kind = optionKindOf(group);
    return kind ? [{ kind, ...group }] : [];
  });
}

/** The default options for a drink: the first option of each group. */
export function defaultOptions(brand: Brand): DrinkOptions {
  const options: DrinkOptions = {};
  for (const group of getOptionGroups(brand)) {
    const first = group.optionsEn[0];
    if (first) options[group.kind] = first;
  }
  return options;
}

/**
 * Localized one-line summary of chosen options, e.g.
 * "Oat · Half · 16 oz" / "جو دوسر · نصف · ۱۶ انس".
 * EN keys are mapped through the brand's makeItYours data by index.
 */
export function optionsSummary(
  brand: Brand,
  options: DrinkOptions | undefined,
  locale: "fa" | "en",
): string {
  if (!options) return "";
  const groups = getOptionGroups(brand);
  const parts: string[] = [];
  for (const kind of OPTION_KINDS) {
    const value = options[kind];
    if (!value) continue;
    if (locale === "en") {
      parts.push(value);
      continue;
    }
    const group = groups.find((g) => g.kind === kind);
    const index = group?.optionsEn.indexOf(value) ?? -1;
    parts.push(index >= 0 ? (group?.optionsFa[index] ?? value) : value);
  }
  return parts.join(" · ");
}
