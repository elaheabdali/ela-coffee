/**
 * Reviews + checkout linking tests (Phase 3). Run against the
 * in-memory fallback (no DATABASE_URL here): eligibility is a PAID
 * order containing the drink, reviews upsert per customer+drink,
 * and order creation takes the customer id from the session cookie
 * ONLY — a forged body value is ignored.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as meGET, PATCH as mePATCH } from "@/app/api/auth/me/route";
import { POST as ordersPOST } from "@/app/api/orders/route";
import { POST as reviewsPOST } from "@/app/api/reviews/route";
import { CUSTOMER_COOKIE, createCustomerToken, requestOtp, verifyOtp } from "@/lib/customer-auth";
import { resetMemoryStore } from "@/lib/memory-store";
import { resetRateLimits } from "@/lib/rate-limit";
import {
  createOrUpdateReview,
  createOrder,
  customerHasPurchasedDrink,
  listReviewsByDrink,
  reviewAggregate,
  updateOrderPayment,
  upsertCustomerByPhone,
} from "@/lib/store";
import type { CustomerDTO } from "@/lib/types";

const PHONE = "09123456789";

beforeEach(() => {
  process.env.ADMIN_PASSWORD = "<MASKED_SECRET_003>";
  process.env.DEMO_OTP = "true";
  resetMemoryStore();
  resetRateLimits();
});

afterEach(() => {
  delete process.env.ADMIN_PASSWORD;
  delete process.env.DEMO_OTP;
});

function jsonRequest(url: string, body: unknown, headers?: Record<string, string>): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://x", ...headers },
    body: JSON.stringify(body),
  });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

async function signIn(phone: string = PHONE): Promise<CustomerDTO> {
  const requested = await requestOtp(phone);
  if (!requested.ok || !requested.demoCode) throw new Error("OTP request failed in test setup");
  const verified = await verifyOtp(phone, requested.demoCode);
  if (!verified.ok) throw new Error("OTP verify failed in test setup");
  return verified.customer;
}

function cookieFor(customerId: string): Record<string, string> {
  return { Cookie: `${CUSTOMER_COOKIE}=${createCustomerToken(customerId)}` };
}

/** A signed-in customer with a PAID order for ela-original. */
async function paidCustomer(phone: string = PHONE): Promise<CustomerDTO> {
  const customer = await signIn(phone);
  const order = await createOrder(
    {
      items: [{ drinkId: "ela-original", qty: 1 }],
      customerName: "Buyer",
      phone,
      customerId: customer.id,
    },
    undefined,
  );
  await updateOrderPayment(order.id, "PAID", "mock-authority");
  return customer;
}

describe("review eligibility", () => {
  it("requires a PAID order containing the drink", async () => {
    const customer = await signIn();
    expect(await customerHasPurchasedDrink(customer.id, "ela-original")).toBe(false);

    const order = await createOrder(
      {
        items: [{ drinkId: "ela-original", qty: 1 }],
        customerName: "Buyer",
        phone: PHONE,
        customerId: customer.id,
      },
      undefined,
    );
    // Placed but unpaid: still not eligible.
    expect(await customerHasPurchasedDrink(customer.id, "ela-original")).toBe(false);

    await updateOrderPayment(order.id, "PAID", "mock-authority");
    expect(await customerHasPurchasedDrink(customer.id, "ela-original")).toBe(true);
    // A paid order for one drink unlocks nothing else.
    expect(await customerHasPurchasedDrink(customer.id, "ela-mocha")).toBe(false);
  });

  it("does not count another customer's paid order", async () => {
    await paidCustomer();
    const other = await upsertCustomerByPhone("09120000000");
    expect(await customerHasPurchasedDrink(other.id, "ela-original")).toBe(false);
  });
});

describe("review upsert + aggregate", () => {
  it("keeps one review per customer per drink and averages correctly", async () => {
    const first = await upsertCustomerByPhone(PHONE);
    const second = await upsertCustomerByPhone("09120000000");

    await createOrUpdateReview({
      drinkId: "ela-original",
      customerId: first.id,
      rating: 5,
      body: "Great",
    });
    await createOrUpdateReview({
      drinkId: "ela-original",
      customerId: second.id,
      rating: 3,
      body: null,
    });
    expect(await reviewAggregate("ela-original")).toEqual({ average: 4, count: 2 });

    // Editing replaces — the count must not grow.
    const edited = await createOrUpdateReview({
      drinkId: "ela-original",
      customerId: first.id,
      rating: 1,
      body: "Changed my mind",
    });
    expect(edited.rating).toBe(1);
    expect(await reviewAggregate("ela-original")).toEqual({ average: 2, count: 2 });
    const list = await listReviewsByDrink("ela-original");
    expect(list).toHaveLength(2);
    expect(list.find((r) => r.customerId === first.id)?.body).toBe("Changed my mind");
  });
});

describe("POST /api/reviews", () => {
  it("rejects signed-out callers with 401", async () => {
    const response = await reviewsPOST(
      jsonRequest("http://x/api/reviews", { drinkId: "ela-original", rating: 5 }),
    );
    expect(response.status).toBe(401);
  });

  it("rejects signed-in non-buyers with 403", async () => {
    const customer = await signIn();
    const response = await reviewsPOST(
      jsonRequest(
        "http://x/api/reviews",
        { drinkId: "ela-original", rating: 5 },
        cookieFor(customer.id),
      ),
    );
    expect(response.status).toBe(403);
    expect(((await readJson(response)).error as { code: string }).code).toBe(
      "REVIEW_NOT_ELIGIBLE",
    );
  });

  it("rejects an out-of-range rating with 400", async () => {
    const customer = await paidCustomer();
    const response = await reviewsPOST(
      jsonRequest(
        "http://x/api/reviews",
        { drinkId: "ela-original", rating: 6 },
        cookieFor(customer.id),
      ),
    );
    expect(response.status).toBe(400);
  });

  it("accepts a verified buyer and persists the review", async () => {
    const customer = await paidCustomer();
    const response = await reviewsPOST(
      jsonRequest(
        "http://x/api/reviews",
        { drinkId: "ela-original", rating: 5, body: "Silky and dark." },
        cookieFor(customer.id),
      ),
    );
    expect(response.status).toBe(201);
    const list = await listReviewsByDrink("ela-original");
    expect(list).toHaveLength(1);
    expect(list[0]?.rating).toBe(5);
    expect(list[0]?.body).toBe("Silky and dark.");
  });
});

describe("checkout linking", () => {
  it("attaches the session customer to the order", async () => {
    const customer = await signIn();
    const response = await ordersPOST(
      jsonRequest(
        "http://x/api/orders",
        {
          items: [{ drinkId: "ela-original", qty: 1 }],
          customerName: "Elahe Test",
          phone: PHONE,
        },
        { ...cookieFor(customer.id), "Idempotency-Key": "link-1" },
      ),
    );
    expect(response.status).toBe(201);
    const data = (await readJson(response)) as { order: { customerId?: string | null } };
    expect(data.order.customerId).toBe(customer.id);
  });

  it("ignores a forged customerId in the body", async () => {
    const customer = await signIn();
    const forged = await upsertCustomerByPhone("09120000000");
    const response = await ordersPOST(
      jsonRequest(
        "http://x/api/orders",
        {
          items: [{ drinkId: "ela-original", qty: 1 }],
          customerName: "Elahe Test",
          phone: PHONE,
          customerId: forged.id,
        },
        { ...cookieFor(customer.id), "Idempotency-Key": "link-2" },
      ),
    );
    expect(response.status).toBe(201);
    const data = (await readJson(response)) as { order: { customerId?: string | null } };
    // The session wins; the body's claim never reaches the order.
    expect(data.order.customerId).toBe(customer.id);
  });

  it("keeps guest checkout anonymous", async () => {
    const response = await ordersPOST(
      jsonRequest(
        "http://x/api/orders",
        {
          items: [{ drinkId: "ela-original", qty: 1 }],
          customerName: "Guest",
          phone: PHONE,
          customerId: "whoever",
        },
        { "Idempotency-Key": "link-3" },
      ),
    );
    expect(response.status).toBe(201);
    const data = (await readJson(response)) as { order: { customerId?: string | null } };
    expect(data.order.customerId ?? null).toBeNull();
  });
});

describe("/api/auth/me", () => {
  it("401s signed-out, then serves and updates the profile", async () => {
    const anonymous = await meGET(new Request("http://x/api/auth/me"));
    expect(anonymous.status).toBe(401);

    const customer = await signIn();
    const headers = cookieFor(customer.id);
    const me = await meGET(new Request("http://x/api/auth/me", { headers }));
    expect(me.status).toBe(200);
    expect(((await readJson(me)).customer as { phone: string }).phone).toBe(PHONE);

    const patched = await mePATCH(
      jsonRequest("http://x/api/auth/me", { name: "Elahe" }, headers),
    );
    expect(patched.status).toBe(200);
    expect(((await readJson(patched)).customer as { name: string }).name).toBe("Elahe");
  });
});
