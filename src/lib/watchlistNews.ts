import {
  stockthemesBrowserCacheBusterQuery,
  stockthemesBrowserFetchCache,
} from "@/lib/stockthemesCache";
import { stockthemesBrowserSidecarFetchBase } from "@/lib/stockthemesPublicBase";
import type { NewsAllIndexV0, NewsAllWeekV0 } from "@/types/news.all.v0";

const ALL_NEWS_PREFIX = "stockcontext/news/all";

function allNewsUrl(rel: string): string | null {
  const base = stockthemesBrowserSidecarFetchBase();
  if (!base) return null;
  const q = stockthemesBrowserCacheBusterQuery();
  return `${base}/${ALL_NEWS_PREFIX}/${rel}${q ? `?${q}` : ""}`;
}

async function fetchJson(rel: string, signal?: AbortSignal): Promise<unknown> {
  const url = allNewsUrl(rel);
  if (!url) return null;
  const res = await fetch(url, {
    credentials: "omit",
    cache: stockthemesBrowserFetchCache(),
    signal,
  });
  if (!res.ok) return null;
  return res.json();
}

/** Filter index for the 90-day all-news feed (~450 KB; fetched once per /my visit). */
export async function fetchAllNewsIndex(signal?: AbortSignal): Promise<NewsAllIndexV0 | null> {
  try {
    const raw = (await fetchJson("index.v0.json", signal)) as NewsAllIndexV0 | null;
    if (raw?.schema_version !== "news.all.index.v0" || !Array.isArray(raw.items)) return null;
    return raw;
  } catch {
    return null;
  }
}

/** Headline / source / url for one ISO week of the all-news feed. */
export async function fetchAllNewsWeek(
  week: string,
  signal?: AbortSignal,
): Promise<NewsAllWeekV0 | null> {
  try {
    const raw = (await fetchJson(`weeks/${encodeURIComponent(week)}.v0.json`, signal)) as
      | NewsAllWeekV0
      | null;
    if (raw?.schema_version !== "news.all.week.v0" || !raw.items) return null;
    return raw;
  } catch {
    return null;
  }
}
