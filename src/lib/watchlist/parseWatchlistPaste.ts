import { themeDisplayLabel } from "../rotationThemeLabel.ts";
import type { WatchlistItemType } from "./types.ts";
import type { SearchIndexV0 } from "../../types/search_index.v0.ts";

/** Same normalization as `normalizeWatchlistKey` — kept local so node --test can load this file. */
function normalizeWatchlistKey(itemType: WatchlistItemType, itemKey: string): string {
  const trimmed = itemKey.trim();
  return itemType === "ticker" ? trimmed.toUpperCase() : trimmed.toLowerCase();
}

export type WatchlistPasteMatch = {
  itemType: WatchlistItemType;
  itemKey: string;
  token: string;
};

export type WatchlistPastePlan = {
  add: WatchlistPasteMatch[];
  already: WatchlistPasteMatch[];
  unknown: string[];
  overLimit: WatchlistPasteMatch[];
};

const TICKER_TOKEN_RE = /^\$?[A-Za-z0-9][A-Za-z0-9.\-]{0,11}$/;

function looksLikeTickerToken(token: string): boolean {
  return TICKER_TOKEN_RE.test(token.trim());
}

/** Split a pasted watchlist blob into tokens. Theme names stay intact unless the chunk is all tickers. */
export function splitWatchlistPaste(raw: string): string[] {
  const text = String(raw || "").replace(/\r/g, "\n").trim();
  if (!text) return [];
  const chunks = text
    .split(/[\n,;\t]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const chunk of chunks) {
    const pieces = chunk.split(/\s+/).filter(Boolean);
    const tokens =
      pieces.length > 1 && pieces.every(looksLikeTickerToken) ? pieces : [chunk];
    for (const token of tokens) {
      const key = token.replace(/^\$/, "").trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(token.replace(/^\$/, "").trim());
    }
  }
  return out;
}

function fold(value: string): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

type ThemeHit = { slug: string };
type TickerHit = { ticker: string };

function themeLookup(index: SearchIndexV0): Map<string, ThemeHit[]> {
  const map = new Map<string, ThemeHit[]>();
  const add = (raw: string, slug: string) => {
    const key = fold(raw);
    if (!key) return;
    const list = map.get(key) ?? [];
    if (!list.some((row) => row.slug === slug)) list.push({ slug });
    map.set(key, list);
  };
  for (const theme of index.themes || []) {
    const slug = normalizeWatchlistKey("theme", theme.slug || "");
    if (!slug) continue;
    add(slug, slug);
    add(theme.name || "", slug);
    add(themeDisplayLabel(theme.name || ""), slug);
    for (const alias of theme.aliases || []) add(alias, slug);
  }
  return map;
}

function tickerLookup(index: SearchIndexV0): {
  bySymbol: Map<string, TickerHit>;
  byName: Map<string, TickerHit[]>;
} {
  const bySymbol = new Map<string, TickerHit>();
  const byName = new Map<string, TickerHit[]>();
  const addName = (raw: string, ticker: string) => {
    const key = fold(raw);
    if (!key) return;
    const list = byName.get(key) ?? [];
    if (!list.some((row) => row.ticker === ticker)) list.push({ ticker });
    byName.set(key, list);
  };
  for (const row of index.tickers || []) {
    const ticker = normalizeWatchlistKey("ticker", row.ticker || "");
    if (!ticker) continue;
    bySymbol.set(ticker, { ticker });
    addName(ticker, ticker);
    if (row.name) addName(row.name, ticker);
    for (const alias of row.aliases || []) {
      const aliasKey = normalizeWatchlistKey("ticker", alias);
      if (aliasKey) bySymbol.set(aliasKey, { ticker });
      addName(alias, ticker);
    }
  }
  return { bySymbol, byName };
}

function uniqueTheme(hits: ThemeHit[] | undefined): string | null {
  if (!hits || hits.length !== 1) return null;
  return hits[0]?.slug ?? null;
}

function uniqueTicker(hits: TickerHit[] | undefined): string | null {
  if (!hits || hits.length !== 1) return null;
  return hits[0]?.ticker ?? null;
}

export function resolveWatchlistPasteToken(
  token: string,
  index: SearchIndexV0,
): WatchlistPasteMatch | null {
  const raw = token.replace(/^\$/, "").trim();
  if (!raw) return null;
  const themes = themeLookup(index);
  const tickers = tickerLookup(index);
  const themeSlug = uniqueTheme(themes.get(fold(raw)));
  const ticker =
    tickers.bySymbol.get(normalizeWatchlistKey("ticker", raw))?.ticker ??
    uniqueTicker(tickers.byName.get(fold(raw)));

  if (themeSlug && ticker) {
    // Prefer an exact ticker symbol when the token looks like one.
    if (looksLikeTickerToken(raw) && tickers.bySymbol.has(normalizeWatchlistKey("ticker", raw))) {
      return { itemType: "ticker", itemKey: ticker, token: raw };
    }
    return { itemType: "theme", itemKey: themeSlug, token: raw };
  }
  if (ticker) return { itemType: "ticker", itemKey: ticker, token: raw };
  if (themeSlug) return { itemType: "theme", itemKey: themeSlug, token: raw };
  return null;
}

export function planWatchlistPaste(opts: {
  raw: string;
  index: SearchIndexV0;
  savedThemes: ReadonlySet<string>;
  savedTickers: ReadonlySet<string>;
  themeLimit: number;
  tickerLimit: number;
}): WatchlistPastePlan {
  const tokens = splitWatchlistPaste(opts.raw);
  const add: WatchlistPasteMatch[] = [];
  const already: WatchlistPasteMatch[] = [];
  const unknown: string[] = [];
  const overLimit: WatchlistPasteMatch[] = [];
  let themeRoom = Math.max(0, opts.themeLimit - opts.savedThemes.size);
  let tickerRoom = Math.max(0, opts.tickerLimit - opts.savedTickers.size);
  const queuedThemes = new Set<string>();
  const queuedTickers = new Set<string>();

  for (const token of tokens) {
    const match = resolveWatchlistPasteToken(token, opts.index);
    if (!match) {
      unknown.push(token);
      continue;
    }
    if (match.itemType === "theme") {
      if (opts.savedThemes.has(match.itemKey) || queuedThemes.has(match.itemKey)) {
        already.push(match);
        continue;
      }
      if (themeRoom <= 0) {
        overLimit.push(match);
        continue;
      }
      add.push(match);
      queuedThemes.add(match.itemKey);
      themeRoom -= 1;
      continue;
    }
    if (opts.savedTickers.has(match.itemKey) || queuedTickers.has(match.itemKey)) {
      already.push(match);
      continue;
    }
    if (tickerRoom <= 0) {
      overLimit.push(match);
      continue;
    }
    add.push(match);
    queuedTickers.add(match.itemKey);
    tickerRoom -= 1;
  }

  return { add, already, unknown, overLimit };
}

export function planTrendingThemeAdds(opts: {
  trendingSlugs: readonly string[];
  savedThemes: ReadonlySet<string>;
  themeLimit: number;
}): { add: string[]; already: string[]; overLimit: string[] } {
  const add: string[] = [];
  const already: string[] = [];
  const overLimit: string[] = [];
  let room = Math.max(0, opts.themeLimit - opts.savedThemes.size);
  const seen = new Set<string>();
  for (const raw of opts.trendingSlugs) {
    const slug = normalizeWatchlistKey("theme", raw);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    if (opts.savedThemes.has(slug)) {
      already.push(slug);
      continue;
    }
    if (room <= 0) {
      overLimit.push(slug);
      continue;
    }
    add.push(slug);
    room -= 1;
  }
  return { add, already, overLimit };
}

export function formatWatchlistBulkResult(opts: {
  added: number;
  already: number;
  unknown: string[];
  overLimit: number;
  noun?: string;
}): string {
  const parts: string[] = [];
  if (opts.added) parts.push(`Added ${opts.added}`);
  if (opts.already) parts.push(`${opts.already} already saved`);
  if (opts.overLimit) parts.push(`${opts.overLimit} skipped at the limit`);
  if (opts.unknown.length) {
    const shown = opts.unknown.slice(0, 4).join(", ");
    const extra = opts.unknown.length > 4 ? ` +${opts.unknown.length - 4}` : "";
    parts.push(`unknown: ${shown}${extra}`);
  }
  if (!parts.length) return opts.noun ? `No ${opts.noun} to add.` : "Nothing to add.";
  return parts.join(" · ");
}
