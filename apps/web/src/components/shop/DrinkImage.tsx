"use client";

import { useState } from "react";
import Image from "next/image";
import { Coffee, Leaf } from "lucide-react";
import type { Brand, Drink } from "@/data/flavours";

/**
 * Drink scene image with a branded loading placeholder (Phase 1 QA
 * fix, round 2). Round 1 painted the frame in the brand stage-glow
 * tone (#2b1a10 / #26361b), but on a real uncached load that still
 * read as a pure black rectangle — the tones sit too close to the
 * page background (#120b08) and there was no visible cue that a
 * photo is on its way.
 *
 * The placeholder is now its own layer under the photo: a clearly
 * lighter warm gradient (caramel-brown for ela, matcha green for
 * midori) with a large soft-cream brand icon centered on it, gently
 * pulsing. The pulse lives ONLY on this layer — never on the frame —
 * so a late `loaded` flip can't pulse the photo itself. Once the
 * photo loads it fades in over the placeholder, which fades out.
 */
const PLACEHOLDER_GRADIENT: Record<Brand, string> = {
  ela: "bg-gradient-to-br from-[#4a2e1b] to-[#2b1a10]",
  midori: "bg-gradient-to-br from-[#415c28] to-[#26361b]",
};

const PLACEHOLDER_ICON: Record<Brand, typeof Coffee> = {
  ela: Coffee,
  midori: Leaf,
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
  const PlaceholderIcon = PLACEHOLDER_ICON[drink.brand];

  return (
    <div className={`relative aspect-[4/5] overflow-hidden bg-[#2b1a10] ${className}`}>
      <div
        aria-hidden="true"
        className={`absolute inset-0 ${PLACEHOLDER_GRADIENT[drink.brand]} transition-opacity duration-700 ${
          loaded ? "opacity-0" : "animate-pulse opacity-100"
        }`}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <PlaceholderIcon size={40} strokeWidth={1.5} className="text-[#f3e6cf]/40" />
        </div>
      </div>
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
