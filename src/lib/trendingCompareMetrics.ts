import type { ChartPerfReturns } from "@/lib/computeThemePerf";
import { applyShortThemeCompareReturnsDisplay } from "@/lib/shortThemeChart";
import type { ThemeCompareReturnsV0 } from "@/types/theme.detail.v0";

/** Map Compare parquet column → chart fallback field (when compare_returns missing). */
const CHART_FALLBACK: Record<string, keyof ChartPerfReturns> = {
  "1D": "d1",
  "10D": "d10",
  "1M": "m1",
  MTD: "mtd",
  YTD: "ytd",
  Period: "y1",
};

const DEFAULT_COLUMN_ORDER = [
  "Premarket",
  "Postmarket",
  "1D",
  "10D",
  "1M",
  "MTD",
  "YTD",
  "Period",
  "2Y",
  "5Y",
] as const;

/** /compare page: short horizons → earnings → 3M → calendar → custom SelectedDates. */
const COMPARE_COLUMN_ORDER = [
  "Premarket",
  "Postmarket",
  "1D",
  "1W",
  "10D",
  "1M",
  "MTD",
  "3M",
  "LstRpt %",
  "SinceLstRpt",
  "YTD",
  "Period",
  "2Y",
  "5Y",
] as const;

const STANDARD_METRIC_KEYS = new Set<string>([
  ...DEFAULT_COLUMN_ORDER,
  // Keep off homepage trending tail; /compare orders these explicitly.
  "1W",
  "3M",
  "LstRpt %",
  "SinceLstRpt",
]);

const COMPARE_STANDARD_KEYS = new Set<string>([
  ...COMPARE_COLUMN_ORDER,
  "Premarket",
  // Motions-private — never surface as a public table column.
  "120D",
  "60D",
]);

/** Drop Motions-private horizons if they leak into column lists. */
export function withoutPrivateCompareHorizons(cols: string[]): string[] {
  return cols.filter((c) => c !== "120D" && c !== "60D");
}

/**
 * Parquet row column order can put ``Period`` (1Yr) first; homepage should show
 * Pre/Post (when active) → 1D → 10D → 1M → MTD → YTD → 1Yr, then custom SelectedDates.
 */
export function normalizeTrendingColumnOrder(cols: string[]): string[] {
  const cleaned = withoutPrivateCompareHorizons(cols);
  if (!cleaned.length) return [...DEFAULT_COLUMN_ORDER];
  const head: string[] = [];
  for (const k of DEFAULT_COLUMN_ORDER) {
    if (cleaned.includes(k)) head.push(k);
  }
  const tail = cleaned.filter((c) => !STANDARD_METRIC_KEYS.has(c));
  return [...head, ...tail];
}

/** Column order for the full /compare table (includes LstRpt / SinceLstRpt). */
export function normalizeCompareColumnOrder(cols: string[]): string[] {
  const cleaned = withoutPrivateCompareHorizons(cols);
  if (!cleaned.length) return [...COMPARE_COLUMN_ORDER];
  const head: string[] = [];
  for (const k of COMPARE_COLUMN_ORDER) {
    if (cleaned.includes(k)) head.push(k);
  }
  const tail = cleaned.filter((c) => !COMPARE_STANDARD_KEYS.has(c) && !head.includes(c));
  return [...head, ...tail];
}

export function resolveTrendingColumnOrder(
  rows: { compare_returns?: ThemeCompareReturnsV0 }[],
): string[] {
  for (const r of rows) {
    const c = r.compare_returns?.columns;
    if (c && c.length > 0) return normalizeTrendingColumnOrder(c);
  }
  return [...DEFAULT_COLUMN_ORDER];
}

/** /compare (and watchlist) — keep LstRpt / SinceLstRpt / 3M; do not use trending order. */
export function resolveCompareColumnOrder(
  rows: { compare_returns?: ThemeCompareReturnsV0 }[],
  bundleColumns?: string[] | null,
): string[] {
  if (Array.isArray(bundleColumns) && bundleColumns.length > 0) {
    return normalizeCompareColumnOrder(bundleColumns);
  }
  for (const r of rows) {
    const c = r.compare_returns?.columns;
    if (c && c.length > 0) return normalizeCompareColumnOrder(c);
  }
  return [...COMPARE_COLUMN_ORDER];
}

export function trendingColumnHeader(key: string): string {
  const labels: Record<string, string> = {
    "1D": "1D %",
    Premarket: "Pre %",
    Postmarket: "Post %",
    "1W": "1W %",
    "10D": "10D %",
    "1M": "1M %",
    SinceLstRpt: "Since LstRpt %",
    "LstRpt %": "LstRpt %",
    "3M": "3M %",
    MTD: "MTD %",
    YTD: "YTD %",
    Period: "1Yr %",
    "2Y": "2Yr %",
    "5Y": "5Yr %",
  };
  if (labels[key]) return labels[key];
  return key.includes("%") ? key : `${key} %`;
}

/** /compare table headers — no trailing % so labels stay on one line. */
export function compareColumnHeader(key: string): string {
  const labels: Record<string, string> = {
    "1D": "1D",
    Premarket: "Pre",
    Postmarket: "Post",
    "1W": "1W",
    "10D": "10D",
    "1M": "1M",
    SinceLstRpt: "Since LstRpt",
    "LstRpt %": "LstRpt",
    "3M": "3M",
    MTD: "MTD",
    YTD: "YTD",
    Period: "1Yr",
    "2Y": "2Yr",
    "5Y": "5Yr",
  };
  if (labels[key]) return labels[key];
  return String(key).replace(/\s*%+\s*$/, "").trim();
}

const COMPARE_COLUMN_TOOLTIPS: Record<string, string> = {
  Premarket: "Return from prior session close through the latest premarket quote (4:00–9:30 AM ET).",
  Postmarket:
    "Return from today's regular-session close through the latest after-hours quote (4:30–10:00 PM ET).",
  "1D":
    "Regular-session close-to-close return. During after-hours, 1D stays frozen at today's RTH close vs prior close; Post holds the live AH move.",
  "1W": "Total return over the last 5 trading sessions.",
  "10D": "Total return over the last 10 trading sessions.",
  "LstRpt %":
    "On average return since each ticker's last earnings report date.",
  SinceLstRpt:
    "On average returns for the two days after each ticker's last earnings date.",
  "3M": "Total return over the trailing three calendar months.",
  Period: "Total return over the trailing 12 months.",
  "2Y": "Total return over the trailing 2 years. Blank when the name has less than ~2 years of price history.",
  "5Y": "Total return over the trailing 5 years. Blank when the name has less than ~5 years of price history.",
};

/** Optional native tooltip for /compare metric headers. */
export function compareColumnHeaderTooltip(key: string): string | undefined {
  return COMPARE_COLUMN_TOOLTIPS[key];
}

export function valueForTrendingColumn(
  columnKey: string,
  compare: ThemeCompareReturnsV0 | undefined,
  chartFallback: ChartPerfReturns,
  themeName?: string,
): number | undefined {
  const displayCompare =
    themeName && compare
      ? applyShortThemeCompareReturnsDisplay(compare, themeName)
      : compare;
  const m = displayCompare?.metrics;
  if (m && Object.prototype.hasOwnProperty.call(m, columnKey)) {
    const v = m[columnKey];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    /* null / missing numeric: still try chart for standard columns (e.g. sort keys) */
  }
  const fk = CHART_FALLBACK[columnKey];
  if (fk) {
    const v = chartFallback[fk];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return undefined;
}
