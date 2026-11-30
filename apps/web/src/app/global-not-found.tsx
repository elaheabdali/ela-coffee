import type { Metadata } from "next";
import { cookies } from "next/headers";
import { toFaDigits } from "@ela-coffee/i18n";
import "./globals.css";

/**
 * Branded 404 for URLs that match no route at all (e.g. /fa/does-not-exist).
 *
 * Next.js 16 renders `not-found.tsx` only when `notFound()` is thrown
 * inside a segment; unmatched routes need `global-not-found.tsx`
 * (experimental `globalNotFound` flag in next.config.ts). This file
 * bypasses every layout, so it renders its own <html>/<body>, imports
 * globals.css itself, and carries both languages inline — next-intl is
 * not available here. Fonts fall back to system sans on this page only
 * (next/font variables live in [locale]/layout.tsx, which is bypassed);
 * the brand tokens and dark background still apply.
 *
 * The primary language follows the visitor's NEXT_LOCALE cookie (the
 * same hint next-intl keeps in sync with the URL locale): an English
 * visitor gets English first with lang="en" dir="ltr", a Persian
 * visitor gets Persian first. The other language stays as a secondary
 * line, and with no cookie the site default (fa) wins.
 */
export const metadata: Metadata = {
  title: "404 — This cup is empty | Ela",
  description: "The page you were looking for has moved or never existed.",
};

/**
 * Blocking route: the primary language is read from the NEXT_LOCALE
 * cookie per request, which Cache Components cannot prerender. Without
 * this opt-out the production build fails on `/_not-found`
 * ("uncached or runtime data during prerendering").
 */
export const instant = false;

const COPY = {
  fa: {
    digits: toFaDigits("404"),
    title: "این فنجان خالی است…",
    body: "صفحه‌ای که دنبالش بودی جابه‌جا شده یا هرگز وجود نداشته است.",
    back: "بازگشت به طعم‌ها",
    home: "/fa",
  },
  en: {
    digits: "404",
    title: "This cup is empty…",
    body: "The page you were looking for has moved or never existed.",
    back: "Back to the flavors",
    home: "/en",
  },
} as const;

export default async function GlobalNotFound() {
  const cookieStore = await cookies();
  const locale = cookieStore.get("NEXT_LOCALE")?.value === "en" ? "en" : "fa";
  const primary = COPY[locale];
  const secondary = COPY[locale === "en" ? "fa" : "en"];

  return (
    <html lang={locale} dir={locale === "fa" ? "rtl" : "ltr"} data-brand="ela">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col items-center justify-center gap-4 px-5 text-center">
          <p className="text-8xl font-black tracking-[-0.02em]">{primary.digits}</p>
          <h1 className="text-3xl font-bold">{primary.title}</h1>
          <p className="max-w-md text-muted-foreground">{primary.body}</p>
          <p
            className="max-w-md text-sm text-muted-foreground"
            lang={locale === "en" ? "fa" : "en"}
            dir={locale === "en" ? "rtl" : "ltr"}
          >
            {secondary.title} {secondary.body}
          </p>
          <a
            href={primary.home}
            className="mt-2 inline-flex items-center rounded-full bg-primary px-5 py-2.5 font-medium text-primary-foreground"
          >
            {primary.back}
          </a>
        </main>
      </body>
    </html>
  );
}
