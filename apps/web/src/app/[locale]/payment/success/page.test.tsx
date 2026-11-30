import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { OrderDTO } from "@/lib/types";
import { getOrder } from "@/lib/store";
import PaymentSuccessPage, { PaymentResult } from "./page";

/**
 * Payment success page verification tests (Phase 0 fix).
 *
 * The success state must be earned: the page looks the order up
 * server-side and shows the checkmark copy only for an order that
 * exists AND is PAID. Direct visits, unknown ids and unpaid orders
 * get the neutral "couldn't confirm" state.
 *
 * The result component is awaited directly (the pattern page.test.tsx
 * uses for the home page): an async component behind Suspense cannot
 * be awaited by React Testing Library's client renderer.
 */
vi.mock("@/lib/store", () => ({ getOrder: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    className,
    children,
  }: {
    href: string;
    className?: string;
    children: ReactNode;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

// The live tracker is covered by its own tests; stub it so these
// tests assert only the page's verification logic.
vi.mock("@/components/OrderStatus", () => ({
  OrderStatus: ({ orderId }: { orderId: string }) => (
    <div data-testid="order-status">{orderId}</div>
  ),
}));

const mockGetOrder = vi.mocked(getOrder);

function makeOrder(payment: OrderDTO["payment"]): OrderDTO {
  return {
    id: "order-1",
    status: "RECEIVED",
    items: [{ id: "item-1", drinkId: "ela-caramel", qty: 1, priceToman: 195_000 }],
    customerName: "Test Reviewer",
    phone: "09123456789",
    totalToman: 195_000,
    payment,
    paymentAuthority: "mock-authority",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

async function renderResult(locale: "fa" | "en", searchParams: { order?: string }) {
  const ui = await PaymentResult({
    searchParams: Promise.resolve(searchParams),
    locale,
  });
  return render(<>{ui}</>);
}

beforeEach(() => {
  mockGetOrder.mockReset();
});

describe("payment success page", () => {
  it("renders the page shell with a back-home link", async () => {
    mockGetOrder.mockResolvedValue(null);
    const ui = await PaymentSuccessPage({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({}),
    });
    render(ui);
    expect(screen.getByRole("link", { name: "Back home" })).toHaveAttribute("href", "/");
  });

  it("shows the unconfirmed state when visited with no order param", async () => {
    await renderResult("en", {});

    expect(
      screen.getByRole("heading", { name: "We couldn't confirm this payment" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Payment successful")).not.toBeInTheDocument();
    expect(screen.queryByTestId("order-status")).not.toBeInTheDocument();
    expect(mockGetOrder).not.toHaveBeenCalled();
  });

  it("shows the unconfirmed state for an unknown order id", async () => {
    mockGetOrder.mockResolvedValue(null);
    await renderResult("en", { order: "no-such-order" });

    expect(
      screen.getByRole("heading", { name: "We couldn't confirm this payment" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Payment successful")).not.toBeInTheDocument();
    expect(screen.queryByTestId("order-status")).not.toBeInTheDocument();
  });

  it("shows the unconfirmed state when the order exists but is not PAID", async () => {
    mockGetOrder.mockResolvedValue(makeOrder("PENDING"));
    await renderResult("en", { order: "order-1" });

    expect(
      screen.getByRole("heading", { name: "We couldn't confirm this payment" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Payment successful")).not.toBeInTheDocument();
    expect(screen.queryByTestId("order-status")).not.toBeInTheDocument();
  });

  it("shows success with order number, total and tracker for a PAID order", async () => {
    mockGetOrder.mockResolvedValue(makeOrder("PAID"));
    await renderResult("en", { order: "order-1" });

    expect(screen.getByRole("heading", { name: "Payment successful" })).toBeInTheDocument();
    // Once in the order line, once inside the tracker stub.
    expect(screen.getAllByText("order-1")).toHaveLength(2);
    expect(screen.getByText("195,000 T")).toBeInTheDocument();
    expect(screen.getByTestId("order-status")).toHaveTextContent("order-1");
  });

  it("formats the total in Persian for a PAID order in fa", async () => {
    mockGetOrder.mockResolvedValue(makeOrder("PAID"));
    await renderResult("fa", { order: "order-1" });

    expect(screen.getByRole("heading", { name: "پرداخت انجام شد" })).toBeInTheDocument();
    expect(screen.getByText("۱۹۵٬۰۰۰ تومان")).toBeInTheDocument();
  });
});
