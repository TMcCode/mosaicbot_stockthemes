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

function liveReturnBySlug(items: TopMoverTickerItem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const i of items) {
    const slug = String(i.slug || "").trim();
    if (!slug || !Number.isFinite(i.returnPct)) continue;
    map.set(slug, i.returnPct);
  }
  return map;
}

function rowsFromBlurbs(
  blurbs: HomeCloseMoverBlurbsV0,
  tier: "top" | "bottom",
  n: number,
  liveReturns: Map<string, number>,
): CloseMoversBoardRow[] {
  return blurbs.items
    .filter((item) => (item.tier === "bottom" ? "bottom" : "top") === tier)
    .slice()
    .sort((a, b) => (a.rank || 0) - (b.rank || 0))
    .slice(0, n)
    .map((item) => {
      const slug = String(item.slug || "").trim();
      const name = String(item.theme || "").trim() || slug;
      const fromLive = slug ? liveReturns.get(slug) : undefined;
      const fromPack =
        typeof item.return_pct === "number" && Number.isFinite(item.return_pct)
          ? item.return_pct
          : null;
      return {
        slug: slug || name,
        name,
        returnPct: fromLive ?? fromPack ?? 0,
        rank: item.rank,
        tier,
        blurb: String(item.blurb || "").trim() || null,
      };
    })
    .filter((r) => r.slug);
}

function toRowsFromLive(
  items: TopMoverTickerItem[],
  tier: "top" | "bottom",
  n: number,
): CloseMoversBoardRow[] {
  return items
    .filter((i) => i.tier === tier)
    .slice(0, n)
    .map((i) => ({
      slug: i.slug,
      name: i.name,
      returnPct: i.returnPct,
      rank: i.rank,
      tier,
      blurb: null,
    }));
}

/**
 * Post-close board: when ThemeNewsMovers blurbs are published, freeze the board to
 * that pack (every row has a blurb). Live movers keep reshuffling after the drop;
 * overlay live return % by slug when available. Until blurbs land, fall back to the
 * live top/bottom list with empty blurbs.
 */
export function buildCloseMoversBoard(
  items: TopMoverTickerItem[],
  blurbs: HomeCloseMoverBlurbsV0 | null | undefined,
  options?: { n?: number },
): CloseMoversBoardPayload | null {
  const n = options?.n ?? DEFAULT_N;
  const safe = Array.isArray(items) ? items : [];
  const packItems = blurbs?.items;
  if (Array.isArray(packItems) && packItems.length > 0) {
    const liveReturns = liveReturnBySlug(safe);
    const top = rowsFromBlurbs(blurbs!, "top", n, liveReturns);
    const bottom = rowsFromBlurbs(blurbs!, "bottom", n, liveReturns);
    if (!top.length && !bottom.length) return null;
    return { top, bottom };
  }
  const top = toRowsFromLive(safe, "top", n);
  const bottom = toRowsFromLive(safe, "bottom", n);
  if (!top.length && !bottom.length) return null;
  return { top, bottom };
}
