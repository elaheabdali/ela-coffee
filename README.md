# ela-coffee

Bilingual (fa default, en) rebuild of the Ela coffee-shop template as a
production Next.js app — a real client deliverable and flagship portfolio
piece. One single page, two brands (coffee `ela` / matcha `midori`)
switched client-side, plus the features the reference does not have: cart,
checkout/reservation with live order status, and Iranian contact channels.

**Live:** [ela-coffee-yi88.vercel.app](https://ela-coffee-yi88.vercel.app)
· **Repo:** [github.com/elaheabdali/ela-coffee](https://github.com/elaheabdali/ela-coffee)
· **CI:** GitHub Actions — `check` (typecheck / lint / test / build /
`pnpm audit`) + `e2e` (Playwright) — green on `master`.

- **Source of truth for fidelity:** `docs/reference-audit.md` (+ visual
  baseline in `docs/reference-baseline/`)
- **Architecture & decisions:** `docs/architecture.md`
- **Phase reports (Persian tutorials):** `docs/fa/phase-01-architecture.md`
  through `docs/fa/phase-11-deploy.md`, plus the handover checklist in
  `docs/fa/handover-checklist.md`
- **Assets:** `ASSETS.md` (licence status: claimed by the client, not yet
  verified — see `docs/reference-audit.md` §9)
- **Quality report:** `docs/qa-report.md` (measured performance &
  accessibility numbers — no Lighthouse score; see below)
- **Resume bullets:** `docs/resume-bullets.md` (measured numbers only)

## Features

- **Flavour wheel** — the reference's signature interaction, rebuilt 1:1:
  drag/swipe, scroll-linked cycling in a 300vh sticky hero, keyboard
  navigation (mirrored in RTL), dots, featured flavours, Surprise me.
  Exact reference geometry and keyframes (`ela-wheel-in` 1.6s,
  `ela-pour` 1.2s, float 7s, marquee 48s, word stagger 65ms).
- **Two brands, one page** — coffee `ela` / matcha `midori` switched
  client-side (`html[data-brand]`); the whole theme follows.
- **Menu, story, process, origins, join** — 12 drinks (6 iced lattes +
  6 iced matchas), tasting-notes dialogs, reservation + newsletter +
  contact forms.
- **Bag → real checkout** — cart with live order status (SSE + polling
  fallback), server-side pricing (a forged client total is ignored),
  idempotency keys, PaymentPort abstraction (Mock by default, Zarinpal
  sandbox with a verified callback — the callback resolves the order
  by authority, verifies server-side and marks it PAID or FAILED; the
  result pages re-verify the order before showing an outcome).
- **Bilingual, Persian-first** — `/fa` (default, full RTL, Vazirmatn,
  Jalali dates, Persian digits, Toman prices, Iranian phone validation)
  and `/en`; 104 dictionary keys per locale, enforced by test.
- **SEO** — per-locale metadata, hreflang (fa/en + x-default), Open
  Graph/Twitter cards, JSON-LD (`CafeOrCoffeeShop` + 12-drink menu +
  `BreadcrumbList`), real `sitemap.xml` + `robots.txt`, branded 404/500.
- **Security** — strict headers (CSP, HSTS, `X-Frame-Options: DENY`),
  same-origin CSRF checks on mutating routes, Zod validation, honeypot +
  rate limits; see `SECURITY.md`.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict, no `any`) ·
Tailwind CSS v4 · next-intl (`/fa`, `/en`) · Zustand · TanStack Query ·
React Hook Form + Zod · Prisma + Postgres (Neon — connected in
production since the Phase 0 hardening pass, 2026-11-30; the
seed-JSON/in-memory fallback remains for local dev without a
`DATABASE_URL`) · Vitest + Playwright · pnpm workspaces.

Motion is hand-rolled CSS + IntersectionObserver (no animation library),
reproducing the reference's keyframes 1:1 — see `apps/web/src/app/globals.css`.

## Scripts

```bash
pnpm install            # install (frozen lockfile)
pnpm dev                # dev server → http://localhost:3000/fa
pnpm typecheck          # tsc --noEmit in every package
pnpm lint               # ESLint across the repo
pnpm test               # Vitest (run once) — 371 tests in 41 files
pnpm test:watch         # Vitest in watch mode
pnpm build              # production build
pnpm format             # Prettier --write
```

E2E lives in the web app: `pnpm --filter web test:e2e` (Playwright —
functional suite incl. 6 shop/product specs + 10 visual, both locales;
20 visual baselines at 5 widths in `apps/web/tests/visual/baseline/`).

## Structure

```
apps/web/            # the only app in v1
packages/ui/         # design system (React + Tailwind only)
packages/i18n/       # fa/en dictionaries + formatters (Jalali, Toman, fa digits)
packages/config/     # shared TypeScript / ESLint / Prettier presets
docs/                # audit, architecture, per-phase reports, QA report
assets-original/     # supplied template assets — never modified
```

## Deploy

Vercel project `ela-coffee-yi88`, Root Directory `apps/web`, Build
`pnpm --filter web build`. Every push to `master` auto-deploys to
production; other branches/PRs get Preview deployments. Environment
variables live in the Vercel dashboard (never in git): see
`.env.example` and `docs/fa/handover-checklist.md` §4.

> **Neon is connected** (Phase 0 hardening, 2026-11-30): production
> runs on the Neon Postgres project `ela-coffee` (eu-central-1) via
> the `DATABASE_URL` env var in Vercel; migrations `20261124190000_init`
> and `20261130130000_drink_slug_brand_unique` are applied and the
> 12-drink catalogue is seeded. Without `DATABASE_URL` the app still
> falls back to the seed-JSON / in-memory store (local dev only).

> **Shop + product pages** (Phase 1 pass, 2026-11-30): `/[locale]/shop`
> lists the full catalogue with URL-synced search / brand filter /
> sorting, and `/[locale]/shop/[brand]/[slug]` is a real product page
> whose milk / sweetness / size options are selectable and priced
> (16 oz +30,000 T, 20 oz +60,000 T, oat/almond milk +15,000 T) by one
> shared pricing module used by the bag, the page and the server —
> orders persist the chosen options (`OrderItem.optionsJson`,
> migration `20261130160000`) and the server always recomputes the
> price. Verified live with a 16 oz order: 180,000 → 210,000 T.

> **Admin panel** (Phase 2 pass, 2026-11-30): `/[locale]/admin` —
> password-gated (the `ADMIN_PASSWORD` env var; unset means the panel
> is disabled, there is no default password) with an HMAC-signed
> httpOnly session cookie, login rate limiting and timing-safe
> comparisons. Dashboard counts, orders with forward-only status
> transitions (RECEIVED → PREPARING → READY → DONE) that reach the
> customer's live tracker via the existing SSE stream, and inbox
> pages for reservations (status editable), contact messages and
> newsletter subscribers.

> **Customer accounts + verified reviews** (Phase 3 pass,
> 2026-11-30): phone + OTP sign-in (codes stored SHA-256-hashed,
> 5-minute expiry, attempt burn, rate limits; SMS delivery is a stub
> behind `SMS_API_KEY`, and `DEMO_OTP=true` surfaces the code in the
> UI for review), a 30-day HMAC session whose key is domain-separated
> from the admin token, order history, and checkout that links orders
> to the signed-in customer server-side. Reviews are verified-purchase
> only (a PAID order containing the drink), one per customer per
> drink, and the product page's star aggregate is computed from those
> real reviews (migration `20261130180000_customers_reviews`).

## Status

- Phase 0 (audit) — done, confirmed.
- Phase 1 (architecture) — done, confirmed.
- Phase 2 (monorepo scaffold & tooling) — done, confirmed.
- Phase 3 (design system, 10 components) — done, confirmed.
- Phase 4 (pages & animations) — done, confirmed.
- Phase 5 (i18n/RTL) — done, confirmed.
- Phase 6 (backend, data & real-time) — done, confirmed.
- Phase 7 (security hardening) — done, confirmed.
- Phase 8 (SEO) — done, confirmed.
- Phase 9 (performance & accessibility) — done, confirmed.
- Phase 10 (testing & debugging) — done, confirmed.
- Phase 11 (CI/CD, GitHub, Vercel) — done, confirmed. CI green
  (run 45576282908); production live at
  https://ela-coffee-yi88.vercel.app.
- Phase 12 (docs & handover) — this phase. Includes the Kuro → Ela
  rebrand of the coffee brand (matcha `midori` unchanged); see
  `docs/fa/handover-checklist.md` §6.

## Licence note

The template this site rebuilds was supplied by the client, who states
she holds a valid licence for it — **but no licence file or receipt has
been supplied or verified yet** (open since Phase 0; see
`docs/reference-audit.md` §9 and `ASSETS.md`). Do not treat this repo
as licence-cleared until that evidence lands.

## Known gaps (honest, not hidden)

- **Lighthouse (PageSpeed Insights, mobile, production `/en`,
  measured 2026-11-30 after the Phase 0 pass): Performance 84,
  Accessibility 100, Best Practices 100, SEO 100.** Performance is
  LCP-bound by design: the hero pour/wheel-in animations (1.2 s /
  1.6 s) are the project's top fidelity priority, so LCP lands
  around 4 s on simulated mobile while CLS stays 0. Measured proxies
  (LCP, CLS, axe) are in `docs/qa-report.md`.
- **No real payments yet** (Zarinpal runs in sandbox mode; a real
  merchant ID is still open).
- **Placeholder Toman prices**; the placeholder phone/WhatsApp footer
  links were removed in the Phase 0 pass (only the real Telegram and
  Instagram handles remain — add a phone back only with a real
  number); two matcha images are `tea.webp` stand-ins.
