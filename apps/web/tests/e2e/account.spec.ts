import { expect, test, type Page } from "@playwright/test";

/**
 * Customer accounts (Phase 3): the full OTP sign-in flow in demo
 * mode (the webServer runs with DEMO_OTP=true, so request-otp
 * surfaces the code in the login form's demo hint — no SMS provider
 * exists yet), order history for a signed-in buyer, and the
 * verified-purchase review on the product page.
 *
 * Strings are copied from the en dictionary on purpose (see
 * locales.ts header) — the suite must fail if the UI text drifts.
 * A unique phone per run keeps the spec deterministic against a
 * reused local server (the in-memory store survives across runs).
 */

const PHONE = `0912${String(Date.now()).slice(-7)}`;

async function signIn(page: Page) {
  await page.goto("/en/account/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByLabel("Mobile number").fill(PHONE);
  await page.getByRole("button", { name: "Send code" }).click();

  const hint = page.getByTestId("otp-demo-hint");
  await expect(hint).toBeVisible();
  const hintText = (await hint.innerText()).replace(/\s/g, "");
  const code = /\d{6}/.exec(hintText)?.[0];
  expect(code).toBeTruthy();

  await page.getByLabel("Sign-in code").fill(code ?? "");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page).toHaveURL(/\/en\/account$/);
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
}

test.describe("customer account /en", () => {
  test("a logged-out visit to the account orders page redirects to login", async ({ page }) => {
    await page.goto("/en/account/orders");
    await expect(page).toHaveURL(/\/en\/account\/login/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("OTP sign-in, paid order history, and a verified review", async ({ page }) => {
    const origin = new URL(test.info().project.use.baseURL ?? "http://localhost:3000").origin;
    // The payment callback reads the locale from this cookie.
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: origin }]);

    // Signed out, the product page offers a sign-in prompt, no form.
    await page.goto("/en/shop/ela/original");
    await expect(page.getByText("Sign in to write a review.")).toBeVisible();

    await signIn(page);

    // Signed in but nothing bought yet: the review stays locked.
    await page.goto("/en/shop/ela/original");
    await expect(page.getByText(/Reviews are for verified buyers/)).toBeVisible();

    // Order through the API — page.request shares the browser
    // context, so the session cookie attaches the order to this
    // customer (a body customerId would be ignored by design).
    const created = await page.request.post("/api/orders", {
      headers: { Origin: origin, "Idempotency-Key": `e2e-account-order-${Date.now()}` },
      data: {
        items: [{ drinkId: "ela-original", qty: 1 }],
        customerName: "Account Buyer",
        phone: PHONE,
      },
    });
    expect(created.status()).toBe(201);
    const createdData = (await created.json()) as {
      order: { id: string; customerId?: string | null };
      payment: { authority: string };
    };
    expect(createdData.order.customerId).toBeTruthy();

    // Pay through the mock gateway callback (the pattern from
    // payment.spec.ts): the order becomes PAID.
    await page.goto(
      `/api/payments/callback?Authority=${createdData.payment.authority}&Status=OK`,
    );
    await expect(page).toHaveURL(/\/en\/payment\/success\?order=/);
    const read = await page.request.get(`/api/orders/${createdData.order.id}`);
    expect(((await read.json()) as { order: { payment: string } }).order.payment).toBe("PAID");

    // The order shows up in the account history, marked paid.
    await page.goto("/en/account/orders");
    const card = page.getByTestId("account-order-card").filter({
      hasText: createdData.order.id.slice(0, 8),
    });
    await expect(card).toBeVisible();
    await expect(card.getByText("Paid", { exact: true })).toBeVisible();
    await expect(card.getByText("Ela Original")).toBeVisible();

    // Now the review form unlocks on the product page.
    await page.goto("/en/shop/ela/original");
    await expect(page.getByRole("heading", { name: "Review this drink" })).toBeVisible();
    // Click the star's <label> (the visible control) — the radio
    // input itself is sr-only, and a force-click on it does not
    // reliably register in Firefox.
    await page.locator('label:has(input[name="review-rating"][value="5"])').click();
    await expect(page.getByLabel("5 of 5 stars")).toBeChecked();
    await page.getByLabel("Your review (optional)").fill("Silky, dark, exactly right.");
    await page.getByRole("button", { name: "Post review" }).click();

    // The review renders in the list and the aggregate appears.
    const reviewCard = page.getByTestId("review-card").filter({
      hasText: "Silky, dark, exactly right.",
    });
    await expect(reviewCard).toBeVisible();
    await expect(page.getByText("1 review").first()).toBeVisible();
  });
});
