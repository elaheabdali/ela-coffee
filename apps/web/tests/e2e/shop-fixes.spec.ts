import { expect, test, type Page } from "@playwright/test";

/**
 * Fix batch 10 regression suite:
 * 1) Header / footer / drawer section links (#story, #menu, …) were
 *    dead off the homepage — they must route to the localized
 *    homepage carrying the hash and land on the section.
 * 2) The shop sort control is a custom listbox dropdown (the native
 *    <select> popup rendered with OS styling against the dark UI).
 * 3) The add-to-bag toast host was positioned at the end of the
 *    document (its `bottom-6` utility is used only in @ela-coffee/ui
 *    and never generated) — toasts must render inside the viewport.
 */

async function expectToastInViewport(page: Page, nameFragment: string) {
  const toast = page.locator('[role="status"]', { hasText: "added to your bag." }).last();
  await expect(toast).toBeVisible();
  await expect(toast).toContainText(nameFragment);
  const box = await toast.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  if (!box || !viewport) return;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
}

test.describe("section links from /en/shop (fix batch 10)", () => {
  test("header Story link routes home and lands on the story section", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    // Scroll until the floating pill header (with the text links)
    // replaces the hero-state nav — the shop page has no #hero, so
    // the pill appears after one viewport of scrolling.
    await page.mouse.move(640, 360);
    await page.mouse.wheel(0, 1600);
    const storyLink = page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Story", exact: true });
    await expect(storyLink).toBeVisible();
    // Off the homepage the link must point at the localized homepage
    // with the hash — a bare "#story" is the bug being fixed.
    await expect(storyLink).toHaveAttribute("href", "/en#story");

    await storyLink.click();
    await expect(page).toHaveURL(/\/en#story$/);
    await expect(page.locator("#story")).toBeInViewport();
    await page.screenshot({ path: "/tmp/ela-header-story-landing.png" });
  });

  test("footer Story link routes home and lands on the story section", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    const footerStory = page
      .locator("footer")
      .getByRole("link", { name: "Story", exact: true });
    await expect(footerStory).toHaveAttribute("href", "/en#story");
    await footerStory.click();
    await expect(page).toHaveURL(/\/en#story$/);
    await expect(page.locator("#story")).toBeInViewport();
  });

  test("drawer Story link closes the drawer and lands on the section", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    await page.getByRole("button", { name: "Menu", exact: true }).first().click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer).toBeVisible();
    const drawerStory = drawer.getByRole("link", { name: /Story/ });
    await expect(drawerStory).toHaveAttribute("href", "/en#story");
    await drawerStory.click();
    await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
    await expect(page).toHaveURL(/\/en#story$/);
    await expect(page.locator("#story")).toBeInViewport();
  });

  test("on the homepage the Story link stays a same-page anchor", async ({ page }) => {
    await page.goto("/en");
    await page.mouse.move(640, 360);
    await page.mouse.wheel(0, 4000);
    await page.mouse.wheel(0, 4000);
    const storyLink = page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Story", exact: true });
    await expect(storyLink).toBeVisible();
    await expect(storyLink).toHaveAttribute("href", "#story");
  });
});

test.describe("shop sort dropdown (fix batch 10)", () => {
  test("opens with four options, marks the selected one, and sorts by price", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    const toggle = page.getByTestId("shop-sort");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeVisible();
    await expect(page.getByRole("option")).toHaveCount(4);
    await expect(page.getByRole("option", { name: "Featured" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.screenshot({ path: "/tmp/ela-shop-sort-open-en.png" });

    await page.getByRole("option", { name: "Price: low to high" }).click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page).toHaveURL(/sort=price-asc/);
    await expect(toggle).toContainText("Price: low to high");
    // Cheapest drink in the dataset (180,000 T) leads the grid.
    await expect(
      page.getByTestId("shop-card").first().getByRole("heading"),
    ).toHaveText("Ela Original");
  });

  test("keyboard only: arrows move, Enter selects, Escape closes", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    const toggle = page.getByTestId("shop-sort");
    // The opening press can land before hydration on a cold page and
    // be lost (SSR button, no handler yet) — retry focus + press
    // until the listbox actually opens. A lost press leaves focus on
    // the button, so re-pressing is exact; once open, the steps
    // below are deterministic.
    await expect(async () => {
      await toggle.focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("listbox")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    // Focus starts on the selected option (Featured), one ArrowDown
    // reaches "Price: low to high".
    await expect(page.getByRole("option", { name: "Featured" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("option", { name: "Price: low to high" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page).toHaveURL(/sort=price-asc/);
    await expect(toggle).toBeFocused();

    // Reopen and bail out with Escape — selection must not change.
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page).toHaveURL(/sort=price-asc/);
  });

  test("clicking outside closes the dropdown without changing the sort", async ({ page }) => {
    await page.goto("/en/shop");
    await page.getByTestId("shop-sort").click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.getByRole("heading", { name: "Shop" }).click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page).not.toHaveURL(/sort=/);
  });
});

test.describe("shop sort dropdown /fa (fix batch 10)", () => {
  test("opens with Persian labels and stays inside the viewport (RTL)", async ({ page }) => {
    await page.goto("/fa/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);

    await page.getByTestId("shop-sort").click();
    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeVisible();
    await expect(page.getByRole("option", { name: "قیمت: کم به زیاد" })).toBeVisible();
    await expect(page.getByRole("option", { name: "پیشنهادی" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const box = await listbox.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (box && viewport) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    }
    await page.screenshot({ path: "/tmp/ela-shop-sort-open-fa.png" });
  });
});

test.describe("shop toolbar at mobile width (fix batch 10)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("search, brand control and sort dropdown are usable and unclipped", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);
    await expect(page.getByTestId("shop-search")).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Shop" }).getByRole("button", { name: "Matcha" }),
    ).toBeVisible();

    await page.getByTestId("shop-sort").click();
    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeVisible();
    const box = await listbox.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
    await page.getByRole("option", { name: "Name" }).click();
    await expect(page).toHaveURL(/sort=name/);
  });
});

test.describe("add-to-bag toast position (fix batch 10)", () => {
  test("shop quick-add toast renders inside the viewport", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(page.getByTestId("shop-card")).toHaveCount(12);
    await page
      .getByTestId("shop-card")
      .first()
      .getByRole("button", { name: /Add .* to your bag/ })
      .click();
    await expectToastInViewport(page, "Ela Original");
    await page.screenshot({ path: "/tmp/ela-shop-toast.png" });
  });

  test("product page: related-card quick-add toast renders inside the viewport", async ({
    page,
  }) => {
    await page.goto("/en/shop/ela/original");
    const related = page.locator("section", { hasText: "More from this shelf" });
    const relatedButton = related
      .getByTestId("shop-card")
      .first()
      .getByRole("button", { name: /Add .* to your bag/ });
    await relatedButton.scrollIntoViewIfNeeded();
    const label = await relatedButton.getAttribute("aria-label");
    await relatedButton.click();
    await expectToastInViewport(page, label?.replace("Add ", "").replace(" to your bag", "") ?? "");
    await page.screenshot({ path: "/tmp/ela-product-toast.png" });
  });

  test("homepage menu-card add toast renders inside the viewport", async ({ page }) => {
    await page.goto("/en");
    const menuAdd = page
      .locator("#menu")
      .getByRole("button", { name: /Add .* to your bag/ })
      .first();
    await menuAdd.scrollIntoViewIfNeeded();
    await menuAdd.click();
    await expectToastInViewport(page, "");
    await page.screenshot({ path: "/tmp/ela-home-toast.png" });
  });
});
