"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { useWatchlist } from "@/components/WatchlistProvider";
import { normalizeWatchlistKey } from "@/lib/watchlist/api";
import { splitWatchlistPaste } from "@/lib/watchlist/parseWatchlistPaste";
import { WATCHLIST_TICKERS_UI_ENABLED } from "@/lib/watchlist/features";
import {
  WATCHLIST_THEME_LIMIT,
  WATCHLIST_TICKER_LIMIT,
  watchlistFullHintBody,
  watchlistFullPlaceholder,
} from "@/lib/watchlist/limitsCopy";
import { themeDisplayLabel } from "@/lib/rotationThemeLabel";
import { collectSiteSearchHits, themesFromSiteSearchHits } from "@/lib/siteSearchHits";
import { useSiteSearchEngine } from "@/lib/useSiteSearchEngine";
import type { SearchIndexThemeRowV0, SearchIndexTickerRowV0 } from "@/types/search_index.v0";

import styles from "./WatchlistThemeAddCombobox.module.css";

const THEME_LIMIT_SHOWN = 10;
const TICKER_LIMIT_SHOWN = 5;

type Candidate =
  | { kind: "theme"; key: string; row: SearchIndexThemeRowV0 }
  | { kind: "ticker"; key: string; row: SearchIndexTickerRowV0 };

type Props = {
  /** Inside /my add card — no extra label or footer line. */
  embedded?: boolean;
  /** Multi-item paste (comma / newline / ticker list) is handled by the parent. */
  onBulkPaste?: (raw: string) => void;
};

/** Search box that adds themes or tickers (search-index hits) to the watchlist. */
export function WatchlistThemeAddCombobox({ embedded = false, onBulkPaste }: Props) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const watchlist = useWatchlist();
  const { engine, loadBusy, loadError, ensureLoaded: ensureEngine } = useSiteSearchEngine();

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [addMessage, setAddMessage] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  const themeFull = (watchlist?.themeCount ?? 0) >= WATCHLIST_THEME_LIMIT;
  const tickerFull =
    !WATCHLIST_TICKERS_UI_ENABLED || (watchlist?.tickerCount ?? 0) >= WATCHLIST_TICKER_LIMIT;
  const atLimit = themeFull && tickerFull;
  const savedSlugs = watchlist?.themeKeys;
  const savedTickers = watchlist?.tickerKeys;

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebounced(query);
      setActive(0);
    }, 200);
    return () => window.clearTimeout(t);
  }, [query]);

  const candidates = useMemo<Candidate[]>(() => {
    if (!engine || !debounced.trim()) return [];
    const hits = collectSiteSearchHits(engine.index, debounced);
    const themes: Candidate[] = themeFull
      ? []
      : themesFromSiteSearchHits(engine.index, hits, THEME_LIMIT_SHOWN + 4)
          .filter((t) => !savedSlugs?.has(normalizeWatchlistKey("theme", t.slug)))
          .slice(0, THEME_LIMIT_SHOWN)
          .map((row) => ({ kind: "theme", key: `theme:${row.slug}`, row }));
    if (tickerFull) return themes;

    const tickers: Candidate[] = hits
      .flatMap((h) => (h.kind === "ticker" ? [h.ref] : []))
      .filter((t) => !savedTickers?.has(normalizeWatchlistKey("ticker", t.ticker)))
      .slice(0, TICKER_LIMIT_SHOWN)
      .map((row) => ({ kind: "ticker", key: `ticker:${row.ticker}`, row }));
    const q = debounced.trim().toLowerCase();
    const isStrong = (c: Candidate) =>
      c.kind === "ticker" &&
      (c.row.ticker.toLowerCase() === q || (c.row.name ?? "").toLowerCase().startsWith(q));
    return [
      ...tickers.filter(isStrong),
      ...themes,
      ...tickers.filter((c) => !isStrong(c)),
    ];
  }, [engine, debounced, savedSlugs, savedTickers, themeFull, tickerFull]);

  const showPanel = open && !atLimit && Boolean(debounced.trim() || loadBusy || loadError);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const addCandidate = useCallback(
    async (c: Candidate) => {
      if (!watchlist) return;
      setAddMessage(null);
      setAddingKey(c.key);
      const result =
        c.kind === "theme"
          ? await watchlist.toggle("theme", c.row.slug)
          : await watchlist.toggle("ticker", c.row.ticker);
      setAddingKey(null);
      if (result.ok) {
        setQuery("");
        setDebounced("");
        setOpen(false);
        setAddMessage(null);
      } else {
        setAddMessage(
          result.message ?? (c.kind === "theme" ? "Could not add theme." : "Could not add ticker."),
        );
      }
    },
    [watchlist],
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showPanel && e.key !== "ArrowDown") return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => Math.min(candidates.length - 1, i + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter" && candidates[active]) {
      e.preventDefault();
      void addCandidate(candidates[active]);
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className={embedded ? styles.wrapEmbedded : styles.wrap} ref={wrapRef}>
      {!embedded ? (
        <label className={styles.label} htmlFor={`${listId}-input`}>
          Add theme or ticker
        </label>
      ) : null}
      <input
        id={`${listId}-input`}
        type="search"
        className={styles.input}
        aria-label="Add theme or ticker to watchlist"
        placeholder={atLimit ? watchlistFullPlaceholder() : "Search theme, ticker, or company…"}
        value={query}
        disabled={atLimit || !watchlist?.ready}
        autoComplete="off"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={showPanel ? listId : undefined}
        aria-autocomplete="list"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setAddMessage(null);
          ensureEngine();
        }}
        onPaste={(e) => {
          if (!onBulkPaste) return;
          const raw = e.clipboardData.getData("text");
          if (splitWatchlistPaste(raw).length < 2) return;
          e.preventDefault();
          onBulkPaste(raw);
        }}
        onFocus={() => {
          setOpen(true);
          ensureEngine();
        }}
        onKeyDown={onKeyDown}
      />
      {themeFull ? (
        <p className={styles.inlineHint}>
          {`${watchlistFullHintBody()} Free plan is ${WATCHLIST_THEME_LIMIT} themes; paid tiers aren't available yet.`}
        </p>
      ) : null}
      {addMessage ? (
        <p className={styles.message} role="status">
          {addMessage}
        </p>
      ) : null}
      {showPanel ? (
        <div
          id={listId}
          className={styles.panel}
          role="listbox"
          aria-label="Themes and tickers to add"
        >
          {loadBusy && !engine ? (
            <p className={styles.panelMeta}>Loading search…</p>
          ) : loadError ? (
            <p className={styles.panelMeta}>{loadError}</p>
          ) : candidates.length === 0 ? (
            <p className={styles.panelMeta}>No matching themes or tickers.</p>
          ) : (
            <ul className={styles.list}>
              {candidates.map((c, i) => (
                <li key={c.key} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    className={i === active ? styles.optionActive : styles.option}
                    disabled={addingKey === c.key}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => void addCandidate(c)}
                  >
                    <span className={styles.optionName}>
                      {c.kind === "theme" ? themeDisplayLabel(c.row.name) : c.row.ticker}
                    </span>
                    <span className={styles.optionMeta}>
                      <span className={styles.optionKind}>
                        {c.kind === "theme" ? "Theme" : "Ticker"}
                      </span>
                      {c.kind === "theme"
                        ? c.row.group_name
                          ? ` · ${c.row.group_name}`
                          : ""
                        : c.row.name
                          ? ` · ${c.row.name}`
                          : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {!embedded ? (
        <p className={styles.footerHint}>
          Or browse <Link href="/themes">all themes</Link> and use ☆.
        </p>
      ) : null}
    </div>
  );
}
