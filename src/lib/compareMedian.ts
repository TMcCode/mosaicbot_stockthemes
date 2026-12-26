import { isShortThemeName } from "@/lib/shortThemeChart";
import type { ThemeCompareReturnsV0 } from "@/types/theme.detail.v0";

/** ``compare_themes.median.v0.json`` / ``compare_groups.median.v0.json``. */
export type CompareMedianRowV0 = {
  slug: string;
  /** Names behind the medians (unique tickers for groups). */
  n: number;
  metrics: Record<string, number>;
};

export type CompareMedianBundleV0 = {
  schema_version: 0;
  aggregation: "median";
  as_of: string;
  columns: string[];
  rows: CompareMedianRowV0[];
  build_id?: string;
};

export type CompareMedianKind = "themes" | "groups";

export function compareMedianBundlePath(kind: CompareMedianKind): string {
  return `compare_${kind}.median.v0.json`;
}

export function parseCompareMedianBundle(value: unknown): CompareMedianBundleV0 | null {
  if (!value || typeof value !== "object") return null;
  const b = value as Partial<CompareMedianBundleV0>;
  if (b.schema_version !== 0 || b.aggregation !== "median" || !Array.isArray(b.rows)) return null;
  return {
    schema_version: 0,
    aggregation: "median",
    as_of: String(b.as_of || ""),
    columns: Array.isArray(b.columns) ? b.columns.map(String) : [],
    rows: b.rows.filter(
      (r): r is CompareMedianRowV0 =>
        Boolean(r && typeof r.slug === "string" && r.metrics && typeof r.metrics === "object"),
    ),
    build_id: b.build_id,
  };
}

/**
 * Median metrics in the table's ``compare_returns`` shape. Short names are already flipped
 * by ETL (every column), so they carry both inversion flags.
 */
export function compareReturnsFromMedianRow(
  row: CompareMedianRowV0 | undefined,
  name: string,
  columns: string[],
): ThemeCompareReturnsV0 | null {
  if (!row) return null;
  const metrics: Record<string, number | null> = {};
  for (const [key, val] of Object.entries(row.metrics)) {
    metrics[key] = typeof val === "number" && Number.isFinite(val) ? val : null;
  }
  const out: ThemeCompareReturnsV0 = {
    source: "median",
    metrics,
    columns: columns.length ? columns : Object.keys(metrics),
  };
  if (isShortThemeName(name)) {
    out.short_display_inverted = true;
    out.short_constituent_horizons_inverted = true;
  }
  return out;
}

/** Swap each row's ``compareReturns`` for its median row (null when the entity has none). */
export function withMedianCompareReturns<
  T extends { slug: string; name: string; compareReturns?: ThemeCompareReturnsV0 | null },
>(rows: T[], bundle: CompareMedianBundleV0 | null): T[] {
  if (!bundle) return rows;
  const bySlug = new Map(bundle.rows.map((r) => [r.slug, r]));
  return rows.map((row) => ({
    ...row,
    compareReturns: compareReturnsFromMedianRow(bySlug.get(row.slug), row.name, bundle.columns),
  }));
}
