import { expect, test } from "@playwright/test";

/**
 * Shop + product pages (Phase 1): URL-synced search/filter, variant
 * pricing on the product page, and the variant line in the bag.
 * Strings are copied from the dictionaries/dataset on purpose (see
 * locales.ts header) — the suite must fail if the UI text drifts.
 */

test.describe("shop /en", () => {
  test("search narrows the grid and syncs ?q= to the URL", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    await page.getByTestId("shop-search").fill("caramel");
    await expect(page).toHaveURL(/q=caramel/);
    await expect(page.getByTestId("shop-card")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Salted Caramel" })).toBeVisible();
  });

  test("typing in search narrows the grid live, without pressing Enter", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    // pressSequentially types character by character and never sends
    // Enter — the grid must narrow from the debounced live search
    // alone (Phase 1 QA fix: search used to need a submit).
    await page.getByTestId("shop-search").pressSequentially("caramel");
    await expect(page).toHaveURL(/q=caramel/);
    await expect(page.getByTestId("shop-card")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Salted Caramel" })).toBeVisible();
  });

  test("the clear (×) button resets the search and restores the grid", async ({ page }) => {
    await page.goto("/en/shop?q=caramel");
    await expect(page.getByTestId("shop-card")).toHaveCount(1);

    await page.getByTestId("shop-search-clear").click();
    await expect(page.getByTestId("shop-search")).toHaveValue("");
    await expect(page).not.toHaveURL(/q=/);
    await expect(page.getByTestId("shop-card")).toHaveCount(12);
  });

  test("brand filter narrows to one brand and syncs ?brand=", async ({ page }) => {
    await page.goto("/en/shop");
    await page
      .getByRole("group", { name: "Shop" })
      .getByRole("button", { name: "Matcha", exact: true })
      .click();
    await expect(page).toHaveURL(/brand=midori/);
    await expect(page.getByTestId("shop-card")).toHaveCount(6);
  });

  test("a search with no match shows the empty state", async ({ page }) => {
    await page.goto("/en/shop?q=no-such-taste");
    await expect(page.getByTestId("shop-card")).toHaveCount(0);
    await expect(page.getByText("Nothing matches that taste")).toBeVisible();
  });
});

test.describe("shop /fa", () => {
  test("Persian search finds the Persian name", async ({ page }) => {
    await page.goto("/fa/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);
    await page.getByTestId("shop-search").fill("کارامل");
    await expect(page.getByTestId("shop-card")).toHaveCount(1);
  });
});

test.describe("scroll reset /en", () => {
  test("navigating from the scrolled grid to a product lands at the top immediately", async ({
    page,
  }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    // Scroll deep into the grid like a user would. Real wheel input
    // matters here: the scroll guard holds the top only against
    // browser-driven drift after a navigation and stands down on
    // deliberate user scrolling, so a scripted window.scrollTo
    // during the settling window would (correctly) be snapped back.
    await page.mouse.move(640, 360);
    await page.mouse.wheel(0, 2400);
    await page.mouse.wheel(0, 2400);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);

    const lastCard = page.getByTestId("shop-card").last();
    const name = (await lastCard.getByRole("heading").innerText()).trim();
    await lastCard.locator("a").first().click();

    // The moment the product title is on screen, the viewport must
    // ALREADY be at the top. Round 1 of this bug painted the footer
    // first (the streamed shell was header+footer only, so the
    // browser clamped the preserved scroll offset there) and only
    // corrected seconds later; the skeleton shell + scroll guard
    // must make the first painted frame the top of the page. The
    // title is matched at level 1 on purpose: the grid card itself
    // carries the same name as an <h3>, which would resolve this
    // assertion against the old page before navigation commits.
    await expect(page).toHaveURL(/\/en\/shop\/(ela|midori)\//);
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole("navigation", { name: "breadcrumb" })).toBeInViewport();
    await page.screenshot({ path: "/tmp/ela-shop-scroll-proof.png" });
  });
});

test.describe("product page /en", () => {
  test("picking 16 oz raises the price by 30,000 and the bag shows the variant", async ({
    page,
  }) => {
    await page.goto("/en/shop/ela/original");
    await expect(page.getByRole("heading", { name: "Ela Original" })).toBeVisible();
    await expect(page.getByTestId("product-total")).toContainText("180,000 T");

    await page.getByText("16 oz", { exact: true }).click();
    await expect(page.getByTestId("product-total")).toContainText("210,000 T");

    await page.getByRole("button", { name: "Add to bag", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Your bag" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Ela Original")).toBeVisible();
    await expect(dialog.getByText(/16 oz/)).toBeVisible();
    // Unit price + line total + subtotal at the variant price.
    await expect(dialog.getByText("210,000 T")).toHaveCount(3);
  });

  test("an unknown product shows the not-found page", async ({ page }) => {
    await page.goto("/en/shop/ela/no-such-drink");
    // Status is streamed 200 under Cache Components (documented
    // trade-off, README) — assert the branded 404 UI instead.
    await expect(page.getByText("This cup is empty")).toBeVisible();
  });
});
