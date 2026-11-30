import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { cookies } from "next/headers";
import GlobalNotFound, { metadata } from "./global-not-found";

/**
 * Global 404 tests (Phase 0 fix): the page carries a real <title>
 * via its metadata export, and its primary language follows the
 * NEXT_LOCALE cookie instead of always rendering Persian first.
 */
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const mockCookies = vi.mocked(cookies);

function setLocaleCookie(value: string | undefined) {
  mockCookies.mockResolvedValue({
    get: (name: string) =>
      name === "NEXT_LOCALE" && value !== undefined ? { name, value } : undefined,
  } as unknown as Awaited<ReturnType<typeof cookies>>);
}

beforeEach(() => {
  mockCookies.mockReset();
});

describe("global not-found", () => {
  it("exports a proper page title", () => {
    expect(metadata.title).toBe("404 — This cup is empty | Ela");
  });

  it("renders English first with lang=en dir=ltr for an en visitor", async () => {
    setLocaleCookie("en");
    const ui = await GlobalNotFound();
    render(ui);

    // React hoists the <html> element onto the real document.
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByRole("heading", { name: "This cup is empty…" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the flavors" })).toHaveAttribute(
      "href",
      "/en",
    );
  });

  it("renders Persian first with lang=fa dir=rtl for a fa visitor", async () => {
    setLocaleCookie("fa");
    const ui = await GlobalNotFound();
    render(ui);

    expect(document.documentElement.lang).toBe("fa");
    expect(document.documentElement.dir).toBe("rtl");
    expect(screen.getByRole("heading", { name: "این فنجان خالی است…" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "بازگشت به طعم‌ها" })).toHaveAttribute("href", "/fa");
  });

  it("defaults to Persian when there is no locale cookie", async () => {
    setLocaleCookie(undefined);
    const ui = await GlobalNotFound();
    render(ui);

    expect(document.documentElement.lang).toBe("fa");
    expect(screen.getByRole("heading", { name: "این فنجان خالی است…" })).toBeInTheDocument();
  });
});
