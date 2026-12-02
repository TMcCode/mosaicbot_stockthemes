import assert from "node:assert/strict";
import test from "node:test";

import type { TopMoverTickerItem } from "@/lib/buildTopMoversTicker";
import { buildCloseMoversBoard } from "./buildCloseMoversBoard.ts";
import type { HomeCloseMoverBlurbsV0 } from "@/types/home_close_mover_blurbs.v0";

const items: TopMoverTickerItem[] = [
  { slug: "alpha", name: "Alpha", returnPct: 5, tier: "top", rank: 1 },
  { slug: "beta", name: "Beta", returnPct: 4, tier: "top", rank: 2 },
  { slug: "zeta", name: "Zeta", returnPct: -4, tier: "bottom", rank: 1 },
  { slug: "omega", name: "Omega", returnPct: -5, tier: "bottom", rank: 2 },
];

test("attaches ThemeNewsMovers blurbs by slug (and name fallback)", () => {
  const blurbs: HomeCloseMoverBlurbsV0 = {
    schema_version: 0,
    as_of: "2026-03-02T21:30:00Z",
    items: [
      {
        rank: 1,
        tier: "top",
        theme: "Alpha",
        slug: "alpha",
        blurb: "Chip names bid on export rumor.",
      },
      {
        rank: 1,
        tier: "bottom",
        theme: "Zeta",
        slug: null,
        blurb: "Basket soft on funding scare.",
      },
    ],
  };
  const board = buildCloseMoversBoard(items, blurbs, { n: 15 });
  assert.ok(board);
  assert.equal(board!.top.length, 2);
  assert.equal(board!.bottom.length, 2);
  assert.equal(board!.top[0].blurb, "Chip names bid on export rumor.");
  assert.equal(board!.top[1].blurb, null);
  assert.equal(board!.bottom[0].blurb, "Basket soft on funding scare.");
  assert.equal(board!.bottom[1].blurb, null);
});

test("empty blurbs still build the board", () => {
  const board = buildCloseMoversBoard(items, null, { n: 2 });
  assert.ok(board);
  assert.equal(board!.top.every((r) => r.blurb === null), true);
});
