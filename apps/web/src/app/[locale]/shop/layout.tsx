import type { ReactNode } from "react";
import { ScrollToTop } from "@/components/shop/ScrollToTop";

/**
 * Shop segment layout: exists to scope the ScrollToTop fix to the
 * /shop routes (grid + product pages) — navigating between them must
 * always land at the top, while the rest of the site keeps the
 * global smooth-scroll behavior for its anchor navigation.
 */
export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ScrollToTop />
      {children}
    </>
  );
}
