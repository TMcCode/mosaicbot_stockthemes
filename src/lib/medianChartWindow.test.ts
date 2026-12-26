import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error Node's type-stripping test runner requires the source extension.
import { medianWindowKeys, medianWindowPerformance } from "./medianChartWindow.ts";
import type { ChartMedianSidecarV0 } from "@/types/chart_median.v0";

const sidecar: ChartMedianSidecarV0 = {
  schema_version: "chart_median.v0",
  slug: "demo",
  name: "Demo",
  entity_type: "theme",
  as_of: "2026-12-24",
  aggregation: "median_since_start",
  value_basis: "indexed_100",
  min_names: 5,
  n: 8,
  dates: ["2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"],
  windows: {
    "1W": { start: 1, n: 8, values: [100, 101.5, 99.2, 102] },
    YTD: { start: 0, n: 7, values: [100, 98, 97, 99, 103] },
    "1M": { start: 4, n: 8, values: [100] },
    BAD: { start: 3, n: 8, values: [100, 101, 102] },
  },
};

test("window line uses dates from its start index", () => {
  const perf = medianWindowPerformance(sidecar, "1W");
  assert.deepEqual(perf?.dates, ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]);
  assert.deepEqual(perf?.values, [100, 101.5, 99.2, 102]);
  assert.equal(perf?.aggregation, "median_since_start");
  assert.equal(perf?.value_basis, "indexed_100");
});

test("missing, single-point, or overflowing windows return null", () => {
  assert.equal(medianWindowPerformance(sidecar, "5Y"), null);
  assert.equal(medianWindowPerformance(sidecar, "1M"), null);
  assert.equal(medianWindowPerformance(sidecar, "BAD"), null);
  assert.equal(medianWindowPerformance(null, "1W"), null);
});

test("short flag passes through so the chart does not re-invert", () => {
  const perf = medianWindowPerformance({ ...sidecar, short_display_inverted: true }, "YTD");
  assert.equal(perf?.short_display_inverted, true);
});

test("window keys only include drawable windows", () => {
  assert.deepEqual([...medianWindowKeys(sidecar)].sort(), ["1W", "YTD"]);
  assert.equal(medianWindowKeys(null).size, 0);
});
