# Performance and Efficiency Backlog

This document tracks potential efficiency improvements for `mosaicbot_stockthemes`.

Goal: keep initial load fast, keep chart interactions smooth, and keep business logic ETL-first where possible.

## Principles

- Prefer moving data shaping and aggregation to ETL (`MosaicBotMain_Local_Dev`) instead of doing logic in the website runtime.
- Avoid adding new blocking fetches on first paint.
- Keep client bundles small and defer heavy UI code (`next/dynamic`) where practical.
- Optimize for correctness first, then performance.

## Current State Snapshot

- Chart code is already lazy-loaded in a separate client chunk; theme pages use slim `.chart.v0.json` sidecars via `fetchChartSidecar` (not full detail JSON for period expand).
- `home_trending.v0.json` is already a slim metrics pack (~10KB, no embedded `chart_1y`); home resolves rows without per-theme detail fetches.
- Theme detail skips the ~1MB `compare_themes` SSR parse when `rank_10d` is on the manifest.
- Home/group/theme pages reuse SPY snapshot work server-side (memoized outside dev).
- **Ops alert:** `storage.stockthemes.ai` JSON must not be `cf-cache-status: DYNAMIC` — see `docs/CLOUDFLARE_APEX_CACHE_RULES.md` + `npm run verify:cdn`.

## GCS egress (implemented / ops)

See **`docs/GCS_EGRESS_REDUCTION.md`** and MosaicBot **`docs/stockthemes/CLOUDFLARE_CDN_SETUP.md`**.

- ETL: longer `Cache-Control` on `stockthemes-public` uploads.
- CI: `sync-build-cache.mjs` + `.cache/stockthemes-public` + GitHub Actions cache.
- Build loaders: `fetchPublicJsonText` when `STOCKTHEMES_STATIC_PAGES=1`.
- Browser: `ThemeChartLiveHydrate` uses shared cache-buster window (not `no-store` per hit).
- **You still need:** Cloudflare (or CDN) + `NEXT_PUBLIC_STOCKTHEMES_MANIFEST_URL` → CDN origin.

## High-Impact, Low-Risk Next Steps

1. Precompute theme totals in ETL
   - Add `total_market_cap_usd` to `themes/<slug>.json`.
   - Frontend reads a single field instead of reducing constituents at runtime.
   - Primary benefit: consistency and simpler UI logic (minimal latency gain).

2. Ensure home trending bundle is canonical
   - Keep `home_trending.v0.json` complete with all compare columns and stable schema.
   - Reduce fallback paths to per-theme detail fetches.
   - Benefit: fewer server fetches and less branching.

3. Centralize benchmark artifact contract
   - Keep `spy_snapshot.v0.json` guaranteed to include a full `performance` series.
   - Add ETL validation to prevent publishing metrics-only snapshots accidentally.
   - Benefit: avoids chart overlay regressions and fallback complexity.

## Medium-Term Improvements

1. Add lightweight artifact validation in CI
   - Validate `manifest.json`, `home_trending.v0.json`, `spy_snapshot.v0.json`, and sample theme/group JSON against schemas.
   - Add required-field checks for key UX fields (for example, `performance.dates`/`values` length).

2. Reduce payload surface for chart-only views
   - Option A: publish a dedicated chart payload (`themes/<slug>.chart_1y.json`).
   - Option B: add compact chart fields to a separate bundle consumed by home/group pages.
   - Benefit: smaller transfer and parse cost where full detail is not needed.

3. Route-level cache policy review
   - Align `revalidate` intervals by artifact type (manifest vs trending vs spy snapshot).
   - Define stale tolerance for each page class (home, list pages, detail pages).

4. Perceived-speed polish for progressive list pages — **done (2026-12-15)**
   - `/themes` and `/groups` show lightweight skeleton placeholders for the next progressive block.

5. Smarter prefetch heuristics for likely-next navigation
   - Prefetch only high-likelihood routes (for example, cards/rows near viewport or on hover intent), instead of broad eager prefetching.
   - Goal: improve click-to-render responsiveness without inflating background network and parse work.
   - Priority: Medium-Low (can help navigation feel, but needs guardrails to avoid overfetching).

6. Memoize row/list item renderers where rerenders are measurable
   - Apply targeted memoization to heavy repeated list rows only after profiling confirms rerender cost.
   - Goal: reduce unnecessary client work on interaction-heavy pages.
   - Priority: Low (usually smaller gains than ETL/data-contract and payload improvements).

## Longer-Term Opportunities

1. Add periodic performance budgets
   - Track bundle size, LCP, and hydration cost over time.
   - Fail CI on significant regressions beyond agreed thresholds.

2. Progressive enhancement for heavy chart interactions
   - Keep static content and tables immediately interactive.
   - Defer non-critical chart controls until idle if needed.

3. Optional server-side pre-normalized benchmark data
   - If multi-series comparisons grow, publish normalized benchmark variants in ETL.
   - Avoid repeated normalization work in client chart paths.

## Suggested Prioritization

- Phase 1 (now): ETL contract hardening for `spy_snapshot` + `total_market_cap_usd`.
- Phase 2: tighten home trending bundle reliability and fallback behavior.
- Phase 3: perceived-speed polish (progressive-list skeletons), then selective prefetch heuristics.
- Phase 4: chart payload split if page weight starts trending up.
- Phase 5: CI performance budgets and monitoring.
- Phase 6: targeted row memoization only if profiling shows meaningful rerender cost.

## What Not to Optimize Yet

- Micro-optimizing small array operations in React render paths.
- Rewriting chart implementation without performance evidence.
- Adding complexity for sub-millisecond gains.

## Verification Checklist for Each Change

- `npm run lint` passes.
- `npm run build` passes in a network-capable environment.
- Home, group, and theme detail pages still render benchmark overlays correctly.
- No extra blocking client fetches on first paint.
- No schema drift between ETL output and frontend types.

