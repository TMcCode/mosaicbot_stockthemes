import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error Node's type-stripping test runner requires the source extension.
import {
  hasIndexedPerformanceFromAnchor,
  periodAnchorIso,
  sliceAndRebaseIndexedPerformance,
} from "./sliceIndexedChart.ts";

test("5Y sidecar that starts one session after the calendar anchor is sliceable", () => {
  // Last session 2026-07-24 → 5Y calendar anchor 2021-07-24; published series often
  // begins on the next trading day (2021-07-25). That must count as enough history
  // (same gate as performanceNeedsExtendedHistory / period-button enablement).
  const perf = {
    dates: ["2021-07-25", "2021-07-26", "2026-07-24"],
    values: [100, 101, 150],
  };
  const anchor = periodAnchorIso("2026-07-24", "5Y");
  assert.equal(anchor, "2021-07-24");
  assert.equal(hasIndexedPerformanceFromAnchor(perf, anchor), true);
});

test("embedded ~1Y series is not enough for 2Y/5Y", () => {
  const perf = {
    dates: ["2025-07-23", "2025-07-24", "2026-07-24"],
    values: [100, 101, 110],
  };
  assert.equal(hasIndexedPerformanceFromAnchor(perf, periodAnchorIso("2026-07-24", "2Y")), false);
  assert.equal(hasIndexedPerformanceFromAnchor(perf, periodAnchorIso("2026-07-24", "5Y")), false);
  assert.equal(hasIndexedPerformanceFromAnchor(perf, periodAnchorIso("2026-07-24", "1Y")), true);
});

test("weekend event window starts at the prior close, like the Compare table", () => {
  const perf = {
    dates: ["2026-02-26", "2026-02-27", "2026-03-02", "2026-03-03"],
    values: [100, 110, 121, 132],
  };
  // Saturday event → Friday close is the base, so Monday's reaction counts.
  const sat = sliceAndRebaseIndexedPerformance(perf, "IranWar", "2026-02-28");
  assert.deepEqual(sat?.dates, ["2026-02-27", "2026-03-02", "2026-03-03"]);
  assert.equal(sat?.values.at(-1), 120);
  // Trading-day event → that day's close is the base (unchanged).
  const thu = sliceAndRebaseIndexedPerformance(perf, "Event", "2026-02-27");
  assert.deepEqual(thu?.dates, ["2026-02-27", "2026-03-02", "2026-03-03"]);
  // Standard periods keep the first session on/after the calendar anchor.
  const w1 = sliceAndRebaseIndexedPerformance(perf, "1W", undefined, "2026-03-07");
  assert.deepEqual(w1?.dates, ["2026-03-02", "2026-03-03"]);
});
