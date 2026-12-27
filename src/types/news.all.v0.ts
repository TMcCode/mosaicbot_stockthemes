/**
 * All-news feed published by MosaicBot (`news_radar/all_news_feed.py`), last ~90 days.
 * `stockcontext/news/all/index.v0.json` + `weeks/<YYYY-Www>.v0.json` on stockthemes-public.
 */

/** Index row: filter fields only (display fields live in the week file). */
export type NewsAllIndexItemV0 = {
  /** Story id (key into the week file's `items`). */
  i: string;
  /** YYYY-MM-DD */
  d: string;
  /** ISO week, e.g. `2026-W52`. */
  w: string;
  /** Theme slugs. */
  th?: string[];
  /** Ticker symbols (upper). */
  tk?: string[];
  /** 1 when full text exists (unused here). */
  x?: number;
};

export type NewsAllIndexV0 = {
  schema_version: "news.all.index.v0";
  as_of?: string;
  window_days: number;
  total: number;
  /** slug → { n: name, g: group slug } */
  themes: Record<string, { n: string; g?: string | null }>;
  weeks: { w: string; n: number; h: string }[];
  /** Newest first. */
  items: NewsAllIndexItemV0[];
};

export type NewsAllWeekItemV0 = {
  /** Headline */
  t: string;
  /** Source name */
  s?: string | null;
  /** URL */
  u: string;
  /** Snippet */
  n?: string;
  /** Origin codes */
  o?: string[];
};

export type NewsAllWeekV0 = {
  schema_version: "news.all.week.v0";
  week: string;
  items: Record<string, NewsAllWeekItemV0>;
};
