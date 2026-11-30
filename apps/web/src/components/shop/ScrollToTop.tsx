"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Shop-segment scroll reset (Phase 1 QA fix).
 *
 * Root cause: globals.css sets `html { scroll-behavior: smooth }`
 * (under prefers-reduced-motion: no-preference), which turns the
 * router's instant scroll-to-top on navigation into an *animated*
 * scroll. The product page streams in behind
 * <Suspense fallback={null}>, so at navigation time the document is
 * still the short shell — the smooth scroll gets clamped and
 * interrupted, and when the full page arrives the viewport can be
 * left mid-page or at the footer instead of the top.
 *
 * An explicit `behavior: "instant"` scroll on pathname change is
 * immune to the CSS smooth-scroll and to the streaming timing.
 * Mounted by the shop segment layout only, so the homepage's anchor
 * navigation (#menu, #story, …) keeps its smooth scrolling.
 */
export function ScrollToTop() {
  const pathname = usePathname();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}
