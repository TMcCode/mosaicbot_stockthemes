/**
 * Ticker watchlist UI (search ☆, `/my` Tickers tab).
 *
 * `/my` ticker returns load each saved ticker's Tier B
 * `stocks/<TICKER>.price_returns.v0.json` via `/cdn-app` (≤20 per user), so no
 * site-wide `compare_tickers.v0.json` bundle is required.
 */
export const WATCHLIST_TICKERS_UI_ENABLED = true;
