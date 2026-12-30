import type { TopMoverTickerItem } from "@/lib/buildTopMoversTicker";
import type { HomeCloseMoverBlurbsV0 } from "@/types/home_close_mover_blurbs.v0";

export type CloseMoversBoardRow = {
  slug: string;
  name: string;
  /** Null when pack + live both lack a return (do not fake 0%). */
  returnPct: number | null;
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

/** Last-resort URL slug when blurbs pack omitted slug (must match stockthemes theme slugs). */
export function heuristicThemeSlug(name: string): string {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function liveMaps(items: TopMoverTickerItem[]): {
  returnBySlug: Map<string, number>;
  slugByName: Map<string, string>;
  returnByName: Map<string, number>;
} {
  const returnBySlug = new Map<string, number>();
  const slugByName = new Map<string, string>();
  const returnByName = new Map<string, number>();
  for (const i of items) {
    const slug = String(i.slug || "").trim();
    const name = String(i.name || "").trim();
    if (slug && Number.isFinite(i.returnPct)) returnBySlug.set(slug, i.returnPct);
    if (name && slug) slugByName.set(name, slug);
    if (name && Number.isFinite(i.returnPct)) returnByName.set(name, i.returnPct);
  }
  return { returnBySlug, slugByName, returnByName };
}

function rowsFromBlurbs(
  blurbs: HomeCloseMoverBlurbsV0,
  tier: "top" | "bottom",
  n: number,
  maps: ReturnType<typeof liveMaps>,
): CloseMoversBoardRow[] {
  return blurbs.items
    .filter((item) => (item.tier === "bottom" ? "bottom" : "top") === tier)
    .slice()
    .sort((a, b) => (a.rank || 0) - (b.rank || 0))
    .slice(0, n)
    .map((item) => {
      const name = String(item.theme || "").trim();
      const packSlug = String(item.slug || "").trim();
      const slug =
        packSlug ||
        (name ? maps.slugByName.get(name) : undefined) ||
        heuristicThemeSlug(name);
      const fromLiveSlug = slug ? maps.returnBySlug.get(slug) : undefined;
      const fromLiveName = name ? maps.returnByName.get(name) : undefined;
      const fromPack =
        typeof item.return_pct === "number" && Number.isFinite(item.return_pct)
          ? item.return_pct
          : null;
      const returnPct = fromLiveSlug ?? fromLiveName ?? fromPack;
      return {
        slug,
        name: name || slug,
        returnPct: returnPct != null && Number.isFinite(returnPct) ? returnPct : null,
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
 * overlay live return % by slug (or theme name) when available. Until blurbs land,
 * fall back to the live top/bottom list with empty blurbs.
 */
export function buildCloseMoversBoard(
  items: TopMoverTickerItem[],
  blurbs: HomeCloseMoverBlurbsV0 | null | undefined,
  options?: { n?: number; horizon?: "1D" | "10D" },
): CloseMoversBoardPayload | null {
  const n = options?.n ?? DEFAULT_N;
  const safe = Array.isArray(items) ? items : [];
  const packItems = blurbs?.items;
  const packHorizon = blurbs?.horizon === "10D" ? "10D" : "1D";
  const horizonOk = !options?.horizon || packHorizon === options.horizon;
  if (horizonOk && Array.isArray(packItems) && packItems.length > 0) {
    const maps = liveMaps(safe);
    const top = rowsFromBlurbs(blurbs!, "top", n, maps);
    const bottom = rowsFromBlurbs(blurbs!, "bottom", n, maps);
    if (!top.length && !bottom.length) return null;
    return { top, bottom };
  }
  const top = toRowsFromLive(safe, "top", n);
  const bottom = toRowsFromLive(safe, "bottom", n);
  if (!top.length && !bottom.length) return null;
  return { top, bottom };
}
