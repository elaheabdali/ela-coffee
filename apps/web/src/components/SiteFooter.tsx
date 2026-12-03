"use client";

import { Instagram, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { BRANDS } from "@/data/flavours";
import { Link } from "@/i18n/navigation";
import { SectionLink } from "./SectionLink";
import { ContactForm } from "@/components/ContactForm";
import { useBrand } from "@/stores/brand";

/**
 * Site footer — dark roast footer (audit §1.1/§1.2).
 * Brand-aware wordmark and tagline. No Modulify badge: it is a
 * template badge, not client content.
 *
 * Contact channels: Telegram and Instagram — the client's real
 * handles. There is deliberately no phone or WhatsApp link: no real
 * number has been supplied, and the placeholder number that used to
 * sit here was removed rather than published. Add those links back
 * only with a real number. No map embed here — Neshan/Balad is a
 * Phase 6/12 item, and Google Maps is never used.
 */
const CONTACT_LINKS = [
  { key: "telegram", href: "https://t.me/elacoffee", Icon: Send },
  { key: "instagram", href: "https://instagram.com/elacoffee", Icon: Instagram },
] as const;

export function SiteFooter() {
  const { brand } = useBrand();
  const tFooter = useTranslations("footer");
  const tNav = useTranslations("nav");
  const wordmark = BRANDS[brand].wordmark;

  const exploreLinks = [
    { hash: "story", label: tNav("story") },
    { hash: "menu", label: tNav("menu") },
    { hash: "process", label: tNav("process") },
    { hash: "origins", label: tNav("origins") },
  ];
  const shopLabel = tNav("shop");

  return (
    <footer className="bg-roast text-cream">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 py-16 sm:px-12 lg:px-16">
        {/* Contact form — lives in the footer area (Phase 6). */}
        <div className="max-w-2xl border-b border-cream/10 pb-10">
          <ContactForm />
        </div>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-3">
            <span className="font-display text-3xl font-black tracking-[-0.02em]">{wordmark}</span>
            <p className="max-w-xs text-sm leading-relaxed text-cream/70">
              {brand === "midori" ? tFooter("taglineMatcha") : tFooter("tagline")}
            </p>
          </div>
          <nav aria-label={tFooter("explore")} className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-cream/60">
              {tFooter("explore")}
            </h2>
            <ul className="flex flex-col gap-2">
              {exploreLinks.map((link) => (
                <li key={link.hash}>
                  <SectionLink hash={link.hash} className="text-sm hover:underline">
                    {link.label}
                  </SectionLink>
                </li>
              ))}
              <li>
                <Link href="/shop" className="text-sm hover:underline">
                  {shopLabel}
                </Link>
              </li>
            </ul>
          </nav>
          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-cream/60">
              {tFooter("stayInTouch")}
            </h2>
            <p className="text-sm leading-relaxed text-cream/70">{tFooter("stayInTouchBody")}</p>
            <SectionLink hash="join" className="w-fit text-sm font-medium text-crema hover:underline">
              {tNav("join")}
            </SectionLink>
          </div>
          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-cream/60">
              {tFooter("contactTitle")}
            </h2>
            <ul className="flex flex-col gap-2">
              {CONTACT_LINKS.map(({ key, href, Icon }) => (
                <li key={key}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-sm hover:underline"
                  >
                    <Icon size={16} aria-hidden="true" />
                    {tFooter(key)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-cream/10 pt-6 text-sm text-cream/60">
          <p>{tFooter("rights")}</p>
          <SectionLink hash="hero" className="font-medium text-cream hover:underline">
            {tFooter("backToTop")}
          </SectionLink>
        </div>
      </div>
    </footer>
  );
}
