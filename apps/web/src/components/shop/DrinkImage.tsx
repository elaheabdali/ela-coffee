"use client";

import { useState } from "react";
import Image from "next/image";
import type { Brand, Drink } from "@/data/flavours";

/**
 * Drink scene image with a branded loading placeholder (Phase 1 QA
 * fix). The frame used to sit on bg-espresso — the page background
 * token — so a slow image painted as a big black rectangle. The
 * placeholder now uses the drink's own brand stage-glow tone from
 * globals.css §1 (ela warm caramel-brown, midori matcha green) with
 * a soft gradient wash and a gentle pulse, and the photo fades in
 * over it once loaded.
 */
const PLACEHOLDER_TONE: Record<Brand, string> = {
  // --ela-stage-glow under the ela brand tokens.
  ela: "bg-[#2b1a10]",
  // --ela-stage-glow under html[data-brand="midori"].
  midori: "bg-[#26361b]",
};

export interface DrinkImageProps {
  drink: Drink;
  alt: string;
  sizes: string;
  priority?: boolean;
  /** Extra classes for the frame (e.g. rounding on the product hero). */
  className?: string;
  /** Extra classes for the photo itself (e.g. card hover zoom). */
  imgClassName?: string;
}

export function DrinkImage({
  drink,
  alt,
  sizes,
  priority = false,
  className = "",
  imgClassName = "",
}: DrinkImageProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div
      className={`relative aspect-[4/5] overflow-hidden ${PLACEHOLDER_TONE[drink.brand]} ${
        loaded ? "" : "animate-pulse"
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-white/5 via-transparent to-black/25"
      />
      <Image
        src={drink.image}
        alt={alt}
        fill
        priority={priority}
        sizes={sizes}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`object-cover object-[50%_48%] transition duration-700 ease-out ${
          loaded ? "opacity-100" : "opacity-0"
        } ${imgClassName}`}
      />
    </div>
  );
}
