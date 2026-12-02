import type { TopMoverTickerItem } from "@/lib/buildTopMoversTicker";
import type { HomeCloseMoverBlurbsV0 } from "@/types/home_close_mover_blurbs.v0";

export type CloseMoversBoardRow = {
  slug: string;
  name: string;
  returnPct: number;
  rank: number;
  tier: "top" | "bottom";
  /** Editorial why-moved text from ThemeNewsMovers column D (replaces article headlines). */
  blurb: string | null;
};

export type CloseMoversBoardPayload = {
  top: CloseMoversBoardRow[];
  bottom: CloseMoversBoardRow[];
};

/** Match sheet / home_top_movers: top + bottom 15. */
const DEFAULT_N = 15;

function blurbMaps(blurbs: HomeCloseMoverBlurbsV0 | null | undefined): {
  bySlug: Map<string, string>;
  byNameTier: Map<string, string>;
} {
  const bySlug = new Map<string, string>();
  const byNameTier = new Map<string, string>();
  for (const item of blurbs?.items || []) {
    const text = String(item.blurb || "").trim();
    if (!text) continue;
    const slug = String(item.slug || "").trim();
    if (slug) bySlug.set(slug, text);
    const name = String(item.theme || "").trim().toLowerCase();
    const tier = item.tier === "bottom" ? "bottom" : "top";
    if (name) byNameTier.set(`${tier}:${name}`, text);
  }
  return { bySlug, byNameTier };
}

function toRows(
  items: TopMoverTickerItem[],
  tier: "top" | "bottom",
  n: number,
  bySlug: Map<string, string>,
  byNameTier: Map<string, string>,
): CloseMoversBoardRow[] {
  return items
    .filter((i) => i.tier === tier)
    .slice(0, n)
    .map((i) => {
      const blurb =
        bySlug.get(i.slug) ||
        byNameTier.get(`${tier}:${i.name.trim().toLowerCase()}`) ||
        null;
      return {
        slug: i.slug,
        name: i.name,
        returnPct: i.returnPct,
        rank: i.rank,
        tier,
        blurb,
      };
    });
}

/**
 * Top/bottom N from the home movers list, with ThemeNewsMovers blurbs when published.
 * Empty blurb is fine until column D is filled and the 17:30 publish runs.
 */
export function buildCloseMoversBoard(
  items: TopMoverTickerItem[],
  blurbs: HomeCloseMoverBlurbsV0 | null | undefined,
  options?: { n?: number },
): CloseMoversBoardPayload | null {
  const n = options?.n ?? DEFAULT_N;
  const safe = Array.isArray(items) ? items : [];
  const { bySlug, byNameTier } = blurbMaps(blurbs);
  const top = toRows(safe, "top", n, bySlug, byNameTier);
  const bottom = toRows(safe, "bottom", n, bySlug, byNameTier);
  if (!top.length && !bottom.length) return null;
  return { top, bottom };
}
