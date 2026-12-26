import type { ChartMedianSidecarV0 } from "@/types/chart_median.v0";
import type { ChartPerformanceV0 } from "@/types/chart.v0";

/** The window's line as an indexed-100 performance series, or null when the window is absent. */
export function medianWindowPerformance(
  sidecar: ChartMedianSidecarV0 | null | undefined,
  windowKey: string,
): ChartPerformanceV0 | null {
  const w = sidecar?.windows?.[windowKey];
  if (!sidecar || !w || !Array.isArray(w.values) || w.values.length < 2) return null;
  const start = Number(w.start);
  if (!Number.isInteger(start) || start < 0) return null;
  const dates = sidecar.dates.slice(start, start + w.values.length);
  if (dates.length !== w.values.length) return null;
  return {
    aggregation: "median_since_start",
    value_basis: "indexed_100",
    short_display_inverted: sidecar.short_display_inverted,
    dates,
    values: w.values,
  };
}

export function medianWindowKeys(sidecar: ChartMedianSidecarV0 | null | undefined): Set<string> {
  const out = new Set<string>();
  for (const key of Object.keys(sidecar?.windows ?? {})) {
    if (medianWindowPerformance(sidecar, key)) out.add(key);
  }
  return out;
}
