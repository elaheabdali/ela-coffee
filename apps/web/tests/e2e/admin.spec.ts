import { expect, test, type Page } from "@playwright/test";

/**
 * Admin panel (Phase 2): the login gate, the wrong-password error,
 * and the operator flow that matters — an order placed through the
 * public API shows up in the panel, and a status change made there
 * is stored (it survives a reload; the customer tracker reads the
 * same store). The webServer runs with the test-only ADMIN_PASSWORD
 * from playwright.config.ts.
 *
 * Strings are copied from the en dictionary on purpose (see
 * locales.ts header) — the suite must fail if the UI text drifts.
 */

const ADMIN_PASSWORD = "<MASKED_SECRET_002>";

async function login(page: Page, password: string = ADMIN_PASSWORD) {
  await page.goto("/en/admin/login");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  if (password === ADMIN_PASSWORD) {
    // Wait for the post-login redirect to land before the test
    // navigates anywhere — otherwise the goto races the redirect.
    await expect(page).toHaveURL(/\/en\/admin$/);
  }
}

test.describe("admin /en", () => {
  test("a logged-out visit to the orders page redirects to login", async ({ page }) => {
    await page.goto("/en/admin/orders");
    await expect(page).toHaveURL(/\/en\/admin\/login/);
    await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
  });

  test("a wrong password shows an error and stays on the login page", async ({ page }) => {
    await login(page, "not-the-password");
    // getByText, not getByRole("alert"): Next's route announcer also
    // carries role="alert" and would trip strict mode.
    await expect(page.getByText("That password doesn't match. Try again.")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/admin\/login/);
  });

  test("the correct password reaches the dashboard", async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL(/\/en\/admin$/);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  });

  test("an order placed via the API can be advanced in the panel, and it persists", async ({
    page,
  }) => {
    // Place the order through the public API (same-origin Origin
    // header, as the CSRF guard requires for non-browser callers).
    const origin = new URL(test.info().project.use.baseURL ?? "http://localhost:3000").origin;
    const created = await page.request.post("/api/orders", {
      // Unique per run: a reused local server would otherwise hand
      // back the previous run's (already advanced) order.
      headers: { Origin: origin, "Idempotency-Key": `e2e-admin-order-${Date.now()}` },
      data: {
        items: [{ drinkId: "ela-original", qty: 1 }],
        customerName: "Admin Panel Guest",
        phone: "09123456789",
      },
    });
    expect(created.status()).toBe(201);
    const data = (await created.json()) as { order: { id: string } };
    const shortId = data.order.id.slice(0, 8);

    await login(page);
    await page.goto("/en/admin/orders");

    const card = page.getByTestId("admin-order-card").filter({ hasText: shortId });
    await expect(card).toBeVisible();
    const select = card.getByTestId("order-status-select");
    await expect(select).toHaveValue("RECEIVED");

    const patchDone = page.waitForResponse(
      (response) =>
        response.url().includes("/api/admin/orders/") &&
        response.request().method() === "PATCH" &&
        response.ok(),
    );
    await select.selectOption("PREPARING");
    await patchDone;
    await expect(card.getByText("Status updated.")).toBeVisible();
    // Let the component's router.refresh() settle before reloading —
    // a reload issued mid-refresh aborts the navigation in Firefox.
    await page.waitForLoadState("networkidle");

    // Reload: the new status must come back from the server, not
    // from any client-side state.
    await page.reload();
    const reloadedCard = page.getByTestId("admin-order-card").filter({ hasText: shortId });
    await expect(reloadedCard.getByTestId("order-status-select")).toHaveValue("PREPARING");

    // And the public order endpoint agrees — this is the same read
    // the customer's live tracker uses.
    const read = await page.request.get(`/api/orders/${data.order.id}`);
    expect(read.status()).toBe(200);
    const readData = (await read.json()) as { order: { status: string } };
    expect(readData.order.status).toBe("PREPARING");
  });
});
