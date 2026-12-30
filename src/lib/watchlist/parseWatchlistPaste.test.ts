import assert from "node:assert/strict";
import test from "node:test";

import {
  formatWatchlistBulkResult,
  planTrendingThemeAdds,
  planWatchlistPaste,
  splitWatchlistPaste,
} from "./parseWatchlistPaste.ts";
import type { SearchIndexV0 } from "../../types/search_index.v0.ts";

const index: SearchIndexV0 = {
  schema_version: 0,
  as_of: "2026-12-30T00:00:00Z",
  tickers: [
    { ticker: "AAPL", name: "Apple Inc.", theme_slugs: [] },
    { ticker: "MSFT", name: "Microsoft Corporation", theme_slugs: [] },
    { ticker: "BRK.B", name: "Berkshire Hathaway", theme_slugs: [], aliases: ["BRK-B"] },
  ],
  themes: [
    {
      slug: "memory-26-nand-flash",
      name: "Memory '26: NAND / Flash",
    },
    {
      slug: "ai-25-semiconductors",
      name: "AI '25: Semiconductors",
    },
  ],
  groups: [],
};

test("splitWatchlistPaste keeps theme names and splits ticker lists", () => {
  assert.deepEqual(splitWatchlistPaste("AAPL, MSFT\nNVDA"), ["AAPL", "MSFT", "NVDA"]);
  assert.deepEqual(splitWatchlistPaste("AAPL MSFT NVDA"), ["AAPL", "MSFT", "NVDA"]);
  assert.deepEqual(splitWatchlistPaste("$AAPL $MSFT"), ["AAPL", "MSFT"]);
  assert.deepEqual(splitWatchlistPaste("Memory: NAND / Flash\nAI: Semiconductors"), [
    "Memory: NAND / Flash",
    "AI: Semiconductors",
  ]);
});

test("planWatchlistPaste matches tickers and display theme names", () => {
  const plan = planWatchlistPaste({
    raw: "AAPL\nMemory: NAND / Flash\nNOPE\nMSFT",
    index,
    savedThemes: new Set(["memory-26-nand-flash"]),
    savedTickers: new Set(),
    themeLimit: 20,
    tickerLimit: 20,
  });
  assert.deepEqual(
    plan.add.map((row) => `${row.itemType}:${row.itemKey}`),
    ["ticker:AAPL", "ticker:MSFT"],
  );
  assert.equal(plan.already[0]?.itemKey, "memory-26-nand-flash");
  assert.deepEqual(plan.unknown, ["NOPE"]);
});

test("planWatchlistPaste respects remaining room", () => {
  const plan = planWatchlistPaste({
    raw: "AAPL, MSFT",
    index,
    savedThemes: new Set(),
    savedTickers: new Set(["AAPL"]),
    themeLimit: 20,
    tickerLimit: 2,
  });
  assert.deepEqual(
    plan.add.map((row) => row.itemKey),
    ["MSFT"],
  );
  assert.equal(plan.already[0]?.itemKey, "AAPL");
});

test("planTrendingThemeAdds skips saved themes and stops at the cap", () => {
  const plan = planTrendingThemeAdds({
    trendingSlugs: ["ai-25-semiconductors", "memory-26-nand-flash", "extra-theme"],
    savedThemes: new Set(["memory-26-nand-flash", "kept-theme"]),
    themeLimit: 3,
  });
  assert.deepEqual(plan.add, ["ai-25-semiconductors"]);
  assert.deepEqual(plan.already, ["memory-26-nand-flash"]);
  assert.deepEqual(plan.overLimit, ["extra-theme"]);
});

test("formatWatchlistBulkResult summarizes mixed outcomes", () => {
  assert.equal(
    formatWatchlistBulkResult({
      added: 3,
      already: 1,
      unknown: ["ZZZZ"],
      overLimit: 2,
    }),
    "Added 3 · 1 already saved · 2 skipped at the limit · unknown: ZZZZ",
  );
});
