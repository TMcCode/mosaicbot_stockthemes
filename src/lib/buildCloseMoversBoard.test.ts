import assert from "node:assert/strict";
import test from "node:test";

import type { TopMoverTickerItem } from "@/lib/buildTopMoversTicker";
import { buildCloseMoversBoard } from "./buildCloseMoversBoard.ts";
import type { HomeCloseMoverBlurbsV0 } from "@/types/home_close_mover_blurbs.v0";

const items: TopMoverTickerItem[] = [
  { slug: "alpha", name: "Alpha", returnPct: 5, tier: "top", rank: 1 },
  { slug: "beta", name: "Beta", returnPct: 4, tier: "top", rank: 2 },
  { slug: "gamma", name: "Gamma", returnPct: 3.5, tier: "top", rank: 3 },
  { slug: "zeta", name: "Zeta", returnPct: -4, tier: "bottom", rank: 1 },
  { slug: "omega", name: "Omega", returnPct: -5, tier: "bottom", rank: 2 },
];

test("when blurbs are published, board freezes to the blurb pack (all rows have blurbs)", () => {
  const blurbs: HomeCloseMoverBlurbsV0 = {
    schema_version: 0,
    as_of: "2026-03-02T21:30:00Z",
    items: [
      {
        rank: 1,
        tier: "top",
        theme: "Alpha",
        slug: "alpha",
        return_pct: 5.2,
        blurb: "Chip names bid on export rumor.",
      },
      {
        rank: 2,
        tier: "top",
        theme: "Beta",
        slug: "beta",
        return_pct: 4.1,
        blurb: "Peers followed the leader.",
      },
      {
        rank: 1,
        tier: "bottom",
        theme: "Zeta",
        slug: "zeta",
        return_pct: -4.2,
        blurb: "Basket soft on funding scare.",
      },
    ],
  };
  const board = buildCloseMoversBoard(items, blurbs, { n: 15 });
  assert.ok(board);
  // Pack wins over live reshuffle (live also has gamma — not on sheet).
  assert.equal(board!.top.length, 2);
  assert.equal(board!.bottom.length, 1);
  assert.equal(board!.top.every((r) => Boolean(r.blurb?.trim())), true);
  assert.equal(board!.bottom[0].blurb, "Basket soft on funding scare.");
  // Live return overlay when slug still on the tape.
  assert.equal(board!.top[0].returnPct, 5);
});

test("empty blurbs still build the board from live movers", () => {
  const board = buildCloseMoversBoard(items, null, { n: 2 });
  assert.ok(board);
  assert.equal(board!.top.length, 2);
  assert.equal(board!.top.every((r) => r.blurb === null), true);
});
