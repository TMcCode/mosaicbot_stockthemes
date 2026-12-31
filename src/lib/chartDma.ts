import { parseJsonPayload } from "./parseJsonPayload.ts";
import { startIndexForPeriod, type OverlayChartPeriod } from "./sliceIndexedChart.ts";
import type { ChartDmaSidecarV0 } from "@/types/chart_dma.v0";
import type { ChartPerformanceV0 } from "@/types/chart.v0";

export const DMA_SIDECAR_SUFFIX = ".dma.v0.json";

function isoDay(raw: string | undefined): string {
  return String(raw || "").trim().slice(0, 10);
}

function isWeekdaySession(iso: string): boolean {
  const day = isoDay(iso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const wd = new Date(`${day}T12:00:00.000Z`).getUTCDay();
  return wd >= 1 && wd <= 5;
}

function finiteNumber(raw: unknown): number | null {
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function parseChartDmaSidecar(raw: string): ChartDmaSidecarV0 | null {
  try {
    const data = parseJsonPayload<ChartDmaSidecarV0>(raw);
    if (data.schema_version !== "chart_dma.v0") return null;
    if (!data.slug || !Array.isArray(data.dates) || data.dates.length < 2) return null;
    if (!Array.isArray(data.sma50) || !Array.isArray(data.sma200)) return null;
    return data;
  } catch {
    return null;
  }
}

function lastSessionSma(
  dates: string[],
  values: number[],
  window: number,
): number | null {
  let seen = 0;
  let sum = 0;
  const n = Math.min(dates.length, values.length);
  for (let i = n - 1; i >= 0; i--) {
    if (!isWeekdaySession(dates[i])) continue;
    const v = Number(values[i]);
    if (!Number.isFinite(v)) continue;
    sum += v;
    seen += 1;
    if (seen === window) return Math.round((sum / window) * 10_000) / 10_000;
  }
  return null;
}

function alignDmaToTickerDates(
  dma: ChartDmaSidecarV0,
  ticker: ChartPerformanceV0,
): { dates: string[]; sma50: Array<number | null>; sma200: Array<number | null> } {
  const byDate = new Map<string, { sma50: number | null; sma200: number | null }>();
  const n = Math.min(dma.dates.length, dma.sma50.length, dma.sma200.length);
  for (let i = 0; i < n; i++) {
    byDate.set(isoDay(dma.dates[i]), {
      sma50: finiteNumber(dma.sma50[i]),
      sma200: finiteNumber(dma.sma200[i]),
    });
  }
  const dates = ticker.dates.map(isoDay);
  return {
    dates,
    sma50: dates.map((d) => byDate.get(d)?.sma50 ?? null),
    sma200: dates.map((d) => byDate.get(d)?.sma200 ?? null),
  };
}

function tickerTipChanged(
  live: ChartPerformanceV0,
  published: ChartPerformanceV0 | null | undefined,
): boolean {
  if (!published?.dates?.length || !published.values?.length) return true;
  const liveLastDate = isoDay(live.dates[live.dates.length - 1]);
  const pubLastDate = isoDay(published.dates[published.dates.length - 1]);
  if (liveLastDate !== pubLastDate) return true;
  const liveLast = Number(live.values[live.values.length - 1]);
  const pubLast = Number(published.values[published.values.length - 1]);
  return liveLast !== pubLast;
}

/**
 * Keep historical SMAs from the overnight sidecar. If the live 1D tail moved
 * today's ticker point, recompute only the last 50/200 session averages.
 */
export function patchDmaSidecarWithLiveTicker(
  dma: ChartDmaSidecarV0 | null | undefined,
  liveTicker: ChartPerformanceV0 | null | undefined,
  publishedTicker?: ChartPerformanceV0 | null,
): ChartDmaSidecarV0 | null {
  if (!dma || !liveTicker?.dates?.length || !liveTicker.values?.length) return dma ?? null;
  const aligned = alignDmaToTickerDates(dma, liveTicker);
  if (!tickerTipChanged(liveTicker, publishedTicker ?? null)) {
    return { ...dma, dates: aligned.dates, sma50: aligned.sma50, sma200: aligned.sma200 };
  }
  const lastIdx = aligned.dates.length - 1;
  const lastDate = aligned.dates[lastIdx];
  if (isWeekdaySession(lastDate)) {
    aligned.sma50[lastIdx] = lastSessionSma(aligned.dates, liveTicker.values, 50);
    aligned.sma200[lastIdx] = lastSessionSma(aligned.dates, liveTicker.values, 200);
  } else if (lastIdx >= 1) {
    aligned.sma50[lastIdx] = aligned.sma50[lastIdx - 1];
    aligned.sma200[lastIdx] = aligned.sma200[lastIdx - 1];
  }
  return {
    ...dma,
    dates: aligned.dates,
    sma50: aligned.sma50,
    sma200: aligned.sma200,
  };
}

/** Slice SMA to the ticker window and rebase with the ticker's window-start value. */
export function sliceAndRebaseDmaPerformance(
  ticker: ChartPerformanceV0 | undefined,
  dmaValues: Array<number | null> | undefined,
  period: OverlayChartPeriod,
  customAnchorIso?: string,
  referenceLastIso?: string,
): ChartPerformanceV0 | null {
  const dates = ticker?.dates;
  const values = ticker?.values;
  if (!ticker || !Array.isArray(dates) || !Array.isArray(values) || !Array.isArray(dmaValues)) {
    return null;
  }
  const n = Math.min(dates.length, values.length, dmaValues.length);
  if (n < 2) return null;
  const d = dates.slice(0, n);
  const start = startIndexForPeriod(d, period, customAnchorIso, referenceLastIso);
  const slicedDates = d.slice(start);
  const base = Number(values[start]);
  if (!Number.isFinite(base) || base === 0) return null;
  const sliced = dmaValues.slice(start, n).map((raw) => {
    const v = finiteNumber(raw);
    if (v == null) return Number.NaN;
    return Math.round((v / base) * 10_000) / 100;
  });
  if (sliced.filter((v) => Number.isFinite(v)).length < 2) return null;
  return {
    dates: slicedDates,
    values: sliced,
  };
}
