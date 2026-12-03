"use client";

import type { AnchorHTMLAttributes } from "react";
import { Link, usePathname } from "@/i18n/navigation";

export interface SectionLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Homepage section id, without the leading "#". */
  hash: string;
}

/**
 * Link to a homepage section (hero / story / menu / process /
 * origins / join). Those sections exist only on the homepage, so:
 *
 * - on the homepage itself this renders the plain same-page anchor
 *   it has always been — the browser smooth-scrolls to the section
 *   and nothing else changes;
 * - on every other route (shop, product, account, admin, …) it
 *   renders a next-intl Link to the localized homepage carrying the
 *   hash. A bare "#story" there would only rewrite the current
 *   page's fragment — no such section exists on those pages, so the
 *   click looked dead (URL changed, UI did not).
 */
export function SectionLink({ hash, ...props }: SectionLinkProps) {
  const pathname = usePathname();
  if (pathname === "/") {
    return <a href={`#${hash}`} {...props} />;
  }
  return <Link href={{ pathname: "/", hash }} {...props} />;
}
