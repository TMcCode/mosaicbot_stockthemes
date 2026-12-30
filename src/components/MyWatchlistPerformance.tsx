"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import styles from "@/app/page.module.css";
import tableStyles from "@/components/CompareThemesTable.module.css";
import localStyles from "@/components/MyWatchlistPerformance.module.css";

import {
  MyWatchlistFilter,
  watchlistFilterThemeKey,
  watchlistFilterTickerKey,
} from "@/components/MyWatchlistFilter";
import { MyWatchlistNews } from "@/components/MyWatchlistNews";
import { WatchlistQuickAdd } from "@/components/WatchlistQuickAdd";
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
  compareData: MyWatchlistCompareData;
};

export function MyWatchlistPerformance({ compareData }: Props) {
  const watchlist = useWatchlist();
  const [sorts, setSorts] = useState<SortState[]>([{ key: "10D", dir: "desc" }]);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  /** Checked `theme:<slug>` / `ticker:<SYM>` keys for bulk remove. */
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  /** Unchecked `theme:<slug>` / `ticker:<SYM>` keys — newly saved items default to shown. */
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);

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

  const rowId = (row: TableRow) => `${row.kind}:${row.key}`;

  const visibleIds = useMemo(() => sorted.map(rowId), [sorted]);
  const selectedVisible = useMemo(
    () => visibleIds.filter((id) => selected.has(id)),
    [visibleIds, selected],
  );
  const allVisibleSelected =
    visibleIds.length > 0 && selectedVisible.length === visibleIds.length;
  const someVisibleSelected = selectedVisible.length > 0 && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  useEffect(() => {
    const live = new Set(
      [
        ...themeSlugs.map((slug) => `theme:${slug}`),
        ...tickers.map((ticker) => `ticker:${ticker}`),
      ],
    );
    setSelected((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (live.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [themeSlugs, tickers]);

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const id of visibleIds) next.delete(id);
      } else {
        for (const id of visibleIds) next.add(id);
      }
      return next;
    });
  };

  const onRemoveSelected = useCallback(async () => {
    if (!watchlist || removing || selectedVisible.length === 0) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      const result = await watchlist.removeMany(
        selectedVisible.map((id) => {
          const cut = id.indexOf(":");
          return {
            itemType: id.slice(0, cut) as TableRow["kind"],
            itemKey: id.slice(cut + 1),
          };
        }),
      );
      if (!result.ok) {
        setRemoveError(result.message || "Could not remove those items.");
        return;
      }
      setSelected(new Set());
    } finally {
      setRemoving(false);
    }
  }, [watchlist, removing, selectedVisible]);

  const savedCount = themeSlugs.length + tickers.length;

  return (
    <div className={localStyles.wrap}>
      <section className={localStyles.addCard} aria-label="Add to watchlist">
        <h2 className={localStyles.addCardTitle}>Add to watchlist</h2>
        <p className={localStyles.addCardLead}>
          Track returns and news for your saved themes and tickers. Pick home cards on{" "}
          <Link href="/account#watchlist">your account</Link>.
        </p>
        <WatchlistQuickAdd embedded />
        <p className={localStyles.addCardHint}>
          Search, paste a list, or use trending themes. You can also tap ☆ on{" "}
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

      {loadError ? (
        <p className={localStyles.emptyHint}>{loadError}</p>
      ) : savedCount === 0 ? (
        <p className={localStyles.emptyHint}>
          Nothing saved yet — search, paste a list, use trending themes, or{" "}
          <Link href="/themes">browse themes</Link>.
        </p>
      ) : rows.length === 0 ? (
        <p className={localStyles.emptyHint}>
          Nothing selected — check a theme or ticker in the filter above.
        </p>
      ) : (
        <section className={localStyles.tableSection} aria-label="Watchlist performance">
          <div className={localStyles.tableTools}>
            <p className={localStyles.sortHint}>
              Check items to remove more than one. Click a header to sort. Shift+click adds secondary
              sort.
            </p>
            {selectedVisible.length > 0 ? (
              <button
                type="button"
                className={localStyles.bulkRemoveBtn}
                disabled={removing}
                onClick={() => void onRemoveSelected()}
              >
                {removing
                  ? "Removing…"
                  : `Remove ${selectedVisible.length} selected`}
              </button>
            ) : null}
          </div>
          {removeError ? <p className={localStyles.emptyHint}>{removeError}</p> : null}
          <div className={tableStyles.scrollWrap}>
            <div
              className={`${tableStyles.table} ${localStyles.tableGrid}`}
              style={{
                gridTemplateColumns: `var(--my-name-col) repeat(${columns.length}, minmax(84px, max-content))`,
              }}
            >
              <div className={`${tableStyles.head} ${tableStyles.sticky} ${localStyles.nameHead}`}>
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  className={localStyles.rowCheck}
                  checked={allVisibleSelected}
                  disabled={removing || visibleIds.length === 0}
                  onChange={toggleSelectAllVisible}
                  aria-label="Select all visible watchlist items"
                />
                <button
                  type="button"
                  className={localStyles.nameHeadBtn}
                  onClick={(e) => onHeaderClick(NAME_SORT_KEY, e.shiftKey)}
                >
                  Theme / Ticker
                </button>
              </div>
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
                      <input
                        type="checkbox"
                        className={localStyles.rowCheck}
                        checked={selected.has(keyBase)}
                        disabled={removing}
                        onChange={() => toggleSelected(keyBase)}
                        aria-label={`Select ${row.label}`}
                      />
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
