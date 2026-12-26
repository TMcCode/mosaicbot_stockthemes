"use client";

import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import {
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type MouseEventParams,
} from "lightweight-charts";

import type { ChartPerformanceV0, ThemeChart1yV0 } from "@/types/chart.v0";
import type { CompositionMeta } from "@/lib/constituentMeta";
import { sortCompositionSeriesByMarketCapDesc } from "@/lib/constituentMeta";
import {
  chartCustomPeriodsFromManifest,
  chart1yWithExtendedComposition,
  chart1yWithExtendedPerformance,
  chartPerformancesForDetailPeriodSupport,
  chartPeriodWindowLabel,
  compositionSeriesSidecarKind,
  compositionTickersNeedingExtendedHistory,
  compositionTickersNeedingLiveTail,
  computeOverlaySupportedCustomPeriodKeys,
  computeOverlaySupportedPeriods,
  mergeExtendedChartPerformance,
  normalizeCompositionSidecarSlug,
  performanceNeedsExtendedHistory,
  referenceLastIsoFromPerformances,
  sliceBenchmarkForPeriod,
  sliceThemeChart1yForPeriod,
  type OverlayChartPeriod,
  type OverlayStandardPeriod,
} from "@/lib/chartPeriodControls";
import { fetchChartSidecar, type OverlayEntityKind } from "@/lib/chartSidecar";
import {
  fetchChartMedianSidecar,
  medianWindowKeys,
  medianWindowPerformance,
  type ChartAggregation,
} from "@/lib/medianChart";
import type { ChartMedianSidecarV0 } from "@/types/chart_median.v0";
import { fetchSpyBenchmarkPerformance } from "@/lib/fetchSpyBenchmark";
import { OVERLAY_STANDARD_PERIODS, rebaseIndexedValuesTo100 } from "@/lib/sliceIndexedChart";
import { applyShortThemePerformanceDisplay } from "@/lib/shortThemeChart";
import { isSuspiciousChartPerformanceCliff, sanitizeChartPerformanceForDisplay } from "@/lib/chartPerformanceSanity";
import { BrandWatermark } from "@/components/BrandWatermark";
import { useStockthemesTheme } from "@/components/ThemeRoot";
import {
  applyChartTheme,
  applyIndexedBaselineTheme,
  attachIndexedBaseline,
  chartThemeColors,
  chartThemeOptions,
} from "@/lib/chartTheme";
import { TickerBadge } from "@/components/TickerBadge";
import { ChartPeriodToolbar } from "@/components/ChartPeriodToolbar";
import type { ChartExportLegendItem } from "@/lib/exportChartPng";
import { brandAssetPath } from "@/lib/siteUrl";
import {
  CHART_VIEW_HEIGHT_DESKTOP,
  CHART_VIEW_HEIGHT_MOBILE,
  CHART_VIEW_HEIGHT_MQ,
  chartViewHeight,
} from "@/lib/chartViewHeight";
import type { ManifestSelectedDateV0 } from "@/types/manifest.v0";

import styles from "./Chart1yPanel.module.css";

function isStandardPeriod(p: OverlayChartPeriod): p is OverlayStandardPeriod {
  return (OVERLAY_STANDARD_PERIODS as readonly string[]).includes(p);
}

/** fitContent packs flush right and clips the last day label (e.g. "25"); tiny offset fixes it. */
function fitChartTimeScale(chart: IChartApi): void {
  const ts = chart.timeScale();
  ts.fitContent();
  ts.applyOptions({ rightOffset: 1 });
}

/** Shareable plot aspect (~4:3) — full square was too tall; landscape strip too wide. */
const EXPORT_CHART_W = 1100;
const EXPORT_CHART_H = 720;

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/** Resize chart for export, screenshot, restore — reflows axes for a shareable plot. */
async function takeSquareChartScreenshot(chart: IChartApi, host: HTMLElement): Promise<HTMLCanvasElement> {
  const origW = Math.max(host.clientWidth, 200);
  chart.applyOptions({ width: EXPORT_CHART_W, height: EXPORT_CHART_H });
  fitChartTimeScale(chart);
  await nextPaint();
  const shot = chart.takeScreenshot();
  chart.applyOptions({ width: origW, height: chartViewHeight() });
  fitChartTimeScale(chart);
  return shot;
}

/** Stable key so composition view ignores live performance tail-only updates. */
function chartDataCanvasKey(
  chart1y: ThemeChart1yV0 | undefined,
  benchmark: ChartPerformanceV0 | undefined,
  activeView: "performance" | "composition",
  period: OverlayChartPeriod,
): string {
  if (!chart1y) return "";
  const bl = benchmark?.dates?.length ?? 0;
  const bTail = bl
    ? `${benchmark!.dates![0]}\0${benchmark!.dates![bl - 1]}\0${bl}`
    : "";
  if (activeView === "performance") {
    const p = chart1y.performance;
    const pl = p?.dates?.length ?? 0;
    const pTail = pl
      ? `${p!.dates![0]}\0${p!.dates![pl - 1]}\0${pl}\0${p!.aggregation ?? ""}\0${p!.values?.[pl - 1] ?? ""}`
      : "";
    return `perf\x1f${period}\x1f${pTail}\x1f${bTail}`;
  }
  const comp = chart1y.composition_indexed;
  const rows =
    comp?.series
      ?.filter((s) => s.dates?.length && s.values?.length)
      .map((s) => {
        const L = s.dates!.length;
        return `${s.ticker}:${s.dates![0]}:${s.dates![L - 1]}:${L}:${s.values![0]}:${s.values![L - 1]}`;
      })
      .join("\x1e") ?? "";
  return `comp\x1f${period}\x1f${rows}\x1f${bTail}`;
}

function detailChartFootnote(
  activeView: "performance" | "composition",
  isMedian: boolean,
  kind: OverlayEntityKind | undefined,
): string | null {
  if (activeView !== "performance") return null;
  if (isMedian) {
    return kind === "group"
      ? "Median return of the names across this group's themes since the start of the window."
      : "Median return of theme constituents since the start of the window.";
  }
  return kind === "group"
    ? "Equal-weight average of the themes in this group."
    : "Exposure-weighted average of theme constituents.";
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function lineDataValue(data: unknown): number | null {
  if (data && typeof data === "object" && "value" in data) {
    const v = Number((data as { value: unknown }).value);
    return Number.isFinite(v) ? v : null;
  }
  return null;
}

function formatTooltipDate(time: MouseEventParams["time"] | undefined): string {
  if (!time) return "";
  if (typeof time === "string") return time;
  if (typeof time === "number") {
    const d = new Date(time * 1000);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  }
  if (typeof time === "object" && "year" in time && "month" in time && "day" in time) {
    const y = Number((time as { year: number }).year);
    const m = Number((time as { month: number }).month);
    const d = Number((time as { day: number }).day);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return "";
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  return "";
}

/**
 * `hoveredSeries` is often undefined when crosshair lines are hidden or the hit target
 * isn't the series; `seriesData` still has values at the crosshair time — use that.
 */
function pickLineSeriesForTooltip(
  param: MouseEventParams,
  seriesIdByApi: Map<ISeriesApi<"Line">, string>,
): ISeriesApi<"Line"> | undefined {
  if (!param.seriesData?.size) return undefined;

  const fromHover = param.hoveredSeries as ISeriesApi<"Line"> | undefined;
  if (fromHover && seriesIdByApi.has(fromHover) && fromHover.options().visible) {
    return fromHover;
  }

  if (seriesIdByApi.size === 1) {
    const line = seriesIdByApi.keys().next().value as ISeriesApi<"Line"> | undefined;
    if (!line?.options().visible) return undefined;
    const data = param.seriesData.get(line);
    return lineDataValue(data) != null ? line : undefined;
  }

  const pt = param.point;
  let best: ISeriesApi<"Line"> | undefined;
  let bestDist = Infinity;

  for (const [sApi, data] of param.seriesData) {
    const line = sApi as ISeriesApi<"Line">;
    if (!seriesIdByApi.has(line)) continue;
    if (!line.options().visible) continue;
    const val = lineDataValue(data);
    if (val == null) continue;
    if (!pt) {
      best = line;
      break;
    }
    const y = line.priceToCoordinate(val);
    if (y == null) continue;
    const d = Math.abs(y - pt.y);
    if (d < bestDist) {
      bestDist = d;
      best = line;
    }
  }
  if (best === undefined) {
    for (const [sApi, data] of param.seriesData) {
      const line = sApi as ISeriesApi<"Line">;
      if (!seriesIdByApi.has(line)) continue;
      if (!line.options().visible) continue;
      if (lineDataValue(data) != null) return line;
    }
  }
  return best;
}

const PALETTE = [
  "#26fcd6",
  "#7c9cff",
  "#ffb84d",
  "#ff6b9d",
  "#a78bfa",
  "#34d399",
  "#fbbf24",
  "#f87171",
  "#22d3ee",
  "#c4b5fd",
  "#fb7185",
  "#4ade80",
  "#fcd34d",
  "#60a5fa",
];

/** Stable id for the single performance line (not a ticker). */
const PERF_SERIES_ID = "__performance__";
const INTEGER_PRICE_FORMAT = { type: "price" as const, precision: 0, minMove: 1 };

/** Performance line — teal in both themes. */
function performanceLineColor(_theme: "light" | "dark"): string {
  return "#26fcd6";
}

/** Lightweight Charts: business-day ISO strings, sorted ascending. */
function toDay(d: string): string {
  if (d.length >= 10 && d[4] === "-" && d[7] === "-") {
    return d.slice(0, 10);
  }
  // Support epoch timestamps sent as numeric strings.
  if (/^\d+$/.test(d)) {
    const raw = Number(d);
    if (Number.isFinite(raw) && raw > 0) {
      const millis = raw > 1e12 ? raw : raw * 1000;
      const iso = new Date(millis).toISOString().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    }
  }
  const t = Date.parse(d);
  if (Number.isNaN(t)) return d;
  return new Date(t).toISOString().slice(0, 10);
}

function toPoints(dates: string[], values: (number | string)[]) {
  const n = Math.min(dates.length, values.length);
  const out: { time: string; value: number }[] = [];
  for (let i = 0; i < n; i++) {
    const v = Number(values[i]);
    if (!Number.isFinite(v)) continue;
    const time = toDay(String(dates[i]));
    // lightweight-charts Time string must be ISO date like YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(time)) continue;
    out.push({ time, value: v });
  }
  out.sort((a, b) => a.time.localeCompare(b.time));
  return out;
}

function slicePointsToRange(
  points: { time: string; value: number }[],
  startIso?: string,
  endIso?: string,
): { time: string; value: number }[] {
  if (!points.length) return points;
  const start = startIso?.trim().slice(0, 10) || "";
  const end = endIso?.trim().slice(0, 10) || "";
  if (!start && !end) return points;
  return points.filter((p) => (!start || p.time >= start) && (!end || p.time <= end));
}

function rebasePointsTo100(
  points: { time: string; value: number }[],
): { time: string; value: number }[] | null {
  if (points.length < 2) return null;
  const rebased = rebaseIndexedValuesTo100(points.map((p) => p.value));
  if (!rebased) return null;
  return points.map((p, i) => ({ time: p.time, value: rebased[i] }));
}

type Chart1yCanvasProps = {
  chart1y: ThemeChart1yV0 | undefined;
  benchmarkPerformance?: ChartPerformanceV0;
  activeView: "performance" | "composition";
  /** Composition legend hidden tickers — applied after each canvas rebuild. */
  hiddenSeries?: string[];
  lineApisRef: MutableRefObject<Map<string, ISeriesApi<"Line">>>;
  /** Ref so tooltip meta stays fresh without remounting the chart when `memo` skips canvas render. */
  compositionMetaRef: MutableRefObject<Record<string, CompositionMeta> | undefined>;
  performanceTitleRef: MutableRefObject<string | undefined>;
  /** Live chart instance for PNG export (`takeScreenshot`). */
  chartApiRef: MutableRefObject<IChartApi | null>;
  /** Chart host element — used to restore width after square export capture. */
  chartHostRef: MutableRefObject<HTMLDivElement | null>;
  /** Shown in the chart footer on performance view (left of brand mark). */
  performanceFootnote?: string | null;
  /** Title (+ desktop view toggle) inside the gray chart shell. */
  header?: ReactNode;
  /** Performance / Composition toggle — footer on mobile only. */
  viewToggle?: ReactNode;
  /** Period chips in the footer row (desktop; hidden on mobile). */
  periodControls?: ReactNode;
  /** Period chips above the plot (mobile only). */
  periodControlsMobile?: ReactNode;
  /** Composition legend between chart and footer (mobile only). */
  legend?: ReactNode;
};

/**
 * Isolated from the parent so React re-renders (legend toggle, etc.) do not reconcile away
 * the imperative canvas DOM that lightweight-charts injects into an otherwise "empty" div.
 */
const Chart1yCanvas = memo(function Chart1yCanvas({
  chart1y,
  benchmarkPerformance,
  activeView,
  hiddenSeries = [],
  lineApisRef,
  compositionMetaRef,
  performanceTitleRef,
  chartApiRef,
  chartHostRef,
  performanceFootnote,
  header,
  viewToggle,
  periodControls,
  periodControlsMobile,
  legend,
}: Chart1yCanvasProps) {
  const { theme } = useStockthemesTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [viewHeight, setViewHeight] = useState(CHART_VIEW_HEIGHT_DESKTOP);

  useEffect(() => {
    const mq = window.matchMedia(CHART_VIEW_HEIGHT_MQ);
    const sync = () => {
      const next = mq.matches ? CHART_VIEW_HEIGHT_MOBILE : CHART_VIEW_HEIGHT_DESKTOP;
      setViewHeight(next);
      const chart = chartRef.current;
      const host = wrapRef.current;
      if (chart && host) {
        chart.applyOptions({
          width: Math.max(host.clientWidth, 200),
          height: next,
        });
        fitChartTimeScale(chart);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const shellRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const indexedBaselineRef = useRef<IPriceLine | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const tipColors = chartThemeColors(theme);

  // Keep host ref in sync for export resize/restore.
  useEffect(() => {
    chartHostRef.current = wrapRef.current;
    return () => {
      chartHostRef.current = null;
    };
  }, [chartHostRef]);

  const perf = chart1y?.performance;
  const comp = chart1y?.composition_indexed;
  const hasPerf = Boolean(perf?.dates?.length && perf?.values?.length);
  const hasComp = Boolean(
    comp?.series?.some((s) => s.dates?.length && s.values?.length),
  );

  useEffect(() => {
    setRenderError(null);
    const el = wrapRef.current;
    if (!el) return;
    if (activeView === "performance" && !hasPerf) return;
    if (activeView === "composition" && !hasComp) return;

    lineApisRef.current.clear();

    const width = Math.max(el.clientWidth, 200);
    const height = chartViewHeight();

    let chart: IChartApi | null = null;
    try {
      const themeOpts = chartThemeOptions(themeRef.current);
      const themeChrome = chartThemeColors(themeRef.current);
      chart = createChart(el, {
        autoSize: false,
        width,
        height,
        ...themeOpts,
        layout: {
          ...themeOpts.layout,
          fontSize: 12,
          fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
          // Hide pane logo; lightweight-charts license still requires a site-visible TradingView link (see SiteFooter).
          attributionLogo: false,
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          // Hide the default crosshair "perforated" lines + labels.
          vertLine: {
            color: themeChrome.grid,
            width: 1,
            style: LineStyle.LargeDashed,
            visible: false,
            labelVisible: false,
            labelBackgroundColor: themeChrome.crosshairLabelBg,
          },
          horzLine: {
            color: themeChrome.grid,
            width: 1,
            style: LineStyle.LargeDashed,
            visible: false,
            labelVisible: false,
            labelBackgroundColor: themeChrome.crosshairLabelBg,
          },
        },
        handleScale: {
          mouseWheel: false,
          pinch: false,
          axisPressedMouseMove: false,
        },
        // No horizontal pan: keep the fitted ~1Y range fixed in the viewport.
        handleScroll: false,
        rightPriceScale: {
          ...themeOpts.rightPriceScale,
          scaleMargins: { top: 0.1, bottom: 0.15 },
        },
        timeScale: {
          ...themeOpts.timeScale,
          timeVisible: true,
          secondsVisible: false,
        },
      });
      chartRef.current = chart;
      chartApiRef.current = chart;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setRenderError(`Lightweight Charts init failed: ${msg}`);
      return;
    }

    const perfPointsRaw =
      activeView === "performance" ? toPoints(perf?.dates ?? [], perf?.values ?? []) : null;
    const perfPoints =
      perfPointsRaw && perfPointsRaw.length >= 2
        ? rebasePointsTo100(perfPointsRaw) ?? perfPointsRaw
        : perfPointsRaw;
    const benchmarkPointsRaw = toPoints(
      benchmarkPerformance?.dates ?? [],
      benchmarkPerformance?.values ?? [],
    );
    const compRange = (() => {
      if (activeView !== "composition" || !comp?.series?.length) return null;
      let start = "";
      let end = "";
      for (const s of comp.series) {
        if (!s.dates?.length || !s.values?.length) continue;
        const pts = toPoints(s.dates, s.values);
        if (!pts.length) continue;
        const sStart = pts[0]?.time || "";
        const sEnd = pts[pts.length - 1]?.time || "";
        if (!start || (sStart && sStart < start)) start = sStart;
        if (!end || (sEnd && sEnd > end)) end = sEnd;
      }
      return start && end ? { start, end } : null;
    })();
    const benchmarkAligned = (() => {
      if (activeView === "composition") {
        return slicePointsToRange(
          benchmarkPointsRaw,
          compRange?.start,
          compRange?.end,
        );
      }
      // Performance: benchmark is period-sliced upstream — do not clip to theme span
      // (theme may still be on ~1Y embedded data while 2Y/5Y sidecar loads).
      return benchmarkPointsRaw;
    })();
    const benchmarkRebased =
      benchmarkAligned && benchmarkAligned.length >= 2
        ? rebasePointsTo100(benchmarkAligned) ?? benchmarkAligned
        : benchmarkAligned;
    const benchmarkPoints =
      benchmarkRebased && benchmarkRebased.length >= 20 ? benchmarkRebased : null;
    const perfHasPoints = Boolean(perfPoints && perfPoints.length);

    const seriesIdByApi = new Map<ISeriesApi<"Line">, string>();
    /** Single series in performance mode — skip nearest-line scan on every crosshair frame. */
    let perfLineApi: ISeriesApi<"Line"> | undefined;
    /** Prefer a always-visible series (perf / SPY) so legend toggles don’t drop the 100 line. */
    let baselineHost: ISeriesApi<"Line"> | undefined;
    indexedBaselineRef.current = null;
    try {
      if (activeView === "performance" && perfPoints) {
        const series = chart.addLineSeries({
          color: performanceLineColor(themeRef.current),
          lineWidth: 2,
          // Empty title: LW still draws colored end labels on the pane when title is set,
          // even if lastValueVisible is false. Tooltip uses PERF_SERIES_ID map instead.
          title: "",
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: true,
          priceFormat: INTEGER_PRICE_FORMAT,
        });
        series.setData(perfPoints);
        perfLineApi = series;
        baselineHost = series;
        lineApisRef.current.set(PERF_SERIES_ID, series);
        seriesIdByApi.set(series, PERF_SERIES_ID);
        if (benchmarkPoints && benchmarkPoints.length) {
          const bench = chart.addLineSeries({
            color: "rgba(173, 182, 199, 0.85)",
            lineWidth: 2,
            lineStyle: LineStyle.Dotted,
            title: "",
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
            priceFormat: INTEGER_PRICE_FORMAT,
          });
          bench.setData(benchmarkPoints);
        }
      } else if (activeView === "composition" && comp?.series) {
        if (benchmarkPoints && benchmarkPoints.length) {
          const bench = chart.addLineSeries({
            color: "rgba(173, 182, 199, 0.85)",
            lineWidth: 2,
            lineStyle: LineStyle.Dotted,
            title: "",
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
            priceFormat: INTEGER_PRICE_FORMAT,
          });
          bench.setData(benchmarkPoints);
          baselineHost = bench;
        }
        const hidden = new Set(hiddenSeries);
        comp.series.forEach((s, i) => {
          if (!s.dates?.length || !s.values?.length) return;
          const pts = toPoints(s.dates, s.values);
          if (!pts.length) return;
          const series = chart.addLineSeries({
            color: PALETTE[i % PALETTE.length],
            lineWidth: 2,
            title: "",
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
            visible: !hidden.has(s.ticker),
            priceFormat: INTEGER_PRICE_FORMAT,
          });
          series.setData(pts);
          lineApisRef.current.set(s.ticker, series);
          seriesIdByApi.set(series, s.ticker);
          if (!baselineHost) baselineHost = series;
        });
      }

      if (baselineHost) {
        indexedBaselineRef.current = attachIndexedBaseline(baselineHost, themeRef.current);
      }

      if (activeView === "performance" && !perfHasPoints) {
        setRenderError("No valid performance points to plot (dates/values parsing).");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setRenderError(`Lightweight Charts render failed: ${msg}`);
    }

    fitChartTimeScale(chart);

    const tickerToSeriesName = new Map<string, string | undefined>();
    comp?.series?.forEach((s) => tickerToSeriesName.set(s.ticker, s.name));

    /** Only toggle the previous/next series — avoid O(n) applyOptions on every crosshair frame. */
    let seriesWithCrosshairMarker: ISeriesApi<"Line"> | undefined;
    const syncCompositionCrosshairMarkers = (picked: ISeriesApi<"Line"> | undefined) => {
      if (activeView !== "composition") return;
      if (seriesWithCrosshairMarker === picked) return;
      if (seriesWithCrosshairMarker) {
        seriesWithCrosshairMarker.applyOptions({ crosshairMarkerVisible: false });
      }
      seriesWithCrosshairMarker = picked;
      if (picked) {
        picked.applyOptions({ crosshairMarkerVisible: true });
      }
    };

    let crosshairRaf = 0;
    let pendingCrosshair: MouseEventParams | null = null;
    let lastPerfTooltipText = "";
    let lastCompositionTipKey = "";

    const flushCrosshair = () => {
      crosshairRaf = 0;
      const param = pendingCrosshair;
      pendingCrosshair = null;
      const tooltip = tooltipRef.current;
      if (!tooltip || !chartRef.current) return;

      if (!param?.point) {
        tooltip.style.display = "none";
        lastPerfTooltipText = "";
        lastCompositionTipKey = "";
        syncCompositionCrosshairMarkers(undefined);
        return;
      }
      const hovered =
        activeView === "performance"
          ? perfLineApi
          : pickLineSeriesForTooltip(param, seriesIdByApi);
      if (!hovered) {
        tooltip.style.display = "none";
        lastPerfTooltipText = "";
        lastCompositionTipKey = "";
        syncCompositionCrosshairMarkers(undefined);
        return;
      }
      const id = seriesIdByApi.get(hovered);
      if (!id) {
        tooltip.style.display = "none";
        lastPerfTooltipText = "";
        lastCompositionTipKey = "";
        syncCompositionCrosshairMarkers(undefined);
        return;
      }

      syncCompositionCrosshairMarkers(hovered);

      const price = lineDataValue(param.seriesData.get(hovered));
      const priceStr =
        price != null ? price.toLocaleString(undefined, { maximumFractionDigits: 0 }) : null;
      const dateLabel = formatTooltipDate(param.time);

      if (id === PERF_SERIES_ID) {
        const perfLabel =
          performanceTitleRef.current?.trim() ||
          perf?.aggregation?.trim() ||
          "Performance";
        const nextText = priceStr != null
          ? `${dateLabel ? `${dateLabel} · ` : ""}${perfLabel} — ${priceStr}`
          : `${dateLabel ? `${dateLabel} · ` : ""}${perfLabel}`;
        if (nextText !== lastPerfTooltipText) {
          lastPerfTooltipText = nextText;
          tooltip.innerHTML = "";
          tooltip.textContent = nextText;
        }
      } else {
        const upper = id.toUpperCase();
        const name =
          compositionMetaRef.current?.[upper]?.name?.trim() ||
          tickerToSeriesName.get(id)?.trim() ||
          "";
        const displayTitle = name || id;
        const valueLine = priceStr != null ? escapeHtml(priceStr) : "—";
        const dateLine = dateLabel ? escapeHtml(dateLabel) : "";
        const isLight = themeRef.current === "light";
        // Match live dark tooltip: muted date/value, bright title; light keeps readable ink.
        const muted = isLight ? "#6b6888" : "#a6abb9";
        const emphasis = isLight ? "#1e1c36" : "#e8eaed";
        const tipKey = `${themeRef.current}\x00${dateLine}\x00${displayTitle}\x00${valueLine}`;
        if (tipKey !== lastCompositionTipKey) {
          lastCompositionTipKey = tipKey;
          tooltip.innerHTML = [
            dateLine
              ? `<div style="color:${muted};white-space:nowrap;font-variant-numeric:tabular-nums">${dateLine}</div>`
              : "",
            `<div style="color:${emphasis};font-weight:600;white-space:nowrap">${escapeHtml(displayTitle)}</div>`,
            `<div style="color:${muted};white-space:nowrap;font-variant-numeric:tabular-nums">${valueLine}</div>`,
          ].join("");
        }
      }

      tooltip.style.display = "block";
      tooltip.style.width = "max-content";
      const shell = shellRef.current;
      const shellW = shell?.clientWidth ?? 0;
      const shellH = shell?.clientHeight ?? 0;
      const tipW = tooltip.offsetWidth;
      const tipH = tooltip.offsetHeight;
      let lx = Math.round(param.point.x + 10);
      let ly = Math.round(param.point.y + 10);
      if (shellW > 0 && lx + tipW > shellW - 8) lx = Math.round(param.point.x - tipW - 10);
      if (shellH > 0 && ly + tipH > shellH - 8) ly = Math.round(param.point.y - tipH - 10);
      if (shellW > 0) lx = Math.max(8, Math.min(lx, shellW - tipW - 8));
      if (shellH > 0) ly = Math.max(8, Math.min(ly, shellH - tipH - 8));
      tooltip.style.left = `${lx}px`;
      tooltip.style.top = `${ly}px`;
    };

    const handleCrosshairMove = (param: MouseEventParams) => {
      pendingCrosshair = param;
      if (crosshairRaf !== 0) return;
      crosshairRaf = requestAnimationFrame(flushCrosshair);
    };
    chart.subscribeCrosshairMove(handleCrosshairMove);

    let resizeFitTimer: ReturnType<typeof setTimeout> | null = null;
    let lastObservedWidth = width;
    let lastObservedHeight = height;
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!wrapRef.current || !chartRef.current) return;
            const w = Math.max(wrapRef.current.clientWidth, 200);
            const h = chartViewHeight();
            if (w === lastObservedWidth && h === lastObservedHeight) return;
            lastObservedWidth = w;
            lastObservedHeight = h;
            if (resizeFitTimer !== null) clearTimeout(resizeFitTimer);
            resizeFitTimer = setTimeout(() => {
              resizeFitTimer = null;
              if (!wrapRef.current || !chartRef.current) return;
              const w2 = Math.max(wrapRef.current.clientWidth, 200);
              const h2 = chartViewHeight();
              lastObservedWidth = w2;
              lastObservedHeight = h2;
              chartRef.current.applyOptions({ width: w2, height: h2 });
              fitChartTimeScale(chartRef.current);
            }, 120);
          })
        : null;
    ro?.observe(el);

    return () => {
      if (crosshairRaf !== 0) {
        cancelAnimationFrame(crosshairRaf);
      }
      if (resizeFitTimer !== null) {
        clearTimeout(resizeFitTimer);
      }
      ro?.disconnect();
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      // Lightweight charts can throw in dev/HMR if teardown runs after node detaches.
      try {
        chart?.remove();
      } catch {
        // no-op
      }
      chartRef.current = null;
      chartApiRef.current = null;
      indexedBaselineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- perf/comp/benchmark are sliced upstream; hiddenSeries applied in follow-up effect
  }, [chart1y, benchmarkPerformance, activeView, lineApisRef, chartApiRef]);

  /** Legend toggle without full chart rebuild (composition only). */
  useEffect(() => {
    if (activeView !== "composition") return;
    const hidden = new Set(hiddenSeries);
    for (const [id, api] of lineApisRef.current.entries()) {
      api.applyOptions({ visible: !hidden.has(id) });
    }
  }, [activeView, hiddenSeries, lineApisRef]);

  /** Theme flip: recolor only — do not rebuild series / data. */
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    applyChartTheme(chart, theme);
    const baseline = indexedBaselineRef.current;
    if (baseline) applyIndexedBaselineTheme(baseline, theme);
    lineApisRef.current.get(PERF_SERIES_ID)?.applyOptions({
      color: performanceLineColor(theme),
    });
  }, [theme, lineApisRef]);

  return (
    <div ref={shellRef} className={styles.chartShell}>
      {header}
      {periodControlsMobile}
      <div ref={wrapRef} className={styles.chartBox} style={{ minHeight: viewHeight }} />
      {legend ? <div className={styles.legendSlot}>{legend}</div> : null}
      <div className={styles.chartFooter}>
        <div className={styles.chartFooterMeta}>
          {viewToggle ? <div className={styles.viewToggleBar}>{viewToggle}</div> : null}
          <div className={styles.chartFooterLeft} aria-hidden="true">
            <BrandWatermark className={styles.chartBrandLockup} />
            {performanceFootnote ? (
              <span className={styles.chartBrandNote}>{performanceFootnote}</span>
            ) : null}
          </div>
        </div>
        {periodControls}
      </div>
      <div
        ref={tooltipRef}
        style={{
          position: "absolute",
          zIndex: 100,
          display: "none",
          padding: "6px 10px",
          borderRadius: 8,
          background: theme === "dark" ? "rgba(15, 17, 21, 0.92)" : "rgba(247, 246, 252, 0.96)",
          border: `1px solid ${tipColors.border}`,
          color: tipColors.text,
          fontSize: 12,
          pointerEvents: "none",
          // Avoid absolute shrink-to-fit collapsing into a tall narrow column.
          width: "max-content",
          maxWidth: 360,
          lineHeight: 1.35,
        }}
      />
      {renderError ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
            background: theme === "dark" ? "rgba(15, 17, 21, 0.8)" : "rgba(247, 246, 252, 0.92)",
            color: tipColors.text,
            fontSize: 13,
            lineHeight: 1.4,
            textAlign: "center",
            borderRadius: 8,
          }}
        >
          {renderError}
        </div>
      ) : null}
    </div>
  );
});

export type Chart1yLightweightProps = {
  chart1y: ThemeChart1yV0 | undefined;
  benchmarkPerformance?: ChartPerformanceV0;
  compositionMetaByTicker?: Record<string, CompositionMeta>;
  /** Performance-line tooltip label; overrides JSON `performance.aggregation` (e.g. "average"). */
  performanceTitle?: string;
  /** See `Chart1yPanelProps.compositionLegendShowSeriesBadge`. */
  compositionLegendShowSeriesBadge?: boolean;
  /**
   * When false, composition legend omits the market-cap column (e.g. home highlighted chart).
   * Group ticker-preview column is unchanged when present.
   */
  compositionLegendShowMcap?: boolean;
  /**
   * Manifest custom event dates (IranWar, LibDay, …). When set, shows period controls
   * and defaults the chart to 1Y instead of the full embedded history window.
   */
  selectedDates?: ManifestSelectedDateV0[];
  /** When set, 2Y/5Y/custom periods lazy-load slim ``.chart.v0.json`` (no full detail JSON fetch). */
  sidecarEntity?: { kind: OverlayEntityKind; slug: string };
};

function formatMarketCap(v: number | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return "MCap n/a";
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${Math.round(v).toLocaleString()}`;
}

/**
 * ~1Y performance / composition lines via lightweight-charts (bundled; static-export friendly).
 * Composition view: clickable legend toggles `series.applyOptions({ visible })`. Performance is a single line — no legend.
 */
export function Chart1yLightweight({
  chart1y,
  benchmarkPerformance,
  compositionMetaByTicker,
  performanceTitle,
  compositionLegendShowSeriesBadge = true,
  compositionLegendShowMcap = true,
  selectedDates,
  sidecarEntity,
}: Chart1yLightweightProps) {
  const showPeriodControls = selectedDates !== undefined;
  const customPeriods = useMemo(
    () => (showPeriodControls ? chartCustomPeriodsFromManifest(selectedDates) : []),
    [showPeriodControls, selectedDates],
  );
  const customAnchorByKey = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of customPeriods) m.set(c.key, c.date);
    return m;
  }, [customPeriods]);

  const [period, setPeriod] = useState<OverlayChartPeriod>("1Y");
  const [extendedPerformance, setExtendedPerformance] = useState<ChartPerformanceV0 | undefined>(
    undefined,
  );
  const [extendedCompositionByTicker, setExtendedCompositionByTicker] = useState<
    Record<string, ChartPerformanceV0>
  >({});
  const [extendedBenchmark, setExtendedBenchmark] = useState<ChartPerformanceV0 | undefined>(
    undefined,
  );
  const extendedPerformanceRef = useRef<ChartPerformanceV0 | undefined>(undefined);
  const extendedBenchmarkRef = useRef<ChartPerformanceV0 | undefined>(undefined);
  const performanceSidecarFetchedRef = useRef("");
  const benchmarkFetchedRef = useRef("");
  extendedPerformanceRef.current = extendedPerformance;
  extendedBenchmarkRef.current = extendedBenchmark;
  const perf = chart1y?.performance;
  const comp = chart1y?.composition_indexed;
  const hasPerf = Boolean(perf?.dates?.length && perf?.values?.length);
  const hasComp = Boolean(
    comp?.series?.some((s) => s.dates?.length && s.values?.length),
  );

  // Always prefer Performance. CDN theme pages mount with an empty chart first
  // (serverChart stripped); initializing from hasPerf stuck guests on Composition.
  const [view, setView] = useState<"performance" | "composition">("performance");
  const [aggregation, setAggregation] = useState<ChartAggregation>("weighted");
  const [medianSidecar, setMedianSidecar] = useState<ChartMedianSidecarV0 | null>(null);

  const medianEntityKind = sidecarEntity?.kind;
  const medianEntitySlug = sidecarEntity?.slug;
  useEffect(() => {
    setMedianSidecar(null);
    setAggregation("weighted");
    if (!showPeriodControls || !medianEntityKind || !medianEntitySlug) return;
    let cancelled = false;
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    // Idle so the Median file does not compete with the Weighted chart's first load.
    const run = () => {
      void fetchChartMedianSidecar(medianEntityKind, medianEntitySlug).then((sidecar) => {
        if (!cancelled) setMedianSidecar(sidecar);
      });
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(run, { timeout: 2500 });
    } else {
      timeoutId = setTimeout(run, 400);
    }
    return () => {
      cancelled = true;
      if (idleId != null && typeof window !== "undefined" && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, [showPeriodControls, medianEntityKind, medianEntitySlug]);

  const medianKeys = useMemo(() => medianWindowKeys(medianSidecar), [medianSidecar]);
  const hasMedian = medianKeys.size > 0;

  const chart1ySorted = useMemo(() => {
    if (!chart1y) return chart1y;
    const c = chart1y.composition_indexed;
    if (!c?.series?.length) return chart1y;
    const series = sortCompositionSeriesByMarketCapDesc(c.series, compositionMetaByTicker);
    return { ...chart1y, composition_indexed: { ...c, series } };
  }, [chart1y, compositionMetaByTicker]);

  /** Short themes: same display inversion as /factors compare (CDN vs dev disk cache can differ). */
  const chart1yForRender = useMemo(() => {
    const base = chart1ySorted;
    if (!base) return base;

    let next = base;
    const comp = base.composition_indexed;
    if (comp?.series?.length) {
      let compChanged = false;
      const series = comp.series.map((s) => {
        if (!s.dates?.length || !s.values?.length) return s;
        const sanitized =
          sanitizeChartPerformanceForDisplay({ dates: s.dates, values: s.values }) ??
          ({ dates: s.dates, values: s.values } satisfies ChartPerformanceV0);
        if (sanitized.dates === s.dates && sanitized.values === s.values) return s;
        compChanged = true;
        return { ...s, dates: sanitized.dates, values: sanitized.values };
      });
      if (compChanged) {
        next = { ...next, composition_indexed: { ...comp, series } };
      }
    }

    const p = next.performance;
    if (!p?.values?.length) return next === base ? base : next;
    const sanitized = sanitizeChartPerformanceForDisplay(p) ?? p;
    const title = performanceTitle?.trim() ?? "";
    const values = applyShortThemePerformanceDisplay(title, sanitized.values, sanitized);
    const perf =
      values === sanitized.values ? sanitized : { ...sanitized, values };
    if (perf === p && next === base) return base;
    return { ...next, performance: perf };
  }, [chart1ySorted, performanceTitle]);

  // Sidecar JSON is already multi-year (max_window 5y). Keep it across 1Y↔2Y↔5Y so
  // period switches only re-slice — no N-ticker refetch or blank flash.
  useEffect(() => {
    setExtendedPerformance(undefined);
    setExtendedCompositionByTicker({});
    setExtendedBenchmark(undefined);
    extendedPerformanceRef.current = undefined;
    extendedBenchmarkRef.current = undefined;
    performanceSidecarFetchedRef.current = "";
    benchmarkFetchedRef.current = "";
  }, [sidecarEntity?.kind, sidecarEntity?.slug]);

  const referenceLastIso = useMemo(
    () =>
      referenceLastIsoFromPerformances([
        chart1yForRender?.performance,
        benchmarkPerformance,
      ]),
    [chart1yForRender?.performance, benchmarkPerformance],
  );

  const activeView: "performance" | "composition" =
    view === "composition" && hasComp
      ? "composition"
      : hasPerf
        ? "performance"
        : hasComp
          ? "composition"
          : "performance";
  const isMedian = activeView === "performance" && aggregation === "median" && hasMedian;

  const customAnchorIso = isStandardPeriod(period)
    ? undefined
    : customAnchorByKey.get(period);

  // Prefetch multi-year theme/group sidecar once so the first 2Y/5Y click only re-slices.
  useEffect(() => {
    if (!showPeriodControls || !sidecarEntity) return;
    let cancelled = false;
    void fetchChartSidecar(sidecarEntity.kind, sidecarEntity.slug)
      .then((sidecar) => {
        if (cancelled || !sidecar?.performance?.dates?.length) return;
        let perf = sanitizeChartPerformanceForDisplay(sidecar.performance) ?? sidecar.performance;
        const title = performanceTitle?.trim() ?? "";
        const values = applyShortThemePerformanceDisplay(title, perf.values, perf);
        if (values !== perf.values) perf = { ...perf, values };
        if (isSuspiciousChartPerformanceCliff(perf, chart1yForRender?.performance)) return;
        setExtendedPerformance(perf);
      })
      .catch(() => {
        /* keep embedded window on CDN miss */
      });
    return () => {
      cancelled = true;
    };
    // Only on entity change — period switches reuse this cache.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount/entity prefetch
  }, [showPeriodControls, sidecarEntity?.kind, sidecarEntity?.slug]);

  const needsExtendedHistory = useMemo(
    () =>
      Boolean(
        showPeriodControls &&
          sidecarEntity &&
          performanceNeedsExtendedHistory(
            chart1yForRender?.performance,
            period,
            referenceLastIso,
            customAnchorIso,
          ),
      ),
    [
      showPeriodControls,
      sidecarEntity,
      chart1yForRender?.performance,
      period,
      referenceLastIso,
      customAnchorIso,
    ],
  );

  useEffect(() => {
    if (!needsExtendedHistory || !sidecarEntity) return;
    const fetchToken = `${sidecarEntity.kind}:${sidecarEntity.slug}:${period}:${customAnchorIso ?? ""}`;
    const merged = mergeExtendedChartPerformance(
      chart1yForRender?.performance,
      extendedPerformanceRef.current,
    );
    if (
      merged &&
      extendedPerformanceRef.current &&
      !performanceNeedsExtendedHistory(merged, period, referenceLastIso, customAnchorIso)
    ) {
      performanceSidecarFetchedRef.current = fetchToken;
      return;
    }
    if (performanceSidecarFetchedRef.current === fetchToken) return;

    let cancelled = false;
    void fetchChartSidecar(sidecarEntity.kind, sidecarEntity.slug)
      .then((sidecar) => {
        if (cancelled || !sidecar?.performance?.dates?.length) return;
        let perf = sanitizeChartPerformanceForDisplay(sidecar.performance) ?? sidecar.performance;
        const title = performanceTitle?.trim() ?? "";
        const values = applyShortThemePerformanceDisplay(title, perf.values, perf);
        if (values !== perf.values) perf = { ...perf, values };
        if (isSuspiciousChartPerformanceCliff(perf, chart1yForRender?.performance)) return;
        performanceSidecarFetchedRef.current = fetchToken;
        setExtendedPerformance(perf);
      })
      .catch(() => {
        /* keep embedded window on CDN miss */
      });
    return () => {
      cancelled = true;
    };
  }, [
    needsExtendedHistory,
    sidecarEntity,
    period,
    customAnchorIso,
    referenceLastIso,
    performanceTitle,
    chart1yForRender?.performance,
  ]);

  const needsExtendedBenchmark = useMemo(
    () =>
      Boolean(
        showPeriodControls &&
          performanceNeedsExtendedHistory(
            benchmarkPerformance,
            period,
            referenceLastIso,
            customAnchorIso,
          ),
      ),
    [showPeriodControls, benchmarkPerformance, period, referenceLastIso, customAnchorIso],
  );

  useEffect(() => {
    if (!needsExtendedBenchmark) return;
    const fetchToken = `${period}:${customAnchorIso ?? ""}`;
    const merged = mergeExtendedChartPerformance(
      benchmarkPerformance,
      extendedBenchmarkRef.current,
    );
    if (
      merged &&
      extendedBenchmarkRef.current &&
      !performanceNeedsExtendedHistory(merged, period, referenceLastIso, customAnchorIso)
    ) {
      benchmarkFetchedRef.current = fetchToken;
      return;
    }
    if (benchmarkFetchedRef.current === fetchToken) return;

    let cancelled = false;
    void fetchSpyBenchmarkPerformance()
      .then((perf) => {
        if (cancelled || !perf?.dates?.length) return;
        const sanitized = sanitizeChartPerformanceForDisplay(perf) ?? perf;
        if (isSuspiciousChartPerformanceCliff(sanitized, benchmarkPerformance)) return;
        benchmarkFetchedRef.current = fetchToken;
        setExtendedBenchmark(sanitized);
      })
      .catch(() => {
        /* keep embedded benchmark on CDN miss */
      });
    return () => {
      cancelled = true;
    };
  }, [
    needsExtendedBenchmark,
    period,
    customAnchorIso,
    referenceLastIso,
    benchmarkPerformance,
  ]);

  const compositionSidecarKind = sidecarEntity
    ? compositionSeriesSidecarKind(sidecarEntity.kind)
    : null;

  const compositionTickersNeedingFetch = useMemo(() => {
    if (activeView !== "composition" || !compositionSidecarKind) {
      return [];
    }
    const forHistory =
      showPeriodControls
        ? compositionTickersNeedingExtendedHistory(
            chart1yForRender,
            period,
            referenceLastIso,
            customAnchorIso,
            extendedCompositionByTicker,
          )
        : [];
    const forLiveTail = compositionTickersNeedingLiveTail(
      chart1yForRender,
      referenceLastIso,
      extendedCompositionByTicker,
    );
    return Array.from(new Set([...forHistory, ...forLiveTail]));
  }, [
    showPeriodControls,
    activeView,
    compositionSidecarKind,
    chart1yForRender,
    period,
    referenceLastIso,
    customAnchorIso,
    extendedCompositionByTicker,
  ]);

  const compositionTickersFetchKey = compositionTickersNeedingFetch.slice().sort().join("\0");
  const compositionLiveTailTickerSet = useMemo(() => {
    if (!referenceLastIso || !chart1yForRender?.composition_indexed?.series?.length) {
      return new Set<string>();
    }
    return new Set(
      compositionTickersNeedingLiveTail(
        chart1yForRender,
        referenceLastIso,
        extendedCompositionByTicker,
      ),
    );
  }, [chart1yForRender, referenceLastIso, extendedCompositionByTicker]);
  const compositionLiveTailFetchKey = Array.from(compositionLiveTailTickerSet).sort().join("\0");
  const compSeriesRef = useRef(chart1yForRender?.composition_indexed?.series);
  compSeriesRef.current = chart1yForRender?.composition_indexed?.series;
  const [compositionHistoryLoading, setCompositionHistoryLoading] = useState(false);

  useEffect(() => {
    if (!compositionSidecarKind || !compositionTickersFetchKey) {
      setCompositionHistoryLoading(false);
      return;
    }

    const tickersToFetch = compositionTickersFetchKey.split("\0").filter(Boolean);
    const liveTail = new Set(
      compositionLiveTailFetchKey ? compositionLiveTailFetchKey.split("\0").filter(Boolean) : [],
    );
    let cancelled = false;
    setCompositionHistoryLoading(true);
    void Promise.all(
      tickersToFetch.map(async (tickerKey) => {
        const slug = normalizeCompositionSidecarSlug(compositionSidecarKind, tickerKey);
        // Only bust cache for series that need a live tail — history-only names reuse
        // the in-memory / HTTP-cached sidecar (full 5y payload).
        const sidecar = await fetchChartSidecar(compositionSidecarKind, slug, undefined, {
          live: liveTail.has(tickerKey),
        });
        if (!sidecar?.performance?.dates?.length) return null;
        const series = compSeriesRef.current?.find(
          (s) => s.ticker.trim().toUpperCase() === tickerKey,
        );
        const baseline = series
          ? ({ dates: series.dates, values: series.values } satisfies ChartPerformanceV0)
          : undefined;
        let perf = sanitizeChartPerformanceForDisplay(sidecar.performance) ?? sidecar.performance;
        if (isSuspiciousChartPerformanceCliff(perf, baseline)) return null;
        return { tickerKey, perf };
      }),
    )
      .then((rows) => {
        if (cancelled) return;
        const updates: Record<string, ChartPerformanceV0> = {};
        for (const row of rows) {
          if (!row) continue;
          updates[row.tickerKey] = row.perf;
        }
        startTransition(() => {
          if (Object.keys(updates).length > 0) {
            setExtendedCompositionByTicker((prev) => ({ ...prev, ...updates }));
          }
          setCompositionHistoryLoading(false);
        });
      })
      .catch(() => {
        if (!cancelled) setCompositionHistoryLoading(false);
        /* keep embedded composition window on CDN miss */
      });

    return () => {
      cancelled = true;
    };
  }, [compositionSidecarKind, compositionTickersFetchKey, compositionLiveTailFetchKey]);

  const chart1yWithHistory = useMemo(() => {
    const withPerf = chart1yWithExtendedPerformance(chart1yForRender, extendedPerformance);
    return chart1yWithExtendedComposition(withPerf, extendedCompositionByTicker);
  }, [chart1yForRender, extendedPerformance, extendedCompositionByTicker]);

  const performancesForSupport = useMemo(
    () => chartPerformancesForDetailPeriodSupport(chart1yWithHistory, activeView),
    [chart1yWithHistory, activeView],
  );

  const supportedPeriods = useMemo(() => {
    if (isMedian) {
      return new Set(OVERLAY_STANDARD_PERIODS.filter((p) => medianKeys.has(p)));
    }
    const supported = computeOverlaySupportedPeriods(referenceLastIso, performancesForSupport);
    // Theme/group detail can lazy-load the 5Y chart sidecar — keep 2Y/5Y clickable so the
    // fetch can start. Without this, buttons stay disabled until history arrives and clicks
    // do nothing.
    if (showPeriodControls && sidecarEntity) {
      supported.add("2Y");
      supported.add("5Y");
    }
    return supported;
  }, [isMedian, medianKeys, referenceLastIso, performancesForSupport, showPeriodControls, sidecarEntity]);

  const supportedCustomPeriodKeys = useMemo(() => {
    if (isMedian) {
      return new Set(customPeriods.map((c) => c.key).filter((k) => medianKeys.has(k)));
    }
    const supported =
      showPeriodControls
        ? computeOverlaySupportedCustomPeriodKeys(
            performancesForSupport,
            customPeriods.map((c) => ({ key: c.key, date: c.date })),
          )
        : new Set<string>();
    if (showPeriodControls && sidecarEntity) {
      for (const c of customPeriods) supported.add(c.key);
    }
    return supported;
  }, [isMedian, medianKeys, showPeriodControls, performancesForSupport, customPeriods, sidecarEntity]);

  useEffect(() => {
    if (!showPeriodControls) return;
    if (isMedian) {
      if (!medianKeys.has(String(period))) setPeriod(medianKeys.has("1Y") ? "1Y" : [...medianKeys][0]);
      return;
    }
    // Keep the user's selection while the extended sidecar is in flight. Snapping
    // back to 1Y here made 2Y/5Y clicks look like no-ops on slow networks.
    if (needsExtendedHistory) return;
    if (isStandardPeriod(period) && !supportedPeriods.has(period)) {
      setPeriod("1Y");
    } else if (
      !isStandardPeriod(period) &&
      customPeriods.some((c) => c.key === period) &&
      !supportedCustomPeriodKeys.has(period)
    ) {
      setPeriod("1Y");
    }
  }, [
    showPeriodControls,
    isMedian,
    medianKeys,
    period,
    supportedPeriods,
    supportedCustomPeriodKeys,
    customPeriods,
    needsExtendedHistory,
  ]);

  const chart1yForCanvas = useMemo(() => {
    if (!showPeriodControls || !chart1yWithHistory) return chart1yWithHistory;
    const sliced = sliceThemeChart1yForPeriod(
      chart1yWithHistory,
      period,
      customAnchorIso,
      referenceLastIso,
    );
    if (!isMedian) return sliced;
    // Median windows are precomputed per period (each name's return since the window start).
    const median = medianWindowPerformance(medianSidecar, String(period));
    return median ? { ...sliced, performance: median } : sliced;
  }, [
    showPeriodControls,
    chart1yWithHistory,
    period,
    customAnchorIso,
    referenceLastIso,
    isMedian,
    medianSidecar,
  ]);

  const benchmarkForCanvas = useMemo(() => {
    const merged = mergeExtendedChartPerformance(benchmarkPerformance, extendedBenchmark);
    if (!showPeriodControls) return merged;
    return sliceBenchmarkForPeriod(
      merged,
      period,
      customAnchorIso,
      referenceLastIso,
    );
  }, [
    showPeriodControls,
    benchmarkPerformance,
    extendedBenchmark,
    period,
    customAnchorIso,
    referenceLastIso,
  ]);

  const canvasInputKey = useMemo(
    () => chartDataCanvasKey(chart1yForCanvas, benchmarkForCanvas, activeView, period),
    [chart1yForCanvas, benchmarkForCanvas, activeView, period],
  );
  const canvasChart1y = useMemo(() => chart1yForCanvas, [canvasInputKey]);
  const canvasBenchmark = useMemo(() => benchmarkForCanvas, [canvasInputKey]);

  const periodWindowLabel = showPeriodControls
    ? chartPeriodWindowLabel(period, customPeriods)
    : "the Past Year";

  const lineApisRef = useRef<Map<string, ISeriesApi<"Line">>>(new Map());
  const chartApiRef = useRef<IChartApi | null>(null);
  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const compositionMetaRef = useRef(compositionMetaByTicker);
  const performanceTitleRef = useRef(performanceTitle);
  /** Tickers hidden via legend click (state drives visibility; synced after canvas rebuild). */
  const [hiddenSeries, setHiddenSeries] = useState<string[]>([]);
  const hiddenSet = useMemo(() => new Set(hiddenSeries), [hiddenSeries]);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const { theme: uiTheme } = useStockthemesTheme();

  useEffect(() => {
    setHiddenSeries([]);
  }, [period, activeView, sidecarEntity?.kind, sidecarEntity?.slug]);

  useEffect(() => {
    compositionMetaRef.current = compositionMetaByTicker;
  }, [compositionMetaByTicker]);

  useEffect(() => {
    performanceTitleRef.current = performanceTitle;
  }, [performanceTitle]);

  const toggleSeries = useCallback((id: string) => {
    setHiddenSeries((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  /** Phone layout (≤640): cadence above chart, wrap legend, etc. Desktop stays pre-mobile. */
  const [isPhone, setIsPhone] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const sync = () => setIsPhone(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const handleDownloadPng = useCallback(async () => {
    const chart = chartApiRef.current;
    const host = chartHostRef.current;
    if (!chart || !host || downloadBusy) return;
    setDownloadBusy(true);
    try {
      // Lazy-load export helpers so idle chart pages don't pay for PNG compose code.
      const { chartExportFilename, composeAndDownloadChartPng } = await import(
        "@/lib/exportChartPng"
      );
      // Reflow the live chart into a square viewport so the plot itself is shareable.
      const plotCanvas = await takeSquareChartScreenshot(chart, host);
      const chrome = chartThemeColors(uiTheme);
      const themeLabel = performanceTitle?.trim() || "Theme";
      const titleAccent =
        activeView === "composition"
          ? themeLabel
          : `${themeLabel} ${isMedian ? "Median" : "Index"}`;
      const titleRest =
        activeView === "composition"
          ? `Constituents Over ${periodWindowLabel}`
          : `vs. S&P 500 Index Over ${periodWindowLabel}`;
      const footnote = detailChartFootnote(activeView, isMedian, sidecarEntity?.kind);

      let legendItems: ChartExportLegendItem[] | undefined;
      if (activeView === "composition") {
        const series = chart1ySorted?.composition_indexed?.series ?? [];
        const isGroup = sidecarEntity?.kind === "group" || !compositionLegendShowSeriesBadge;
        legendItems = [];
        series.forEach((s, i) => {
          if (!s.dates?.length || !s.values?.length) return;
          if (hiddenSet.has(s.ticker)) return;
          const meta = compositionMetaByTicker?.[s.ticker.toUpperCase()];
          const name = meta?.name?.trim() || s.name?.trim() || s.ticker;
          const ticker = s.ticker?.trim() || "";
          const label = isGroup || !ticker ? name : `${name} (${ticker})`;
          legendItems!.push({
            color: PALETTE[i % PALETTE.length],
            label,
          });
        });
      }

      await composeAndDownloadChartPng({
        plotCanvas,
        background: chrome.background,
        textPrimary: uiTheme === "light" ? "#0f172a" : "#eaf2f0",
        textSecondary: chrome.text,
        titleAccent,
        titleRest,
        titleAccentColor: uiTheme === "light" ? "#2a9893" : "#26fcd6",
        footnote,
        logoUrl: brandAssetPath("/brand/logo-icon-custom.png"),
        legendItems,
        filename: chartExportFilename({
          slug: sidecarEntity?.slug || themeLabel,
          period: String(period),
          view: isMedian ? "median" : activeView,
        }),
      });
    } finally {
      setDownloadBusy(false);
    }
  }, [
    downloadBusy,
    uiTheme,
    performanceTitle,
    activeView,
    isMedian,
    periodWindowLabel,
    sidecarEntity?.kind,
    sidecarEntity?.slug,
    chart1ySorted?.composition_indexed?.series,
    compositionLegendShowSeriesBadge,
    compositionMetaByTicker,
    hiddenSet,
    period,
  ]);

  if (!hasPerf && !hasComp) {
    return null;
  }
  const themeLabel = performanceTitle?.trim() || "Theme";
  const performanceFootnote = detailChartFootnote(activeView, isMedian, sidecarEntity?.kind);
  const indexLabel = isMedian ? "Median" : "Index";

  const showViewToggle = hasPerf && (hasComp || hasMedian);
  const selectedToggle = activeView === "composition" ? "composition" : isMedian ? "median" : "weighted";
  const renderViewToggle = (className: string) => (
    <div className={className} role="group" aria-label="Chart type">
      <button
        type="button"
        className={selectedToggle === "weighted" ? styles.active : undefined}
        onClick={() =>
          startTransition(() => {
            setView("performance");
            setAggregation("weighted");
          })
        }
      >
        {hasMedian ? "Weighted" : "Performance"}
      </button>
      {hasMedian ? (
        <button
          type="button"
          className={selectedToggle === "median" ? styles.active : undefined}
          title="Median of each name's return since the start of the window"
          onClick={() =>
            startTransition(() => {
              setView("performance");
              setAggregation("median");
            })
          }
        >
          Median
        </button>
      ) : null}
      {hasComp ? (
        <button
          type="button"
          className={selectedToggle === "composition" ? styles.active : undefined}
          onClick={() => startTransition(() => setView("composition"))}
        >
          Composition
        </button>
      ) : null}
    </div>
  );

  const compositionSeries =
    activeView === "composition" && hasComp
      ? chart1ySorted?.composition_indexed?.series
      : undefined;

  const renderCompositionLegend = (phone: boolean) => {
    if (!compositionSeries?.length) return null;
    return (
      <div
        className={phone ? styles.legendInline : styles.legend}
        role="group"
        aria-label="Series — click a name to show or hide on the chart"
      >
        {compositionSeries.map((s, i) => {
          if (!s.dates?.length || !s.values?.length) return null;
          const meta = compositionMetaByTicker?.[s.ticker.toUpperCase()];
          const name = meta?.name?.trim() || s.name?.trim() || "";
          const ticker = s.ticker?.trim() || "";
          const tickersPreview = meta?.tickersPreview?.trim();
          const tip = [name || ticker, tickersPreview].filter(Boolean).join(" · ");
          if (phone) {
            // Theme pages: short ticker chips. Group pages: ticker is a theme slug —
            // prefer display name (desktop already does).
            const isGroupLegend =
              sidecarEntity?.kind === "group" || !compositionLegendShowSeriesBadge;
            const label = isGroupLegend
              ? name || ticker || "?"
              : ticker || name || "?";
            return (
              <button
                key={s.ticker}
                type="button"
                className={`${styles.legendChip} ${hiddenSet.has(s.ticker) ? styles.legendItemMuted : ""}`}
                aria-pressed={!hiddenSet.has(s.ticker)}
                title={tip || label}
                onClick={() => toggleSeries(s.ticker)}
              >
                <span
                  className={styles.swatch}
                  style={{ background: PALETTE[i % PALETTE.length] }}
                />
                <span className={styles.legendChipLabel}>{label}</span>
              </button>
            );
          }
          const showThirdColumn = Boolean(tickersPreview) || compositionLegendShowMcap;
          const stackedLegend = Boolean(tickersPreview);
          return (
            <div
              key={s.ticker}
              role="button"
              tabIndex={0}
              className={`${styles.legendItemButton} ${!showThirdColumn ? styles.legendItemButtonTwoCol : ""} ${stackedLegend ? styles.legendItemButtonStacked : ""} ${hiddenSet.has(s.ticker) ? styles.legendItemMuted : ""}`}
              aria-pressed={!hiddenSet.has(s.ticker)}
              title={tip || undefined}
              onClick={() => toggleSeries(s.ticker)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleSeries(s.ticker);
                }
              }}
            >
              <span
                className={styles.swatch}
                style={{ background: PALETTE[i % PALETTE.length] }}
              />
              <span className={styles.legendNameCell}>
                {name ? (
                  <span className={styles.legendLabel}>{name}</span>
                ) : ticker ? (
                  <span className={styles.legendLabel}>{ticker}</span>
                ) : null}
                {compositionLegendShowSeriesBadge && ticker ? (
                  <span
                    className={styles.legendBadgeHit}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <TickerBadge ticker={ticker} />
                  </span>
                ) : null}
              </span>
              {showThirdColumn ? (
                <span
                  className={
                    tickersPreview ? styles.legendTickers : styles.legendMcap
                  }
                >
                  {tickersPreview
                    ? tickersPreview
                    : formatMarketCap(meta?.marketCapUsd)}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  const periodToolbar = showPeriodControls ? (
    <ChartPeriodToolbar
      period={period}
      onPeriodChange={(next) => {
        startTransition(() => setPeriod(next));
      }}
      supportedPeriods={supportedPeriods}
      supportedCustomPeriodKeys={supportedCustomPeriodKeys}
      customPeriods={customPeriods}
      variant="detail"
      onDownloadPng={() => {
        void handleDownloadPng();
      }}
      downloadBusy={downloadBusy}
    />
  ) : null;

  return (
    <section className={styles.section} aria-label="Theme performance chart">
      <div
        className={
          compositionHistoryLoading
            ? `${styles.chartStage} ${styles.chartStageUpdating}`
            : styles.chartStage
        }
        aria-busy={compositionHistoryLoading || undefined}
      >
        <Chart1yCanvas
          chart1y={canvasChart1y}
          benchmarkPerformance={canvasBenchmark}
          activeView={activeView}
          hiddenSeries={hiddenSeries}
          lineApisRef={lineApisRef}
          compositionMetaRef={compositionMetaRef}
          performanceTitleRef={performanceTitleRef}
          chartApiRef={chartApiRef}
          chartHostRef={chartHostRef}
          performanceFootnote={performanceFootnote}
          legend={isPhone ? renderCompositionLegend(true) : null}
          header={
            <div className={`${styles.toolbar} ${styles.detailToolbar}`}>
              <span className={styles.toolbarLabel}>
                {activeView === "composition" ? (
                  <>
                    <span className={styles.themeTitleAccent}>{themeLabel}</span>
                    <span className={styles.benchmarkTitle}>
                      Constituents Over {periodWindowLabel}
                    </span>
                  </>
                ) : (
                  <>
                    <span className={styles.themeTitleAccent}>
                      {themeLabel} {indexLabel}
                    </span>
                    <span className={styles.benchmarkTitle}>
                      vs. S&P 500 Index Over {periodWindowLabel}
                    </span>
                  </>
                )}
              </span>
              {showViewToggle ? renderViewToggle(`${styles.toggle} ${styles.viewToggleDesktop}`) : null}
            </div>
          }
          viewToggle={showViewToggle ? renderViewToggle(styles.toggle) : null}
          periodControls={
            periodToolbar ? <div className={styles.periodBar}>{periodToolbar}</div> : null
          }
          periodControlsMobile={
            periodToolbar ? (
              <div className={styles.periodBarMobile}>
                <ChartPeriodToolbar
                  period={period}
                  onPeriodChange={(next) => {
                    startTransition(() => setPeriod(next));
                  }}
                  supportedPeriods={supportedPeriods}
                  supportedCustomPeriodKeys={supportedCustomPeriodKeys}
                  customPeriods={customPeriods}
                  variant="detail"
                  onDownloadPng={() => {
                    void handleDownloadPng();
                  }}
                  downloadBusy={downloadBusy}
                />
              </div>
            ) : null
          }
        />
        {compositionHistoryLoading ? (
          <span className={styles.chartUpdatingHint} aria-live="polite">
            Updating history…
          </span>
        ) : null}
      </div>
      {!isPhone ? renderCompositionLegend(false) : null}
    </section>
  );
}
