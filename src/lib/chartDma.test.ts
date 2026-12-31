import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error Node's type-stripping test runner requires the source extension.
import {
  parseChartDmaSidecar,
  patchDmaSidecarWithLiveTicker,
  sliceAndRebaseDmaPerformance,
} from "./chartDma.ts";

test("parseChartDmaSidecar accepts aligned arrays", () => {
  const parsed = parseChartDmaSidecar(
    JSON.stringify({
      schema_version: "chart_dma.v0",
      slug: "NVDA",
      as_of: "2026-12-31T00:00:00Z",
      dates: ["2026-01-02", "2026-01-05"],
      sma50: [null, 101.2],
      sma200: [null, null],
    }),
  );
  assert.equal(parsed?.slug, "NVDA");
  assert.equal(parsed?.sma50[1], 101.2);
});

test("live tail append recomputes only the last SMA point", () => {
  const dates = ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08"];
  const dma = {
    schema_version: "chart_dma.v0" as const,
    slug: "NVDA",
    as_of: "t",
    dates,
    sma50: [null, null, 10, 11],
    sma200: [null, null, null, null],
  };
  const live = {
    dates: [...dates, "2026-01-09"],
    values: [10, 11, 12, 13, 20],
  };
  const published = { dates, values: [10, 11, 12, 13] };
  const patched = patchDmaSidecarWithLiveTicker(dma, live, published);
  assert.deepEqual(patched?.dates, live.dates);
  assert.equal(patched?.sma50[3], 11);
  // Last session window is short here, so 50DMA stays null until 50 sessions exist.
  assert.equal(patched?.sma50[4], null);
});

test("unchanged ticker tip keeps the overnight SMA", () => {
  const dates = ["2026-01-08", "2026-01-09"];
  const dma = {
    schema_version: "chart_dma.v0" as const,
    slug: "NVDA",
    as_of: "t",
    dates,
    sma50: [100, 101],
    sma200: [90, 91],
  };
  const published = { dates, values: [110, 120] };
  const patched = patchDmaSidecarWithLiveTicker(dma, published, published);
  assert.equal(patched?.sma50[1], 101);
  assert.equal(patched?.sma200[1], 91);
});

test("live last 50DMA averages the last 50 weekday closes", () => {
  const dates: string[] = [];
  const values: number[] = [];
  const cursor = new Date("2026-01-05T12:00:00.000Z");
  while (dates.length < 50) {
    const iso = cursor.toISOString().slice(0, 10);
    const wd = cursor.getUTCDay();
    if (wd >= 1 && wd <= 5) {
      dates.push(iso);
      values.push(dates.length === 50 ? 150 : 100);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const dma = {
    schema_version: "chart_dma.v0" as const,
    slug: "NVDA",
    as_of: "t",
    dates: dates.slice(0, 49),
    sma50: Array.from({ length: 49 }, () => null),
    sma200: Array.from({ length: 49 }, () => null),
  };
  const published = { dates: dates.slice(0, 49), values: values.slice(0, 49) };
  const live = { dates, values };
  const patched = patchDmaSidecarWithLiveTicker(dma, live, published);
  assert.equal(patched?.sma50[49], 101);
});

test("DMA rebase uses the ticker window-start value, not the SMA start", () => {
  const ticker = {
    dates: ["2025-12-31", "2026-06-30", "2026-12-30"],
    values: [100, 120, 150],
  };
  const sliced = sliceAndRebaseDmaPerformance(ticker, [90, 110, 140], "1Y", undefined, "2026-12-30");
  assert.ok(sliced);
  assert.equal(sliced?.values[0], 90);
  assert.equal(sliced?.values[2], 140);
});
