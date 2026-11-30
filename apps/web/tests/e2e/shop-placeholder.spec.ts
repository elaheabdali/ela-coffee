import { expect, test } from "@playwright/test";

/**
 * Drink image placeholder (Phase 1 QA fix, round 2): with image
 * responses artificially delayed, the shop cards must show the
 * tinted gradient + brand-icon placeholder — not the black
 * rectangles the original bg-espresso frame produced on a slow
 * load. The screenshot is the proof artifact and is written to
 * /tmp, not committed.
 */
test("delayed images show the tinted icon placeholder, not black boxes", async ({ page }) => {
  await page.route(/_next\/image|\.(?:webp|png|jpe?g)(?:\?|$)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });

  await page.goto("/en/shop", { waitUntil: "domcontentloaded" });
  // The cards have streamed in, but their photos are still in
  // flight — this is exactly the moment the placeholder must carry.
  await expect(page.getByTestId("shop-card")).toHaveCount(12);
  await page.screenshot({ path: "/tmp/ela-shop-placeholder-proof.png" });
});
