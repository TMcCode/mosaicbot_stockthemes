import { describe, expect, it } from "vitest";

import type { TopMoverTickerItem } from "@/lib/buildTopMoversTicker";
import { buildCloseMoversBoard } from "./buildCloseMoversBoard";
import type { HomeCloseMoverBlurbsV0 } from "@/types/home_close_mover_blurbs.v0";

const items: TopMoverTickerItem[] = [
  { slug: "alpha", name: "Alpha", returnPct: 5, tier: "top", rank: 1 },
  { slug: "beta", name: "Beta", returnPct: 4, tier: "top", rank: 2 },
  { slug: "gamma", name: "Gamma", returnPct: 3.5, tier: "top", rank: 3 },
  { slug: "zeta", name: "Zeta", returnPct: -4, tier: "bottom", rank: 1 },
  { slug: "omega", name: "Omega", returnPct: -5, tier: "bottom", rank: 2 },
];

describe("buildCloseMoversBoard", () => {
  it("when blurbs are published, freezes to the blurb pack", () => {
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
    expect(board).not.toBeNull();
    expect(board!.top).toHaveLength(2);
    expect(board!.bottom).toHaveLength(1);
    expect(board!.top.every((r) => Boolean(r.blurb?.trim()))).toBe(true);
    expect(board!.bottom[0]!.blurb).toBe("Basket soft on funding scare.");
    expect(board!.top[0]!.returnPct).toBe(5);
  });

  it("ignores blurbs from the other horizon", () => {
    const blurbs: HomeCloseMoverBlurbsV0 = {
      schema_version: 0,
      as_of: "2026-03-02T21:30:00Z",
      horizon: "10D",
      items: [
        {
          rank: 1,
          tier: "top",
          theme: "Alpha",
          slug: "alpha",
          return_pct: 12,
          blurb: "Ten-day leader.",
        },
      ],
    };
    const board = buildCloseMoversBoard(items, blurbs, { n: 2, horizon: "1D" });
    expect(board).not.toBeNull();
    expect(board!.top.every((r) => r.blurb === null)).toBe(true);
    expect(board!.top[0]!.slug).toBe("alpha");
  });

  it("builds from live movers when blurbs are empty", () => {
    const board = buildCloseMoversBoard(items, null, { n: 2 });
    expect(board).not.toBeNull();
    expect(board!.top).toHaveLength(2);
    expect(board!.top.every((r) => r.blurb === null)).toBe(true);
  });

  it("resolves missing pack slug from live name or heuristic; no fake 0%", () => {
    const blurbs: HomeCloseMoverBlurbsV0 = {
      schema_version: 0,
      as_of: "2026-03-02T21:30:00Z",
      items: [
        {
          rank: 1,
          tier: "bottom",
          theme: "Zeta",
          slug: null,
          return_pct: null,
          blurb: "Soft on funding scare.",
        },
        {
          rank: 2,
          tier: "bottom",
          theme: "Cannabis '24: Cannabinoid Pharmaceuticals & Therapeutics",
          slug: null,
          return_pct: null,
          blurb: "Thinly traded names sold off.",
        },
      ],
    };
    const board = buildCloseMoversBoard(items, blurbs, { n: 15 });
    expect(board).not.toBeNull();
    expect(board!.bottom[0]!.slug).toBe("zeta");
    expect(board!.bottom[0]!.returnPct).toBe(-4);
    expect(board!.bottom[1]!.slug).toBe(
      "cannabis-24-cannabinoid-pharmaceuticals-therapeutics",
    );
    expect(board!.bottom[1]!.returnPct).toBeNull();
  });
});
