import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error Node's type-stripping test runner requires the source extension.
import { matchWatchlistNews } from "./watchlistNewsMatch.ts";

const items = [
  { i: "a", d: "2026-12-27", w: "2026-W52", th: ["memory-26-nand-flash"], tk: ["MU"] },
  { i: "b", d: "2026-12-26", w: "2026-W52", th: ["energy-bottleneck-26-us-refiners"] },
  { i: "c", d: "2026-12-26", w: "2026-W52", tk: ["NVDA", "AMD"] },
  { i: "d", d: "2026-12-20", w: "2026-W51", th: ["other-theme"], tk: ["AAPL"] },
];

const ids = (got: { item: { i: string } }[]) => got.map((m) => m.item.i);

test("matches selected themes or tickers, keeping index order", () => {
  const got = matchWatchlistNews(items, ["memory-26-nand-flash", "energy-bottleneck-26-us-refiners"], [
    "NVDA",
    "MU",
  ]);
  assert.deepEqual(ids(got), ["a", "b", "c"]);
  assert.deepEqual(got[0].themes, ["memory-26-nand-flash"]);
  assert.deepEqual(got[0].tickers, ["MU"]);
  assert.deepEqual(got[2].tickers, ["NVDA"]);
});

test("nothing selected matches nothing", () => {
  assert.deepEqual(matchWatchlistNews(items, [], []), []);
});

test("themes only ignores ticker tags", () => {
  assert.deepEqual(ids(matchWatchlistNews(items, ["memory-26-nand-flash"], [])), ["a"]);
});

test("tickers only ignores theme tags", () => {
  const got = matchWatchlistNews(items, [], ["NVDA"]);
  assert.deepEqual(ids(got), ["c"]);
  assert.deepEqual(got[0].themes, []);
});
