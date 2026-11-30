import { describe, expect, it } from "vitest";
import { ALL_DRINKS } from "@/data/flavours";
import {
  defaultOptions,
  getOptionGroups,
  milkDeltaToman,
  optionsSignature,
  optionsSummary,
  sizeDeltaToman,
  unitPriceWithOptions,
} from "./variants";

const original = ALL_DRINKS.find((d) => d.id === "ela-original")!; // 180,000

describe("variants: pricing", () => {
  it("charges nothing for the base options", () => {
    expect(unitPriceWithOptions(original)).toBe(180_000);
    expect(unitPriceWithOptions(original, { milk: "Whole", sweetness: "Full", size: "12 oz" })).toBe(
      180_000,
    );
  });

  it("adds the size deltas (16 oz +30k, 20 oz +60k)", () => {
    expect(sizeDeltaToman("16 oz")).toBe(30_000);
    expect(sizeDeltaToman("20 oz")).toBe(60_000);
    expect(unitPriceWithOptions(original, { size: "16 oz" })).toBe(210_000);
    expect(unitPriceWithOptions(original, { size: "20 oz" })).toBe(240_000);
  });

  it("adds +15k for oat and almond milk, 0 for whole/coconut", () => {
    expect(milkDeltaToman("Oat")).toBe(15_000);
    expect(milkDeltaToman("almond")).toBe(15_000);
    expect(milkDeltaToman("Whole")).toBe(0);
    expect(milkDeltaToman("Coconut")).toBe(0);
    expect(unitPriceWithOptions(original, { milk: "Oat", size: "16 oz" })).toBe(225_000);
  });

  it("never lets sweetness change the price", () => {
    for (const sweetness of ["Full", "Half", "Unsweetened"]) {
      expect(unitPriceWithOptions(original, { sweetness })).toBe(180_000);
    }
  });

  it("ignores unknown option labels instead of throwing", () => {
    expect(unitPriceWithOptions(original, { size: "99 oz", milk: "Unicorn" })).toBe(180_000);
  });
});

describe("variants: signature", () => {
  it("is empty for absent/empty options", () => {
    expect(optionsSignature()).toBe("");
    expect(optionsSignature({})).toBe("");
  });

  it("is stable regardless of key order", () => {
    expect(optionsSignature({ size: "16 oz", milk: "Oat" })).toBe(
      optionsSignature({ milk: "Oat", size: "16 oz" }),
    );
  });

  it("differs when any option differs", () => {
    expect(optionsSignature({ size: "16 oz" })).not.toBe(optionsSignature({ size: "20 oz" }));
    expect(optionsSignature({ milk: "Oat" })).not.toBe(optionsSignature({}));
  });
});

describe("variants: groups from the dataset", () => {
  it("maps both brands' makeItYours groups to milk/sweetness/size", () => {
    for (const brand of ["ela", "midori"] as const) {
      expect(getOptionGroups(brand).map((g) => g.kind)).toEqual(["milk", "sweetness", "size"]);
    }
  });

  it("defaults to the first option of each group", () => {
    expect(defaultOptions("ela")).toEqual({ milk: "Whole", sweetness: "Full", size: "12 oz" });
    expect(defaultOptions("midori").milk).toBe("Whole");
  });

  it("summarizes options in the requested locale via the fa labels", () => {
    const options = { milk: "Oat", sweetness: "Half", size: "16 oz" };
    expect(optionsSummary("ela", options, "en")).toBe("Oat · Half · 16 oz");
    expect(optionsSummary("ela", options, "fa")).toBe("جو دوسر · نصف · ۱۶ انس");
    expect(optionsSummary("ela", undefined, "en")).toBe("");
  });
});
