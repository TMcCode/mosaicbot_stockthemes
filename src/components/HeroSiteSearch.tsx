"use client";

import { SiteSearch } from "@/components/SiteSearch";

type HeroSiteSearchProps = {
  placeholder?: string;
};

/**
 * Homepage hero search — must be a real input on first tap.
 * LazySiteSearch’s readonly stub → async chunk swap drops the mobile
 * user-gesture, so autofocus shows “Loading search…” without a keyboard.
 *
 * Keep the real input mounted, but do not eagerly download the ~2.5MB search
 * index on home load — `SiteSearch` starts that work on focus/typing.
 */
export function HeroSiteSearch({
  placeholder = "e.g. NVDA, robotics, data centers…",
}: HeroSiteSearchProps) {
  return <SiteSearch variant="hero" placeholder={placeholder} />;
}
