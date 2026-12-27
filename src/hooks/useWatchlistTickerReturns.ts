"use client";

import { useEffect, useRef, useState } from "react";

import { parseStockPriceReturnsSidecar } from "@/lib/liveStockPriceReturnsStore";
import { stockTierBBrowserPath } from "@/lib/stockTierB";
import {
  priceReturnsBrowserCacheBusterQuery,
  stockthemesBrowserFetchCache,
} from "@/lib/stockthemesCache";
import { STOCK_PRICE_RETURNS_SIDECAR_SUFFIX } from "@/types/stock.price_returns.v0";
import type { ThemeCompareReturnsV0 } from "@/types/theme.detail.v0";

export type WatchlistTickerReturns = {
  name?: string;
  compareReturns: ThemeCompareReturnsV0 | null;
  asOf?: string;
};

export type WatchlistTickerReturnsEntry =
  | { status: "ok"; data: WatchlistTickerReturns }
  | { status: "error" };

async function fetchTickerReturns(ticker: string, query: string): Promise<WatchlistTickerReturns> {
  const url = `${stockTierBBrowserPath(ticker, STOCK_PRICE_RETURNS_SIDECAR_SUFFIX)}?${query}`;
  const res = await fetch(url, { credentials: "omit", cache: stockthemesBrowserFetchCache() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const sidecar = parseStockPriceReturnsSidecar(await res.json());
  return {
    name: sidecar.name,
    compareReturns: sidecar.compare_returns ?? sidecar.price_returns ?? null,
    asOf: sidecar.ticker_performance_as_of || sidecar.as_of,
  };
}

/**
 * Per-ticker Tier B price_returns for ticker rows in the `/my` table. Each ticker is
 * fetched once per mount; newly starred tickers fetch on demand.
 */
export function useWatchlistTickerReturns(
  tickers: readonly string[],
  enabled: boolean,
): { entries: ReadonlyMap<string, WatchlistTickerReturnsEntry>; loading: boolean } {
  const [entries, setEntries] = useState<ReadonlyMap<string, WatchlistTickerReturnsEntry>>(
    () => new Map(),
  );
  const requested = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled) return;
    const missing = tickers.filter((t) => !requested.current.has(t));
    if (!missing.length) return;
    for (const t of missing) requested.current.add(t);
    const query = priceReturnsBrowserCacheBusterQuery();
    void Promise.all(
      missing.map(async (ticker): Promise<[string, WatchlistTickerReturnsEntry]> => {
        try {
          return [ticker, { status: "ok", data: await fetchTickerReturns(ticker, query) }];
        } catch {
          return [ticker, { status: "error" }];
        }
      }),
    ).then((results) => {
      setEntries((prev) => {
        const next = new Map(prev);
        for (const [ticker, entry] of results) next.set(ticker, entry);
        return next;
      });
    });
  }, [enabled, tickers]);

  const loading = enabled && tickers.some((t) => !entries.has(t));
  return { entries, loading };
}
