import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { OrderDTO } from "@/lib/types";
import { getOrder } from "@/lib/store";
import PaymentFailedPage, { OrderLine } from "./page";

/**
 * Payment failure page tests (Phase 0 fix).
 *
 * The failure copy always renders, but the order number and total
 * render only when `?order=` names an order that actually exists —
 * the id is verified server-side instead of echoed back blindly.
 * The order line is awaited directly, like the home page tests do:
 * an async component behind Suspense cannot be awaited by React
 * Testing Library's client renderer.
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

const mockGetOrder = vi.mocked(getOrder);

const failedOrder: OrderDTO = {
  id: "order-9",
  status: "RECEIVED",
  items: [{ id: "item-1", drinkId: "ela-caramel", qty: 1, priceToman: 195_000 }],
  customerName: "Test Reviewer",
  phone: "09123456789",
  totalToman: 195_000,
  payment: "FAILED",
  paymentAuthority: "mock-authority",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

async function renderOrderLine(locale: "fa" | "en", searchParams: { order?: string }) {
  const ui = await OrderLine({
    searchParams: Promise.resolve(searchParams),
    locale,
  });
  return render(<>{ui}</>);
}

beforeEach(() => {
  mockGetOrder.mockReset();
});

describe("payment failed page", () => {
  it("renders the failure heading and back-home link in the page shell", async () => {
    const ui = await PaymentFailedPage({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({}),
    });
    render(ui);

    expect(screen.getByRole("heading", { name: "Payment didn't go through" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back home" })).toHaveAttribute("href", "/");
  });

  it("renders no order line when there is no order param", async () => {
    await renderOrderLine("en", {});

    expect(screen.queryByText(/Order number/)).not.toBeInTheDocument();
    expect(mockGetOrder).not.toHaveBeenCalled();
  });

  it("renders no order line for an unknown order id", async () => {
    mockGetOrder.mockResolvedValue(null);
    await renderOrderLine("en", { order: "no-such-order" });

    expect(screen.queryByText(/Order number/)).not.toBeInTheDocument();
    expect(screen.queryByText("no-such-order")).not.toBeInTheDocument();
  });

  it("shows the order number and total for a real order", async () => {
    mockGetOrder.mockResolvedValue(failedOrder);
    await renderOrderLine("en", { order: "order-9" });

    expect(screen.getByText("order-9")).toBeInTheDocument();
    expect(screen.getByText("195,000 T")).toBeInTheDocument();
  });
});
