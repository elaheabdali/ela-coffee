"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Shop-segment scroll reset (Phase 1 QA fix, round 2).
 *
 * Two stacked causes, both confirmed by instrumented Playwright
 * runs against the production build:
 *
 * 1. The short streamed shell. globals.css sets
 *    `html { scroll-behavior: smooth }`, and the shop pages stream
 *    behind <Suspense>. With a null fallback the first document was
 *    header + footer only, so the browser clamped the preserved
 *    scroll offset to the footer and painted there before hydration
 *    ran. Fixed by the full-height skeleton fallbacks (ShopSkeletons)
 *    plus the explicit `behavior: "instant"` reset below, which is
 *    immune to the CSS smooth scroll.
 *
 * 2. Scroll anchoring on the persistent footer. The footer DOM node
 *    survives the grid → product navigation (same slot in both page
 *    trees), and a user sitting at the bottom of the grid has it in
 *    view — so the browser picks it as the scroll anchor and drags
 *    the scroll position down to keep it stable while the product
 *    page streams in above it, undoing the one-shot reset (measured:
 *    reset fired at y≈2000, the page then crept back and settled at
 *    exactly the footer's document offset). Chrome honors
 *    `overflow-anchor: none`; Firefox's native anchoring ignores the
 *    property entirely (verified — same landing spot with it set),
 *    so CSS cannot fix this cross-browser.
 *
 * The guard below therefore holds the top until the streamed page
 * settles: any scroll away from 0 is snapped back instantly, and the
 * guard stands down as soon as the document has been mutation-quiet
 * for 600 ms (hard cap 5 s) or the user scrolls deliberately (wheel
 * / touch / scroll keys), whichever comes first. It runs in a layout
 * effect so the first reset lands before the navigation commit
 * paints; `useLayoutEffect` warns on the server, hence the React
 * docs isomorphic pattern. Mounted by the shop segment layout only,
 * so the homepage's anchor navigation keeps its smooth scrolling.
 */
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const SETTLE_QUIET_MS = 600;
const SETTLE_CAP_MS = 5000;

export function ScrollToTop() {
  const pathname = usePathname();

  useIsomorphicLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });

    let released = false;
    let quietTimer = 0;

    const release = () => {
      if (released) return;
      released = true;
      window.clearTimeout(quietTimer);
      window.clearTimeout(capTimer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", release);
      observer.disconnect();
    };

    const onScroll = () => {
      if (!released && window.scrollY > 0) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    };

    // Every streamed chunk mutates the document; the page counts as
    // settled once mutations stop for SETTLE_QUIET_MS.
    const armQuietTimer = () => {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(release, SETTLE_QUIET_MS);
    };
    const observer = new MutationObserver(armQuietTimer);
    observer.observe(document.body, { childList: true, subtree: true });

    const capTimer = window.setTimeout(release, SETTLE_CAP_MS);
    armQuietTimer();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", release);

    return release;
  }, [pathname]);

  return null;
}
