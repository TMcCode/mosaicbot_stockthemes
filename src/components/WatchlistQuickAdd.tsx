"use client";

import { useCallback, useState } from "react";

import { WatchlistThemeAddCombobox } from "@/components/WatchlistThemeAddCombobox";
import { useWatchlist } from "@/components/WatchlistProvider";
import { loadSearchIndexClient } from "@/lib/searchThemeHits";
import { loadHomeTrendingSlugs } from "@/lib/watchlist/loadHomeTrendingSlugs";
import {
  WATCHLIST_THEME_LIMIT,
  WATCHLIST_TICKER_LIMIT,
} from "@/lib/watchlist/limitsCopy";
import {
  formatWatchlistBulkResult,
  planTrendingThemeAdds,
  planWatchlistPaste,
} from "@/lib/watchlist/parseWatchlistPaste";

import styles from "./WatchlistQuickAdd.module.css";

type Props = {
  embedded?: boolean;
};

/** Search, paste-a-list, and one-tap trending themes. */
export function WatchlistQuickAdd({ embedded = false }: Props) {
  const watchlist = useWatchlist();
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState<"paste" | "trending" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const applyPaste = useCallback(
    async (raw: string) => {
      if (!watchlist || busy) return;
      const text = raw.trim();
      if (!text) {
        setMessage("Paste tickers or theme names first.");
        return;
      }
      setBusy("paste");
      setMessage(null);
      try {
        const index = await loadSearchIndexClient();
        if (!index) {
          setMessage("Could not load the theme and ticker list.");
          return;
        }
        const plan = planWatchlistPaste({
          raw: text,
          index,
          savedThemes: watchlist.themeKeys,
          savedTickers: watchlist.tickerKeys,
          themeLimit: WATCHLIST_THEME_LIMIT,
          tickerLimit: WATCHLIST_TICKER_LIMIT,
        });
        if (!plan.add.length) {
          setMessage(
            formatWatchlistBulkResult({
              added: 0,
              already: plan.already.length,
              unknown: plan.unknown,
              overLimit: plan.overLimit.length,
            }),
          );
          return;
        }
        const result = await watchlist.addMany(
          plan.add.map((row) => ({ itemType: row.itemType, itemKey: row.itemKey })),
        );
        if (!result.ok) {
          setMessage(result.message || "Could not add those items.");
          return;
        }
        setPaste("");
        setMessage(
          formatWatchlistBulkResult({
            added: result.added,
            already: plan.already.length,
            unknown: plan.unknown,
            overLimit: plan.overLimit.length,
          }),
        );
      } finally {
        setBusy(null);
      }
    },
    [watchlist, busy],
  );

  const addTrending = useCallback(async () => {
    if (!watchlist || busy) return;
    setBusy("trending");
    setMessage(null);
    try {
      const slugs = await loadHomeTrendingSlugs();
      const plan = planTrendingThemeAdds({
        trendingSlugs: slugs,
        savedThemes: watchlist.themeKeys,
        themeLimit: WATCHLIST_THEME_LIMIT,
      });
      if (!plan.add.length) {
        setMessage(
          formatWatchlistBulkResult({
            added: 0,
            already: plan.already.length,
            unknown: [],
            overLimit: plan.overLimit.length,
            noun: "trending themes",
          }),
        );
        return;
      }
      const result = await watchlist.addMany(
        plan.add.map((slug) => ({ itemType: "theme" as const, itemKey: slug })),
      );
      if (!result.ok) {
        setMessage(result.message || "Could not add trending themes.");
        return;
      }
      setMessage(
        formatWatchlistBulkResult({
          added: result.added,
          already: plan.already.length,
          unknown: [],
          overLimit: plan.overLimit.length,
        }),
      );
    } catch {
      setMessage("Could not load trending themes.");
    } finally {
      setBusy(null);
    }
  }, [watchlist, busy]);

  const ready = Boolean(watchlist?.ready);
  const themeFull = (watchlist?.themeCount ?? 0) >= WATCHLIST_THEME_LIMIT;

  return (
    <div className={styles.wrap}>
      <div className={styles.searchRow}>
        <WatchlistThemeAddCombobox
          embedded={embedded}
          onBulkPaste={(raw) => {
            void applyPaste(raw);
          }}
        />
        <button
          type="button"
          className={styles.trendBtn}
          disabled={!ready || Boolean(busy) || themeFull}
          onClick={() => void addTrending()}
        >
          {busy === "trending" ? "Adding trending…" : "Use trending themes"}
        </button>
      </div>
      <label className={styles.pasteLabel} htmlFor="watchlist-paste">
        Paste tickers or themes
      </label>
      <p id="watchlist-paste-hint" className={styles.pasteHint}>
        Commas or new lines. Mixed lists work.
      </p>
      <div className={styles.pasteRow}>
        <textarea
          id="watchlist-paste"
          className={styles.paste}
          rows={2}
          value={paste}
          disabled={!ready || Boolean(busy)}
          placeholder={"AAPL, MSFT, NVDA\nMemory: NAND / Flash"}
          aria-describedby="watchlist-paste-hint"
          onChange={(e) => setPaste(e.target.value)}
        />
        <button
          type="button"
          className={styles.addBtn}
          disabled={!ready || Boolean(busy) || !paste.trim()}
          onClick={() => void applyPaste(paste)}
        >
          {busy === "paste" ? "Adding…" : "Add"}
        </button>
      </div>
      {message ? <p className={styles.message}>{message}</p> : null}
    </div>
  );
}
