"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import accountStyles from "@/app/account/AccountPage.module.css";

import { useWatchlist } from "@/components/WatchlistProvider";
import { WatchlistThemeAddCombobox } from "@/components/WatchlistThemeAddCombobox";
import { themeDisplayLabel } from "@/lib/rotationThemeLabel";
import { subscribeSearchIndex } from "@/lib/searchIndexBrowser";
import { loadSearchIndexClient } from "@/lib/searchThemeHits";
import { normalizeWatchlistKey } from "@/lib/watchlist/api";
import { WATCHLIST_TICKERS_UI_ENABLED } from "@/lib/watchlist/features";
import {
  HOME_RADAR_HOME_CARD_LIMIT,
  homeRadarPinCountLabel,
  watchlistCountLabel,
  watchlistTickerCountLabel,
} from "@/lib/watchlist/limitsCopy";
import type { WatchlistItemType } from "@/lib/watchlist/types";
import type { SearchIndexV0 } from "@/types/search_index.v0";

type Names = {
  themes: Record<string, string>;
  tickers: Record<string, string>;
};

/** Watchlist manage UI (add / remove / home cards) — lives on /account#watchlist. */
export function AccountWatchlist() {
  const watchlist = useWatchlist();
  const [names, setNames] = useState<Names>({ themes: {}, tickers: {} });
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const apply = (index: SearchIndexV0) => {
      if (cancelled) return;
      const themes: Record<string, string> = {};
      for (const t of index.themes || []) {
        const slug = normalizeWatchlistKey("theme", t.slug || "");
        if (slug) themes[slug] = t.name || slug;
      }
      const tickers: Record<string, string> = {};
      for (const t of index.tickers || []) {
        const sym = normalizeWatchlistKey("ticker", t.ticker || "");
        if (sym && t.name) tickers[sym] = t.name;
      }
      setNames({ themes, tickers });
    };
    const unsub = subscribeSearchIndex(apply);
    void loadSearchIndexClient()
      .then((index) => {
        if (index) apply(index);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const themeSlugs = watchlist?.themeOrder ?? [];
  const tickerKeys = watchlist?.tickerKeys;
  const tickers = useMemo(() => (tickerKeys ? Array.from(tickerKeys) : []), [tickerKeys]);
  const ready = Boolean(watchlist?.ready);
  const pinCount = watchlist?.homeRadarSlugs.length ?? 0;

  async function onRemove(itemType: WatchlistItemType, key: string) {
    if (!watchlist || busyKey) return;
    setBusyKey(`${itemType}:${key}`);
    setMessage(null);
    const result = await watchlist.toggle(itemType, key);
    if (!result.ok) setMessage(result.message || "Could not update watchlist.");
    setBusyKey(null);
  }

  async function onTogglePin(slug: string) {
    if (!watchlist || busyKey) return;
    setBusyKey(`pin:${slug}`);
    setMessage(null);
    const result = await watchlist.toggleHomeRadarPin(slug);
    if (!result.ok) setMessage(result.message || "Could not update home cards.");
    setBusyKey(null);
  }

  return (
    <section
      id="watchlist"
      className={accountStyles.card}
      aria-labelledby="account-watchlist-heading"
    >
      <div className={accountStyles.watchlistHead}>
        <h2 id="account-watchlist-heading" className={accountStyles.cardTitle}>
          Watchlist
        </h2>
        {ready ? (
          <p className={accountStyles.watchlistCounts}>
            {watchlistCountLabel(watchlist?.themeCount ?? 0)}
            {WATCHLIST_TICKERS_UI_ENABLED
              ? ` · ${watchlistTickerCountLabel(watchlist?.tickerCount ?? 0)}`
              : null}
          </p>
        ) : null}
      </div>

      {!ready ? (
        <p className={accountStyles.cardLead}>Loading…</p>
      ) : (
        <>
          <div className={accountStyles.watchlistAdd}>
            <WatchlistThemeAddCombobox embedded />
          </div>

          {message ? <p className={accountStyles.messageErr}>{message}</p> : null}

          <div className={accountStyles.watchlistGroup}>
            <p className={accountStyles.watchlistLabel}>
              Themes · {homeRadarPinCountLabel(pinCount)}
            </p>
            {themeSlugs.length === 0 ? (
              <p className={accountStyles.cardLead}>No themes yet — search above to add one.</p>
            ) : (
              <ul className={accountStyles.watchlistRows} aria-label="Saved themes">
                {themeSlugs.map((slug) => {
                  const name = themeDisplayLabel(names.themes[slug] || slug);
                  const pinned = watchlist?.isHomeRadarPinned(slug) ?? false;
                  return (
                    <li key={slug} className={accountStyles.watchlistRow}>
                      <label className={accountStyles.watchlistPin}>
                        <input
                          type="checkbox"
                          checked={pinned}
                          disabled={
                            Boolean(busyKey) ||
                            (!pinned && pinCount >= HOME_RADAR_HOME_CARD_LIMIT)
                          }
                          onChange={() => void onTogglePin(slug)}
                          aria-label={`Show ${name} on home`}
                        />
                        Home
                      </label>
                      <Link href={`/themes/${slug}`} className={accountStyles.watchlistName}>
                        {name}
                      </Link>
                      <button
                        type="button"
                        className={accountStyles.watchlistRemove}
                        disabled={busyKey === `theme:${slug}`}
                        onClick={() => void onRemove("theme", slug)}
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {WATCHLIST_TICKERS_UI_ENABLED ? (
            <div className={accountStyles.watchlistGroup}>
              <p className={accountStyles.watchlistLabel}>Tickers</p>
              {tickers.length === 0 ? (
                <p className={accountStyles.cardLead}>
                  None yet — search a ticker or company above to add one.
                </p>
              ) : (
                <ul className={accountStyles.watchlistChips} aria-label="Saved tickers">
                  {tickers.map((ticker) => (
                    <li key={ticker} className={accountStyles.watchlistChip}>
                      <Link
                        href={`/stocks/${encodeURIComponent(ticker)}`}
                        className={accountStyles.watchlistChipLink}
                        title={names.tickers[ticker]}
                      >
                        {ticker}
                      </Link>
                      <button
                        type="button"
                        className={accountStyles.watchlistChipRemove}
                        disabled={busyKey === `ticker:${ticker}`}
                        onClick={() => void onRemove("ticker", ticker)}
                        aria-label={`Remove ${ticker} from watchlist`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </>
      )}

      <div className={accountStyles.actions}>
        <Link href="/my" className={`${accountStyles.btn} ${accountStyles.btnPrimary}`}>
          View performance
        </Link>
        <Link href="/radar?tab=watchlist" className={accountStyles.btn}>
          Watchlist radar
        </Link>
      </div>
    </section>
  );
}
