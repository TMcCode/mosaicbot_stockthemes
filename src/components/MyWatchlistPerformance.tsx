"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import styles from "@/app/page.module.css";
import tableStyles from "@/components/CompareThemesTable.module.css";
import localStyles from "@/components/MyWatchlistPerformance.module.css";

import {
  MyWatchlistFilter,
  watchlistFilterThemeKey,
  watchlistFilterTickerKey,
} from "@/components/MyWatchlistFilter";
import { MyWatchlistNews } from "@/components/MyWatchlistNews";
import { WatchlistThemeAddCombobox } from "@/components/WatchlistThemeAddCombobox";
import { WatchlistLimitInterestNote } from "@/components/WatchlistLimitInterestNote";
import { useWatchlist } from "@/components/WatchlistProvider";
import { useWatchlistTickerReturns } from "@/hooks/useWatchlistTickerReturns";
import { buildSelectedDateLookup, customDateHelpText } from "@/lib/customDateColumnHelp";
import { themeDisplayLabel } from "@/lib/rotationThemeLabel";
import type { MyWatchlistCompareData } from "@/lib/prepareMyWatchlistCompareData";
import { formatSiteDataPublished } from "@/lib/formatSiteDataPublished";
import { normalizeWatchlistKey } from "@/lib/watchlist/api";
import {
  WATCHLIST_THEME_LIMIT,
  WATCHLIST_TICKER_LIMIT,
  watchlistCountLabel,
  watchlistTickerCountLabel,
} from "@/lib/watchlist/limitsCopy";
import { trendingColumnHeader, valueForTrendingColumn } from "@/lib/trendingCompareMetrics";
import { trendingReturnHeatStyle } from "@/lib/trendingPerfHeat";
import type { ThemeCompareReturnsV0 } from "@/types/theme.detail.v0";

type SortState = { key: string; dir: "asc" | "desc" };

const NAME_SORT_KEY = "Name";

type TableRow = {
  kind: "theme" | "ticker";
  /** Normalized watchlist key (theme slug lowercase, ticker uppercase). */
  key: string;
  label: string;
  href: string;
  meta?: string;
  compareReturns: ThemeCompareReturnsV0 | null;
  /** Theme name for name-keyed metric fallbacks; omitted for tickers. */
  metricName?: string;
};

function fmtPct(v?: number): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(2)}%`;
}

const rowValue = (col: string, row: TableRow) =>
  valueForTrendingColumn(col, row.compareReturns ?? undefined, {}, row.metricName);

type Props = {
  email: string;
  compareData: MyWatchlistCompareData;
};

export function MyWatchlistPerformance({ email, compareData }: Props) {
  const watchlist = useWatchlist();
  const [sorts, setSorts] = useState<SortState[]>([{ key: "10D", dir: "desc" }]);
  const [removing, setRemoving] = useState<string | null>(null);
  /** Unchecked `theme:<slug>` / `ticker:<SYM>` keys — newly saved items default to shown. */
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());

  const compareAsOf = compareData.available ? compareData.asOf : null;
  const columns = compareData.available ? compareData.columns : [];
  const loadError = compareData.available ? null : compareData.message;
  const selectedDateByKey = useMemo(
    () =>
      buildSelectedDateLookup(
        compareData.available ? compareData.selectedDates : undefined,
      ),
    [compareData],
  );

  const themeRowBySlug = useMemo(
    () =>
      new Map(
        (compareData.available ? compareData.rows : []).map((r) => [
          normalizeWatchlistKey("theme", r.slug),
          r,
        ]),
      ),
    [compareData],
  );

  const ready = Boolean(watchlist?.ready);
  const themeOrder = watchlist?.themeOrder;
  const themeSlugs = useMemo(
    () => (ready && themeOrder ? themeOrder.filter((s) => themeRowBySlug.has(s)) : []),
    [ready, themeOrder, themeRowBySlug],
  );
  const tickerKeys = watchlist?.tickerKeys;
  const tickers = useMemo(
    () => (ready && tickerKeys ? Array.from(tickerKeys) : []),
    [ready, tickerKeys],
  );
  const { entries: tickerEntries, loading: tickersLoading } = useWatchlistTickerReturns(
    tickers,
    ready,
  );

  const themeName = useCallback(
    (slug: string) => themeDisplayLabel(themeRowBySlug.get(slug)?.name || slug),
    [themeRowBySlug],
  );

  const rows = useMemo<TableRow[]>(() => {
    const out: TableRow[] = [];
    for (const slug of themeSlugs) {
      if (excluded.has(watchlistFilterThemeKey(slug))) continue;
      const r = themeRowBySlug.get(slug);
      if (!r) continue;
      out.push({
        kind: "theme",
        key: slug,
        label: themeDisplayLabel(r.name),
        href: `/themes/${r.slug}`,
        meta: r.groupName ?? undefined,
        compareReturns: r.compareReturns ?? null,
        metricName: r.name,
      });
    }
    for (const ticker of tickers) {
      if (excluded.has(watchlistFilterTickerKey(ticker))) continue;
      const entry = tickerEntries.get(ticker);
      out.push({
        kind: "ticker",
        key: ticker,
        label: ticker,
        href: `/stocks/${encodeURIComponent(ticker)}`,
        meta:
          entry?.status === "ok"
            ? entry.data.name
            : entry?.status === "error"
              ? "Returns unavailable"
              : undefined,
        compareReturns: entry?.status === "ok" ? entry.data.compareReturns : null,
      });
    }
    return out;
  }, [themeSlugs, tickers, excluded, themeRowBySlug, tickerEntries]);

  const tickerAsOf = useMemo(() => {
    let latest: string | undefined;
    for (const entry of tickerEntries.values()) {
      if (entry.status !== "ok" || !entry.data.asOf) continue;
      if (!latest || entry.data.asOf > latest) latest = entry.data.asOf;
    }
    return latest;
  }, [tickerEntries]);

  const sorted = useMemo(() => {
    const out = [...rows];
    out.sort((a, b) => {
      for (const s of sorts) {
        if (s.key === NAME_SORT_KEY) {
          const cmp = a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
          if (cmp !== 0) return s.dir === "asc" ? cmp : -cmp;
          continue;
        }
        const va = rowValue(s.key, a);
        const vb = rowValue(s.key, b);
        const aOk = va != null && Number.isFinite(va);
        const bOk = vb != null && Number.isFinite(vb);
        if (aOk && bOk && va !== vb) return s.dir === "asc" ? va - vb : vb - va;
        if (aOk !== bOk) return aOk ? -1 : 1;
      }
      return a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
    });
    return out;
  }, [rows, sorts]);

  const onHeaderClick = (key: string, shiftKey: boolean) => {
    setSorts((prev) => {
      const idx = prev.findIndex((s) => s.key === key);
      const nextDir = idx >= 0 && prev[idx].dir === "desc" ? "asc" : "desc";
      if (!shiftKey) return [{ key, dir: nextDir }];
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { key, dir: nextDir };
        return copy;
      }
      return [...prev, { key, dir: nextDir }];
    });
  };

  const onRemove = useCallback(
    async (row: TableRow) => {
      const id = `${row.kind}:${row.key}`;
      if (!watchlist || removing) return;
      setRemoving(id);
      try {
        await watchlist.toggle(row.kind, row.key);
      } finally {
        setRemoving(null);
      }
    },
    [watchlist, removing],
  );

  const savedCount = themeSlugs.length + tickers.length;
  const atLimit =
    ready &&
    watchlist &&
    (watchlist.themeCount >= WATCHLIST_THEME_LIMIT ||
      watchlist.tickerCount >= WATCHLIST_TICKER_LIMIT);

  return (
    <div className={localStyles.wrap}>
      <p className={localStyles.accountLine}>Signed in as {email}</p>

      <section className={localStyles.addCard} aria-label="Add to watchlist">
        <h2 className={localStyles.addCardTitle}>Add to watchlist</h2>
        <WatchlistThemeAddCombobox embedded />
        <p className={localStyles.addCardHint}>
          Search a theme, ticker, or company to add it — or tap ☆ on{" "}
          <Link href="/themes">theme pages</Link> and in site search.
        </p>
      </section>

      <div className={localStyles.toolbar}>
        {ready && savedCount > 0 ? (
          <MyWatchlistFilter
            themeSlugs={themeSlugs}
            tickers={tickers}
            excluded={excluded}
            themeName={themeName}
            onChange={setExcluded}
          />
        ) : (
          <span />
        )}
        <p className={localStyles.limits}>
          {ready && watchlist
            ? `${watchlistCountLabel(watchlist.themeCount)} · ${watchlistTickerCountLabel(watchlist.tickerCount)}`
            : `Up to ${WATCHLIST_THEME_LIMIT} themes and ${WATCHLIST_TICKER_LIMIT} tickers`}
        </p>
      </div>
      {atLimit ? <WatchlistLimitInterestNote className={localStyles.limitInterest} /> : null}

      {loadError ? (
        <p className={localStyles.emptyHint}>{loadError}</p>
      ) : savedCount === 0 ? (
        <p className={localStyles.emptyHint}>
          Nothing saved yet — search a theme, ticker, or company above, or{" "}
          <Link href="/themes">browse themes</Link>.
        </p>
      ) : rows.length === 0 ? (
        <p className={localStyles.emptyHint}>
          Nothing selected — check a theme or ticker in the filter above.
        </p>
      ) : (
        <section className={localStyles.tableSection} aria-label="Watchlist performance">
          <p className={localStyles.sortHint}>
            Click a header to sort. Shift+click adds secondary sort.
          </p>
          <div className={tableStyles.scrollWrap}>
            <div
              className={tableStyles.table}
              style={{
                gridTemplateColumns: `minmax(280px, max-content) repeat(${columns.length}, minmax(84px, max-content))`,
              }}
            >
              <button
                type="button"
                className={`${tableStyles.head} ${tableStyles.sticky}`}
                onClick={(e) => onHeaderClick(NAME_SORT_KEY, e.shiftKey)}
              >
                Theme / Ticker
              </button>
              {columns.map((col) => {
                const help = customDateHelpText(col, selectedDateByKey);
                return (
                  <button
                    key={`h-${col}`}
                    type="button"
                    className={tableStyles.head}
                    onClick={(e) => onHeaderClick(col, e.shiftKey)}
                    title={help || trendingColumnHeader(col)}
                  >
                    {trendingColumnHeader(col)}
                    {help ? (
                      <span
                        className={styles.metricInfoAsterisk}
                        title={help}
                        aria-label={`${trendingColumnHeader(col)} explanation`}
                      >
                        *
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {sorted.flatMap((row) => {
                const keyBase = `${row.kind}:${row.key}`;
                const nameCell = (
                  <div
                    key={`${keyBase}-name`}
                    className={`${tableStyles.themeCell} ${tableStyles.sticky}`}
                  >
                    <div className={localStyles.themeRowInner}>
                      <button
                        type="button"
                        className={localStyles.removeBtn}
                        disabled={removing === keyBase}
                        onClick={() => void onRemove(row)}
                      >
                        Remove
                      </button>
                      <Link href={row.href} className={tableStyles.themeName}>
                        {row.label}
                      </Link>
                    </div>
                    <div className={tableStyles.meta}>
                      <span className={localStyles.kindTag}>
                        {row.kind === "theme" ? "Theme" : "Ticker"}
                      </span>
                      {row.meta ? ` · ${row.meta}` : ""}
                    </div>
                  </div>
                );
                const valueCells = columns.map((col) => {
                  const v = rowValue(col, row);
                  const heat =
                    v != null && Number.isFinite(v) ? trendingReturnHeatStyle(v) : undefined;
                  return (
                    <div key={`${keyBase}-${col}`} className={tableStyles.value} style={heat}>
                      {fmtPct(v)}
                    </div>
                  );
                });
                return [nameCell, ...valueCells];
              })}
            </div>
          </div>
          {tickersLoading ? (
            <p className={localStyles.asOfLine}>Loading ticker returns…</p>
          ) : compareAsOf || tickerAsOf ? (
            <p className={localStyles.asOfLine}>
              Returns as of {formatSiteDataPublished(compareAsOf || tickerAsOf || "")}
              {compareAsOf ? " (same publish as footer)" : ""}.
            </p>
          ) : null}
        </section>
      )}

      <MyWatchlistNews excluded={excluded} />

      <footer className={localStyles.siteFooter}>
        <nav className={localStyles.footerNav} aria-label="Watchlist page links">
          <Link href="/themes">Browse themes</Link>
          {" · "}
          <Link href="/compare">Theme returns table</Link>
          {" · "}
          <Link href="/">Home</Link>
        </nav>
      </footer>
    </div>
  );
}
