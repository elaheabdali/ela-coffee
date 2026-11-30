import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ALL_DRINKS } from "@/data/flavours";
import { optionsSignature, unitPriceWithOptions, type DrinkOptions } from "@/lib/variants";
import { jsonStorage } from "./storage";

export interface BagItem {
  drinkId: string;
  qty: number;
  /**
   * Chosen "Make it yours" options (Phase 1), keyed by EN label.
   * Absent on items persisted before variants existed — they keep
   * loading and merging with other option-less items.
   */
  options?: DrinkOptions;
}

export type BagItems = BagItem[];

/** Two lines are the same line iff drinkId and options signature match. */
export function isSameLine(item: BagItem, drinkId: string, options?: DrinkOptions): boolean {
  return item.drinkId === drinkId && optionsSignature(item.options) === optionsSignature(options);
}

interface BagState {
  items: BagItems;
  /** Whether the bag drawer is open (shared by the header button and the drawer). */
  isOpen: boolean;
  openBag: () => void;
  closeBag: () => void;
  add: (drinkId: string, options?: DrinkOptions, qty?: number) => void;
  setQty: (drinkId: string, qty: number, options?: DrinkOptions) => void;
  remove: (drinkId: string, options?: DrinkOptions) => void;
  clear: () => void;
}

/** Total number of drinks in the bag. */
export function bagCount(items: BagItems): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

/**
 * Bag subtotal in Toman, computed from the dataset prices plus the
 * variant deltas (lib/variants — the same function the server order
 * path uses). The client-submitted total is never trusted
 * (architecture §9); this is UI-only, the server re-validates.
 */
export function bagSubtotal(items: BagItems): number {
  const byId = new Map(ALL_DRINKS.map((d) => [d.id, d]));
  return items.reduce((sum, item) => {
    const drink = byId.get(item.drinkId);
    if (!drink) return sum;
    return sum + unitPriceWithOptions(drink, item.options) * item.qty;
  }, 0);
}

/**
 * The bag is a local list (audit §2) with a real checkout in the
 * drawer (Phase 6). Items persist to localStorage; only the items
 * are persisted, the drawer-open flag is session-only.
 */
export const useBag = create<BagState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      openBag: () => set({ isOpen: true }),
      closeBag: () => set({ isOpen: false }),
      add: (drinkId, options, qty = 1) => {
        const items = get().items;
        const existing = items.find((item) => isSameLine(item, drinkId, options));
        set({
          items: existing
            ? items.map((item) =>
                isSameLine(item, drinkId, options) ? { ...item, qty: item.qty + qty } : item,
              )
            : [...items, { drinkId, qty, ...(options ? { options } : {}) }],
        });
      },
      setQty: (drinkId, qty, options) => {
        if (qty <= 0) {
          get().remove(drinkId, options);
          return;
        }
        set({
          items: get().items.map((item) =>
            isSameLine(item, drinkId, options) ? { ...item, qty } : item,
          ),
        });
      },
      remove: (drinkId, options) => {
        set({ items: get().items.filter((item) => !isSameLine(item, drinkId, options)) });
      },
      clear: () => set({ items: [] }),
    }),
    {
      name: "ela-coffee-bag",
      storage: jsonStorage(),
      partialize: (state) => ({ items: state.items }) as BagState,
    },
  ),
);
