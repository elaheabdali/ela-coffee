/**
 * Admin route-handler tests (Phase 2). Same setup as api.test.ts:
 * no DATABASE_URL, so the in-memory fallback is the data layer, and
 * rate limits + memory state reset between tests. ADMIN_PASSWORD is
 * stubbed per test file run; the "disabled" describe deletes it.
 */
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as loginPOST } from "@/app/api/admin/login/route";
import { POST as logoutPOST } from "@/app/api/admin/logout/route";
import { PATCH as orderPATCH } from "@/app/api/admin/orders/[id]/route";
import { PATCH as reservationPATCH } from "@/app/api/admin/reservations/[id]/route";
import { ADMIN_COOKIE, createAdminToken } from "@/lib/admin-auth";
import { resetMemoryStore } from "@/lib/memory-store";
import { resetRateLimits } from "@/lib/rate-limit";
import {
  adminCounts,
  createContactMessage,
  createOrder,
  createReservation,
  getOrder,
  getReservation,
  listContactMessages,
  listOrders,
  listReservations,
  listSubscribers,
  subscribeNewsletter,
  updateOrderStatus,
} from "@/lib/store";

const PASSWORD = "admin-test-password";

function request(
  url: string,
  method: string,
  body?: unknown,
  headers?: Record<string, string>,
): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json", Origin: "http://x", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function authedRequest(url: string, method: string, body?: unknown): Request {
  return request(url, method, body, { Cookie: `${ADMIN_COOKIE}=${createAdminToken()}` });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

async function seedOrder() {
  return createOrder({
    items: [{ drinkId: "ela-original", qty: 1 }],
    customerName: "Elahe Test",
    phone: "09123456789",
  });
}

async function seedReservation() {
  return createReservation({
    name: "Elahe Test",
    phone: "09123456789",
    date: new Date(Date.now() + 86_400_000),
    guests: 2,
  });
}

beforeEach(() => {
  process.env.ADMIN_PASSWORD = PASSWORD;
  resetMemoryStore();
  resetRateLimits();
});

afterEach(() => {
  delete process.env.ADMIN_PASSWORD;
});

describe("POST /api/admin/login", () => {
  it("rejects a wrong password with a generic 401 and sets no cookie", async () => {
    const response = await loginPOST(
      request("http://x/api/admin/login", "POST", { password: "nope" }),
    );
    expect(response.status).toBe(401);
    expect((await readJson(response)).error).toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(response.cookies.get(ADMIN_COOKIE)).toBeUndefined();
  });

  it("accepts the right password and sets an httpOnly session cookie", async () => {
    const response = await loginPOST(
      request("http://x/api/admin/login", "POST", { password: PASSWORD }),
    );
    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ ok: true });
    const cookie = response.cookies.get(ADMIN_COOKIE);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.path).toBe("/");
  });

  it("validates the body", async () => {
    const response = await loginPOST(request("http://x/api/admin/login", "POST", {}));
    expect(response.status).toBe(400);
  });

  it("answers 503 when admin is not configured", async () => {
    delete process.env.ADMIN_PASSWORD;
    const response = await loginPOST(
      request("http://x/api/admin/login", "POST", { password: PASSWORD }),
    );
    expect(response.status).toBe(503);
    expect((await readJson(response)).error).toMatchObject({ code: "ADMIN_NOT_CONFIGURED" });
  });
});

describe("POST /api/admin/logout", () => {
  it("clears the session cookie", async () => {
    const response = await logoutPOST(authedRequest("http://x/api/admin/logout", "POST"));
    expect(response.status).toBe(200);
    const cookie = response.cookies.get(ADMIN_COOKIE);
    expect(cookie?.value).toBe("");
    expect(cookie?.maxAge).toBe(0);
  });
});

describe("PATCH /api/admin/orders/[id]", () => {
  it("returns 401 without a session", async () => {
    const order = await seedOrder();
    const response = await orderPATCH(
      request(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "PREPARING" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(response.status).toBe(401);
    expect((await getOrder(order.id))?.status).toBe("RECEIVED");
  });

  it("returns 401 with a forged session cookie", async () => {
    const order = await seedOrder();
    const response = await orderPATCH(
      request(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "PREPARING" }, {
        Cookie: `${ADMIN_COOKIE}=forged.token`,
      }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(response.status).toBe(401);
  });

  it("answers 503 when admin is not configured", async () => {
    const order = await seedOrder();
    delete process.env.ADMIN_PASSWORD;
    const response = await orderPATCH(
      request(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "PREPARING" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(response.status).toBe(503);
  });

  it("moves an order forward and returns the updated DTO", async () => {
    const order = await seedOrder();
    const response = await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "PREPARING" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(response.status).toBe(200);
    const data = await readJson(response);
    expect(data.order).toMatchObject({ id: order.id, status: "PREPARING" });
    expect((await getOrder(order.id))?.status).toBe("PREPARING");
  });

  it("allows skipping ahead and treats the same status as a no-op", async () => {
    const order = await seedOrder();
    const skip = await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "READY" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(skip.status).toBe(200);

    const noop = await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "READY" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(noop.status).toBe(200);
    expect((await readJson(noop)).order).toMatchObject({ status: "READY" });
  });

  it("rejects a backward transition with 400 and changes nothing", async () => {
    const order = await seedOrder();
    await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "PREPARING" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    const response = await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "RECEIVED" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(response.status).toBe(400);
    expect((await readJson(response)).error).toMatchObject({
      code: "INVALID_STATUS_TRANSITION",
    });
    expect((await getOrder(order.id))?.status).toBe("PREPARING");
  });

  it("treats DONE as terminal", async () => {
    const order = await seedOrder();
    await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "DONE" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    const response = await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "READY" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(response.status).toBe(400);
    expect((await getOrder(order.id))?.status).toBe("DONE");
  });

  it("404s an unknown order and 400s an unknown status", async () => {
    const missing = await orderPATCH(
      authedRequest("http://x/api/admin/orders/nope-123", "PATCH", { status: "READY" }),
      { params: Promise.resolve({ id: "nope-123" }) },
    );
    expect(missing.status).toBe(404);

    const order = await seedOrder();
    const badStatus = await orderPATCH(
      authedRequest(`http://x/api/admin/orders/${order.id}`, "PATCH", { status: "SHIPPED" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(badStatus.status).toBe(400);
  });
});

describe("store admin reads", () => {
  it("lists orders newest first with items, and counts by status", async () => {
    const first = await seedOrder();
    const second = await seedOrder();
    await updateOrderStatus(second.id, "PREPARING");

    const orders = await listOrders();
    expect(orders.map((o) => o.id)).toEqual([second.id, first.id]);
    expect(orders[0]?.items).toHaveLength(1);

    const counts = await adminCounts();
    expect(counts.ordersByStatus).toEqual({ RECEIVED: 1, PREPARING: 1, READY: 0, DONE: 0 });
    expect(counts.pendingReservations).toBe(0);
  });

  it("lists reservations, messages and subscribers newest first", async () => {
    await seedReservation();
    const later = await seedReservation();
    await createContactMessage({ name: "A", contact: "a@example.com", message: "one" });
    await createContactMessage({ name: "B", contact: "b@example.com", message: "two" });
    await subscribeNewsletter("one@example.com", "fa");
    await subscribeNewsletter("two@example.com", "en");

    expect((await listReservations()).map((r) => r.id)).toContain(later.id);
    expect((await listContactMessages()).map((m) => m.message)).toEqual(["two", "one"]);
    expect((await listSubscribers()).map((s) => s.email)).toEqual([
      "two@example.com",
      "one@example.com",
    ]);

    const counts = await adminCounts();
    expect(counts.pendingReservations).toBe(2);
    expect(counts.messages).toBe(2);
    expect(counts.subscribers).toBe(2);
  });

  it("respects the list limit", async () => {
    await seedOrder();
    await seedOrder();
    await seedOrder();
    expect(await listOrders(2)).toHaveLength(2);
  });
});

describe("PATCH /api/admin/reservations/[id]", () => {
  it("returns 401 without a session", async () => {
    const reservation = await seedReservation();
    const response = await reservationPATCH(
      request(`http://x/api/admin/reservations/${reservation.id}`, "PATCH", {
        status: "CONFIRMED",
      }),
      { params: Promise.resolve({ id: reservation.id }) },
    );
    expect(response.status).toBe(401);
    expect((await getReservation(reservation.id))?.status).toBe("PENDING");
  });

  it("updates the status and returns the DTO", async () => {
    const reservation = await seedReservation();
    const response = await reservationPATCH(
      authedRequest(`http://x/api/admin/reservations/${reservation.id}`, "PATCH", {
        status: "CONFIRMED",
      }),
      { params: Promise.resolve({ id: reservation.id }) },
    );
    expect(response.status).toBe(200);
    expect((await readJson(response)).reservation).toMatchObject({
      id: reservation.id,
      status: "CONFIRMED",
    });
    expect((await getReservation(reservation.id))?.status).toBe("CONFIRMED");
  });

  it("allows moving back (a cancelled reservation can be re-confirmed)", async () => {
    const reservation = await seedReservation();
    await reservationPATCH(
      authedRequest(`http://x/api/admin/reservations/${reservation.id}`, "PATCH", {
        status: "CANCELLED",
      }),
      { params: Promise.resolve({ id: reservation.id }) },
    );
    const response = await reservationPATCH(
      authedRequest(`http://x/api/admin/reservations/${reservation.id}`, "PATCH", {
        status: "CONFIRMED",
      }),
      { params: Promise.resolve({ id: reservation.id }) },
    );
    expect(response.status).toBe(200);
    expect((await getReservation(reservation.id))?.status).toBe("CONFIRMED");
  });

  it("404s an unknown reservation", async () => {
    const response = await reservationPATCH(
      authedRequest("http://x/api/admin/reservations/nope-123", "PATCH", { status: "CONFIRMED" }),
      { params: Promise.resolve({ id: "nope-123" }) },
    );
    expect(response.status).toBe(404);
  });
});
