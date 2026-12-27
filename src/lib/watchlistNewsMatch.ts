import type { NewsAllIndexItemV0 } from "@/types/news.all.v0";

export type WatchlistNewsMatch = {
  item: NewsAllIndexItemV0;
  /** Selected theme slugs this story is tagged with (watchlist order). */
  themes: string[];
  /** Selected tickers this story is tagged with (watchlist order). */
  tickers: string[];
};

/**
 * Stories from the all-news index tagged with any of the given theme slugs or tickers.
 * Keeps index order (newest first). Keys must already be normalized
 * (theme slugs lowercase, tickers uppercase).
 */
export function matchWatchlistNews(
  items: readonly NewsAllIndexItemV0[],
  themeSlugs: readonly string[],
  tickers: readonly string[],
): WatchlistNewsMatch[] {
  if (!themeSlugs.length && !tickers.length) return [];

  const out: WatchlistNewsMatch[] = [];
  for (const item of items) {
    const th = item.th ?? [];
    const tk = item.tk ?? [];
    const themes = themeSlugs.filter((s) => th.includes(s));
    const matchedTickers = tickers.filter((t) => tk.includes(t));
    if (themes.length || matchedTickers.length) {
      out.push({ item, themes, tickers: matchedTickers });
    }
  }
  return out;
}
