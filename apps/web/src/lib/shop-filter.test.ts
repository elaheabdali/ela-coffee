import { describe, expect, it } from "vitest";
import { ALL_DRINKS } from "@/data/flavours";
import { filterDrinks, sortDrinks } from "./shop-filter";

describe("shop-filter: filterDrinks", () => {
  it("returns everything with no filter", () => {
    expect(filterDrinks(ALL_DRINKS, {})).toHaveLength(ALL_DRINKS.length);
    expect(filterDrinks(ALL_DRINKS, { brand: "all" })).toHaveLength(ALL_DRINKS.length);
  });

  it("filters by brand", () => {
    const ela = filterDrinks(ALL_DRINKS, { brand: "ela" });
    expect(ela).toHaveLength(6);
    expect(ela.every((d) => d.brand === "ela")).toBe(true);
    expect(filterDrinks(ALL_DRINKS, { brand: "midori" }).every((d) => d.brand === "midori")).toBe(
      true,
    );
  });

  it("searches English names and notes, case-insensitively", () => {
    expect(filterDrinks(ALL_DRINKS, { q: "caramel" }).map((d) => d.id)).toEqual(["ela-caramel"]);
    expect(filterDrinks(ALL_DRINKS, { q: "CARAMEL" }).map((d) => d.id)).toEqual(["ela-caramel"]);
    // "cocoa" is a tasting note of Ela Original.
    expect(filterDrinks(ALL_DRINKS, { q: "cocoa" }).map((d) => d.id)).toContain("ela-original");
  });

  it("searches Persian names and notes", () => {
    expect(filterDrinks(ALL_DRINKS, { q: "کارامل" }).map((d) => d.id)).toEqual(["ela-caramel"]);
    expect(filterDrinks(ALL_DRINKS, { q: "کاکائوی تلخ" }).map((d) => d.id)).toContain(
      "ela-original",
    );
  });

  it("combines brand and query, and can match nothing", () => {
    expect(filterDrinks(ALL_DRINKS, { brand: "midori", q: "caramel" })).toEqual([]);
    expect(filterDrinks(ALL_DRINKS, { q: "no-such-taste" })).toEqual([]);
  });
});

describe("shop-filter: sortDrinks", () => {
  it("featured keeps the dataset order and does not mutate the input", () => {
    const input = [...ALL_DRINKS];
    const out = sortDrinks(input, "featured");
    expect(out.map((d) => d.id)).toEqual(ALL_DRINKS.map((d) => d.id));
    expect(out).not.toBe(input);
  });

  it("sorts by price ascending and descending", () => {
    const asc = sortDrinks(ALL_DRINKS, "price-asc");
    for (let i = 1; i < asc.length; i++) {
      expect(asc[i]!.priceToman).toBeGreaterThanOrEqual(asc[i - 1]!.priceToman);
    }
    const desc = sortDrinks(ALL_DRINKS, "price-desc");
    for (let i = 1; i < desc.length; i++) {
      expect(desc[i]!.priceToman).toBeLessThanOrEqual(desc[i - 1]!.priceToman);
    }
  });

  it("sorts by the locale's name", () => {
    const en = sortDrinks(ALL_DRINKS, "name", "en");
    const names = en.map((d) => d.nameEn);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    const fa = sortDrinks(ALL_DRINKS, "name", "fa");
    const faNames = fa.map((d) => d.nameFa);
    expect(faNames).toEqual([...faNames].sort((a, b) => a.localeCompare(b, "fa")));
  });
});
